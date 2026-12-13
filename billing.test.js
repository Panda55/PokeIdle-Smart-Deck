const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createServer}=require('./billing/server.cjs')
const {decide,monthly}=require('./billing/stripe.cjs')
test('paid monthly plans only, no trial or payment-pending access',()=>{
 const sub={livemode:false,metadata:{deck:'ID'},status:'active',items:{data:[{price:{id:'price_1'},current_period_end:100,quantity:1}]},latest_invoice:{status:'paid',amount_paid:2000}}
 const check=x=>decide({...sub,...x},'ID','price_1',false,1000)
 assert.equal(check({}).until,100000)
 assert.equal(check({cancel_at_period_end:true}).cancels,true)
 assert.equal(check({cancel_at:1}).state,'expired')
 for(const x of [{status:'past_due'},{status:'canceled'},{status:'trialing'},{livemode:true},{metadata:{}},{latest_invoice:{}},{items:{}},{pause_collection:{}}])assert.notEqual(check(x).state,'active')
 const price={active:true,currency:'brl',unit_amount:1000,recurring:{interval:'month',interval_count:1}}
 assert.ok(monthly(price))
 assert.ok(!monthly({...price,currency:'usd'}))
})
test('local checkout, duplicate prevention, payment, portal and expiry',async t=>{
 let state='pending',charges=0
 const provider={
  start:async()=>({id:'session'+(++charges),url:'https://checkout.stripe.com/session'}),
  inspect:async()=>state==='pending'?{state,url:'https://checkout.stripe.com/session'}:{state,customer:'secret',subscription:'sub',until:Date.now()+20000},
  manage:async()=> 'https://billing.stripe.com/session'
 }
 const server=createServer({provider,priceCents:1000,file:':memory:',live:false})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const post=async(path,key='a'.repeat(64))=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+key}})
 assert.equal((await post('status','bad')).status,401)
 const read=async(...args)=>(await post(...args)).json()
 assert.equal((await read('status')).state,'inactive')
 await read('start');await read('start')
 assert.equal(charges,1)
 assert.equal((await read('status')).state,'pending')
 state='active'
 const ok=await read('status')
 assert.equal(ok.state,'active')
 assert.ok(!JSON.stringify(ok).includes('secret'))
 assert.equal((await read('status','b'.repeat(64))).state,'inactive')
 assert.equal((await post('manage','b'.repeat(64))).status,409)
 assert.ok((await read('manage')).url)
 await read('start');assert.equal(charges,1)
 state='expired'
 assert.equal((await read('status')).state,'expired')
})
