const test=require('node:test'),assert=require('node:assert/strict')
const {registerReload,recordHeartbeat,recoveryCurrent}=require('./monitor')
test('backoff stays local and only resets after one stable minute',()=>{
 const accounts=Array.from({length:4},()=>({state:'Operacional',retry:0}))
 for(const h of accounts){
   assert.deepEqual([0,1,2,3,4].map(i=>registerReload(h,i*1000000)),[90000,180000,360000,600000,600000])
   recordHeartbeat(h,5000000)
   h.state='Login ou confirmação'
   recordHeartbeat(h,5050000)
   h.state='Operacional'
   recordHeartbeat(h,5060000)
   assert.equal(h.reloads,4)
   recordHeartbeat(h,5120000)
   assert.equal(h.retry,0)
   assert.equal(registerReload(h,5120001),90000)
 }
})
test('stale recovery cannot touch a new navigation, external login or closed window',()=>{
 const h={generation:1},wc={isDestroyed:()=>false,getURL:()=>'game'}
 const valid=()=>recoveryCurrent(h,1,wc,false,s=>s==='game')
 assert.ok(valid())
 h.generation++
 assert.ok(!valid())
 h.generation=1
 wc.getURL=()=> 'login'
 assert.ok(!valid())
 wc.isDestroyed=()=>true
 wc.getURL=()=>{throw Error()}
 assert.ok(!valid())
})
