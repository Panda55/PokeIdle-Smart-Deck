const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createBackgroundMode}=require('./background')
test('four views, resume, repeated events and user opt-out',()=>{
  let current,starts=0
  const power={
    isStarted:id=>id===current,
    start:type=>{assert.equal(type,'prevent-app-suspension');current=starts++;return current},
    stop:id=>{assert.equal(id,current);current=undefined}
  }
  const views=Array.from({length:4},()=>({isDestroyed:()=>false,setBackgroundThrottling(x){this.slow=x}}))
  const mode=createBackgroundMode(power,()=>views)
  mode.apply(true)
  mode.apply(true)
  assert.equal(starts,1)
  assert.ok(views.every(v=>v.slow===false))
  current=undefined
  assert.ok(mode.apply(true).held)
  assert.equal(starts,2)
  assert.equal(mode.apply(false).held,false)
  assert.ok(views.every(v=>v.slow===true))
  mode.apply(true)
  mode.release()
  mode.release()
  assert.equal(current,undefined)
})
