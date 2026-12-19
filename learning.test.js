const test=require('node:test'),assert=require('node:assert/strict')
const {huntTrials}=require('./strategy')
test('recent measured XP takes precedence only for same region, level and eligible map',()=>{
 const rows=['A','B','C','D','E'].map((name,i)=>({region:'kanto',name,slug:name,level:10+i}))
 const memory=new Map()
 const trial=()=>huntTrials(rows,rows[0],20,{xp:1000,kills:100,perKill:10},[],[],memory,1000000)
 const key=JSON.stringify(['kanto','B',11,20])
 memory.set(key,{xp:1200,kills:60,at:999999})
 assert.equal(trial()[0].slug,'B')
 assert.equal(trial()[0].seconds,60)
 memory.get(key).xp=900
 assert.ok(!trial().some(x=>x.slug==='B'))
 memory.get(key).at=0
 assert.ok(!trial().some(x=>x.source==='medido'))
 memory.set(JSON.stringify(['other','E',14,20]),{xp:9000,kills:100,at:999999})
 assert.ok(!trial().some(x=>x.source==='medido'))
})
