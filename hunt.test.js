const {test}=require('node:test')
const assert=require('node:assert/strict')
const {battleRewards,rewardDelta,xpWindow,observedRoutes,routes,rank}=require('./strategy')

test('Hunt separates localized trainer and Pokémon rewards including boosts',()=>{
  const row='Alvo derrotado! +250.549 xp treinador, +375.823 xp Pokémon, +2.641 ouro'
  assert.deepEqual(battleRewards(row+'\n'+row),[[250549,375823],[250549,375823]])
  assert.deepEqual(battleRewards('Escapou! +1 xp treinador, +2 xp pokemon'),[])
  assert.deepEqual(battleRewards('derrotado! +123 xp treinador, +1.2 xp pokemon'),[])
})
test('Hunt redraw ignores reordered rewards and preserves confirmed repetitions',()=>{
  const a=[100,200],b=[300,400]
  assert.deepEqual(rewardDelta([a,b],[b,a]),[])
  assert.deepEqual(rewardDelta([a,a,b],[a,b,a,a]),[a])
})
test('Hunt rates use elapsed time and both minimums, independently per account',()=>{
  const update=xpWindow(0),other=xpWindow(0)
  for(let t=10000;t<=60000;t+=10000){
    assert.equal(update(t,t<=20000?[[10,25]]:[]).xp,undefined)
    assert.equal(other(t).count,0)
  }
  assert.deepEqual(update(60000,[[10,25]]),{seconds:60,count:3,xp:4500,trainer:1800,total:6300,kills:180,perKill:25})
  assert.equal(update(80000).count,0)
  assert.equal(update(100).seconds,0)
})
test('Hunt forgets old rewards and reacts to faster spawn rates',()=>{
  const update=xpWindow(0)
  for(let t=0;t<300000;t+=1000)update(t,[[1,10]])
  assert.equal(update(300000,[[2,20]]).count,300)
  for(let t=301000;t<600000;t+=1000)update(t,[[2,20],[2,20]])
  assert.equal(update(600000,[[2,20],[2,20]]).perKill,20)
})
test('Adaptive ranking excludes unknown and expired samples without editing manual plans',()=>{
  const rows=routes('kanto;A;1;999;0;1\nkanto;B;2;1;0;2\nkanto;C;3;2;0;3')
  const history=new Map([['a@1',{xp:100,at:10}],['b@2',{xp:200,at:10}],['c@3',{xp:900,at:0}],['d@1',{xp:900,at:10}]])
  const measured=observedRoutes(rows,history,1800001)
  assert.equal(measured.length,2)
  assert.equal(rank(measured,'xp',x=>x.name==='A').gain,100)
  assert.equal(rows[0].xp,999)
  assert.equal(measured[1].rmt,2)
})
const {huntTrials}=require('./strategy')
test('No-entry hunt trials skip duplicates, current, high and distant levels',()=>{
  const rows=[10,12,8,15,15,3,30,18,11].map((level,i)=>({level,name:'m'+level,slug:String(i)}))
  const picks=huntTrials(rows,rows[0],16,{perKill:200,kills:360})
  assert.equal(picks.length,3)
  assert.deepEqual(picks.map(x=>x.level).sort((a,b)=>a-b),[8,11,12])
  assert.equal(picks[0].estimate,82941)
  assert.deepEqual(huntTrials([rows[0]],rows[0],16,{perKill:200,kills:360}),[])
})
test('Hunt ranks panel Pokémon XP, skips unsafe areas and ignores foreign regions',()=>{
  const rows=['base','fast','slow','risk'].map(name=>({region:'north',slug:name,name,level:80}))
  const panel=rows.map((r,i)=>({...r,xp:[100,300,200,500][i],kills:200,seconds:3,safe:i!==3}))
  panel.push({...panel[2],region:'south',xp:900})
  const picks=huntTrials(rows,rows[0],100,{kills:180,perKill:12},[],panel)
  assert.deepEqual(picks.map(p=>p.estimate),[300,200])
  assert.equal(picks[0].source,'/hunt')
})
test('Without panel the move type changes the shortlist order at equal level',()=>{
  const rows=['NORMAL','FIRE','GRASS'].map(name=>({name,slug:name,level:50,types:[name]}))
  const first=type=>huntTrials(rows,rows[0],100,{kills:180,perKill:12},[type])[0].slug
  assert.equal(first('WATER'),'FIRE')
  assert.equal(first('FIRE'),'GRASS')
})
test('Panel kill history remains separate from simulator and real cycle timing',()=>{
  const rows=[10,12,14].map(level=>({region:'a',name:String(level),level,slug:String(level)}))
  const panel=rows.slice(0,2).map(r=>({...r,xp:600000,kills:600,seconds:2,safe:true,observed:420}))
  const [direct,local]=huntTrials(rows,rows[0],80,{kills:360,perKill:100},[],panel)
  assert.equal(direct.perKill,1000)
  assert.equal(direct.observed,420)
  assert.equal(direct.kph,600)
  assert.equal(local.seconds,10.8)
  assert.equal(local.source,'local + /hunt')
})
