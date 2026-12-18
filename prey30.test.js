const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const source=require('node:fs').readFileSync('bot.js','utf8')
function profile(store=new Map()){
  return vm.runInNewContext(source.slice(source.indexOf('const ledgerKey='),source.indexOf('function ruleStatus('))+';({preyDay,reservePrey})',
    {localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}})
}
test('four profiles retain independent reservations after reload',()=>{
 for(let i=1;i<=4;i++){
  const storage=new Map(),api=profile(storage)
  const rule={day:api.preyDay().day,daily:i*1000000,left:10000000,floor:1000,item:'spawn'}
  assert.equal(api.reservePrey(rule,1000000,999),false)
  for(let n=0;n<i;n++)assert.equal(api.reservePrey(rule,1000000,1000),true)
  assert.equal(profile(storage).reservePrey(rule,1000000,2000),false)
  assert.equal(api.preyDay().total,i*1000000)
 }
})
test('stale rules stop, history remains bounded, invalid storage blocks',()=>{
 const storage=new Map(),api=profile(storage)
 const rule={day:api.preyDay().day,daily:20,left:20,floor:0}
 assert.equal(api.reservePrey({...rule,day:0},1,0),false)
 for(let i=0;i<15;i++)assert.equal(api.reservePrey(rule,1,0),true)
 assert.equal(api.preyDay().events.length,10)
 assert.equal(api.preyDay().total,15)
 storage.set('smartdeck.prey.v1','oops')
 assert.throws(()=>api.reservePrey(rule,1,0))
})
