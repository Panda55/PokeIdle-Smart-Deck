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
 const provider={plan:async()=>1000,
  start:async()=>({id:'session'+(++charges),url:'https://checkout.stripe.com/session'}),
  inspect:async()=>state==='pending'?{state,url:'https://checkout.stripe.com/session'}:{state,customer:'secret',subscription:'sub',until:Date.now()+20000},
  manage:async()=> 'https://billing.stripe.com/session'
 }
 const server=createServer({provider,priceCents:1000,file:':memory:',live:false})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const post=async(path,key='a'.repeat(64))=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:'POST',headers:{'X-Deck-Amount':'1000',Authorization:'Bearer '+key}})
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
test('transfers retire old devices and preserve the provider reference',()=>{
  const {DatabaseSync}=require('node:sqlite')
  const {transfer}=require('./billing/transfer.cjs')
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE accounts(device TEXT PRIMARY KEY,subscription TEXT,previous_device TEXT);CREATE TABLE revoked(device TEXT PRIMARY KEY)')
  const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64)
  db.prepare('INSERT INTO accounts VALUES (?,?,NULL)').run(a,'sub_TEST')
  transfer(db,'sub_TEST',b)
  transfer(db,'sub_TEST',c)
  assert.equal(db.prepare('SELECT previous_device FROM accounts WHERE device=?').get(c).previous_device,a)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM revoked').get().n,2)
  assert.throws(()=>transfer(db,'sub_TEST',c))
  db.close()
})
test('live billing requires seller details and complete commercial terms',()=>{
 const {config}=require('./billing/config.cjs')
 const e={BILLING_MODE:'live',STORE_NAME:'Store',SUPPORT_EMAIL:'support@example.invalid',BILLING_ORIGIN:'https://example.invalid',DB_PATH:'test'}
 assert.throws(()=>config(e))
 assert.equal(config({...e,BILLING_MODE:'test'}).live,false)
 assert.equal(config({...e,SELLER_REGISTRATION:'test',SELLER_ADDRESS:'test',STORE_TERMS:'test',STORE_PRIVACY:'test',STORE_RETURNS:'test'}).live,true)
})
