const {test}=require('node:test'),assert=require('node:assert/strict')
const {farmTotals}=require('./strategy')
test('Four accounts separate observed totals from projections during warmup and disconnect',()=>{
 const active={xp:100,kills:20,sessionXP:50,sessionTrainer:40,sessionKills:10}
 const warm={xp:0,kills:0,sessionXP:5,sessionTrainer:4,sessionKills:1}
 assert.deepEqual(farmTotals([active,warm,null,active]),{online:3,measured:2,xp:200,kills:40,sessionXP:105,sessionTrainer:84,sessionKills:21})
 assert.equal(farmTotals([null,null,null,null]).sessionXP,0)
})
