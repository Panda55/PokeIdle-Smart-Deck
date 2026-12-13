const {test}=require('node:test')
const assert=require('node:assert/strict')
const {stripe}=require('./billing/stripe.cjs')
const device='a'.repeat(64)
const plan={id:'price_M',active:true,livemode:false,currency:'brl',unit_amount:2500,recurring:{interval:'month',interval_count:1}}
const settings={live:false,key:'sk_test_fixture',origin:'https://example.invalid',price:plan.id}
test('provider binds hosted payment, renewal and portal to the paid device',async()=>{
 const requests=[]
 const until=Math.floor(Date.now()/1000)+100000
 const request=async(url,options)=>{
   const parsed=new URL(url)
   assert.equal(parsed.origin,'https://api.stripe.com')
   requests.push(parsed.pathname)
   let value
   switch(parsed.pathname){
     case '/v1/prices/price_M':value=plan;break
     case '/v1/checkout/sessions':
       assert.equal(options.body.get('mode'),'subscription')
       assert.equal(options.body.get('subscription_data[metadata][deck]'),device)
       assert.equal(options.body.get('line_items[0][price]'),'price_M')
       assert.equal(options.headers['Idempotency-Key'],'deck-fixture')
       value={url:'https://checkout.stripe.com/test',id:'cs_test'}
       break
     case '/v1/checkout/sessions/cs_test':
       value={mode:'subscription',client_reference_id:device,status:'complete',livemode:false,subscription:'sub_123'};break
     case '/v1/subscriptions/sub_123':
       assert.equal(parsed.searchParams.get('expand[]'),'latest_invoice')
       value={status:'active',customer:'cus_1',livemode:false,metadata:{deck:device},latest_invoice:{status:'paid',amount_paid:2500},
         items:{data:[{price:plan,quantity:1,current_period_end:until}]}}
       break
     case '/v1/billing_portal/sessions':
       assert.equal(options.body.get('customer'),'cus_1')
       value={url:'https://billing.stripe.com/demo'};break
     default:throw Error('Unexpected route')
   }
   return Response.json(value)
 }
 const api=stripe(settings,request)
 assert.equal(await api.plan(),2500)
 const session=await api.start(device,'fixture')
 const result=await api.inspect({device,checkout:session.id})
 assert.equal(result.until,until*1000)
 assert.equal(result.state,'active')
 assert.equal((await api.inspect({device,subscription:result.subscription})).state,'active')
 assert.equal(await api.manage(result.customer),'https://billing.stripe.com/demo')
 await assert.rejects(api.inspect({device:'other',checkout:session.id}))
 assert.equal(requests.length,7)
})
test('test keys cannot turn on live payments, provider errors are not approvals',async()=>{
 assert.throws(()=>stripe({...settings,live:true}))
 const api=stripe(settings,async()=>new Response('',{status:503}))
 await assert.rejects(api.inspect({device,subscription:'sub_123'}))
})
