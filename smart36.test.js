const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const src=require('fs').readFileSync('bot.js','utf8')
const code=src.slice(src.indexOf('function rememberHunt('),src.indexOf('async function analyze('))
function account(estimates,min=0){
  const state={map:'A',level:50,calls:0,visits:[],xp:1000}
  const rows=['A','B','C','D'].map(name=>({dataset:{slug:name},classList:{contains:()=>false},getAttribute:()=>null,querySelectorAll:()=>[],querySelector:()=>({textContent:name})}))
  const ctx={meter:{node:null},playerInfo:()=>({name:'Starter',level:state.level}),sample:()=>({name:state.map,xp:state.xp,kills:120}),
    $:()=>({}),level:()=>12,current:()=>state.map,same:(a,b)=>a.name===b,huntPanel:()=>[],moveTypes:()=>[],
    find:()=>true,wait:f=>f(),locateRegion:()=> 'kanto',document:{querySelectorAll:()=>rows},visible:()=>true,
    check:()=>{},huntMemory:new Map(),huntTrials:maps=>{state.calls++;return estimates.map((estimate,i)=>({...maps[i+1],estimate,kph:150,seconds:24}))},
    num:()=>min,fmt:String,hunting:()=>true,travel:t=>{state.visits.push(t.name);state.map=t.name},log:()=>{}}
  state.run=vm.runInNewContext(code+';()=>smartHunt(1,true)',ctx)
  return state
}
test('four accounts make one decision without touring maps or overriding manual changes',async()=>{
  for(let i=0;i<4;i++){
    const a=account([1500,1300,1200])
    await a.run()
    a.level++
    for(let j=0;j<100;j++)await a.run()
    a.map='D'
    await a.run()
    assert.deepEqual(a.visits,['B'])
    assert.equal(a.calls,1)
    assert.equal(a.map,'D')
  }
})
test('no trip on insufficient XP, small gain, larger user threshold or no eligible map',async()=>{
  for(const a of [account([1099,900]),account([1300],40),account([]),account([NaN])]){
    await a.run()
    await a.run()
    assert.equal(a.visits.length,0)
  }
  const a=account([1100])
  a.xp=0
  await a.run()
  assert.equal(a.calls,0)
  a.xp=1000
  await a.run()
  assert.deepEqual(a.visits,['B'])
})
