const test = require('node:test')
const assert = require('node:assert/strict')
const {flushProfiles,shutdownOnce} = require('./profile')
test('wait for all four persistent profiles before closing exactly once',async()=>{
  const saved=[],closed=[]
  const sessions=Array.from({length:4},(_,i)=>({
    flushStorageData(){saved.push(i)},
    cookies:{async flushStore(){await new Promise(r=>setTimeout(r,5));saved.push(i+4)}}
  }))
  const close=shutdownOnce(()=>flushProfiles([...sessions,sessions[0]]),()=>closed.push(saved.length),assert.fail)
  await Promise.all([close(),close()])
  assert.deepEqual(closed,[8])
  assert.equal(new Set(saved).size,8)
})
test('failed writes prevent closure and permit retry',async()=>{
  let fail=true,errors=0,exits=0
  const close=shutdownOnce(()=>flushProfiles([{flushStorageData(){},cookies:{async flushStore(){if(fail)throw Error()}}}]),()=>exits++,()=>errors++)
  await close()
  assert.equal(exits,0)
  fail=false
  await close()
  assert.deepEqual([errors,exits],[1,1])
})
