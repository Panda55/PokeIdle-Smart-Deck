const test=require('node:test')
const assert=require('node:assert/strict')
const {service,allowedLink,monitorSubscription}=require('./subscription')
test('activation requires HTTPS and no credentials in external checkout URLs',async()=>{
  assert.throws(()=>service('http://bad.example','test'))
  assert.ok(!allowedLink('https://checkout.stripe.com.fake.example'))
  assert.ok(!allowedLink('https://user:pass@billing.stripe.com'))
  assert.ok(allowedLink('https://checkout.stripe.com/example'))
  for(const response of [{state:'active'},{state:'active',until:1},{state:'unknown'}]){
    const check=service('https://local.invalid','example',async(url,opts)=>{
      assert.equal(url.pathname,'/api/status')
      assert.equal(opts.redirect,'error')
      return {ok:true,json:async()=>response}
    })
    await assert.rejects(check('status'))
  }
})
test('renewal extends the paid period and cancellation ends access once',async()=>{
  let now=0,end=0,status={state:'active',until:3000}
  const poll=monitorSubscription(async()=>status,{until:100},()=>end++,()=>now)
  now=100;await poll()
  now=200;await poll()
  assert.equal(end,0)
  status={state:'expired'};await poll(true);await poll(true)
  assert.equal(end,1)
})
test('network failure cannot extend a paid period or grant permanent access',async()=>{
  for(const until of [2000,7200000]){
    let now=0,end=0
    const poll=monitorSubscription(async()=>{throw Error('offline')},{until},()=>end++,()=>now)
    now=1000;await poll(true);assert.equal(end,0)
    now=Math.min(3600000,until);await poll();assert.equal(end,1)
  }
})
