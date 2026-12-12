const test=require('node:test')
const assert=require('node:assert/strict')
const {routes,rank,shinyChance,preyCost,orderAllowed}=require('./strategy')
const rows=routes('kanto;A;10;100;0;0\noutland;B;150;90;0,02;5\noutland;C;150;20;0,04;1')
for(const [mode,name] of Object.entries({xp:'A',outland:'B',hybrid:'B',shiny:'C'})){
  test(mode,()=>assert.equal(rank(rows,mode,x=>x.name==='A').best.name,name))
}
test('unknown hunt cannot trigger travel',()=>assert.equal(rank(rows,'xp',()=>false).gain,null))
test('invalid routes',()=>{
  for(const s of ['a;b;1;-1;2;3','a;b;1;;2;3','a;b;1;1;2;3\na;b;1;1;2;3'])assert.throws(()=>routes(s))
})
test('shiny probability',()=>{
  assert.equal(shinyChance(2,2),.75)
  assert.equal(shinyChance(1,0),0)
  assert.equal(shinyChance(1,4),1)
  assert.throws(()=>shinyChance(0,1))
})
test('prey price and budget',()=>{
  const title='Roletar só Bônus de novo: 2.000.000 Coins'
  assert.equal(preyCost(title,2000000),2000000)
  assert.equal(preyCost(title,1999999),0)
  assert.equal(preyCost(title.replace('Coins','Gemas'),3000000),0)
})
test('market quantity, total and direction',()=>{
  const lines='Item: A\nQuantidade: 1\nTotal: 5 Gemas'
  const rule={item:'A',kind:'buy',limit:5}
  assert.ok(orderAllowed(rule,'Comprar',lines))
  for(const s of [lines+'\nTotal: 5 Gemas',lines.replace('5','6'),lines.replace('1','10'),lines.replace('A','B')])assert.ok(!orderAllowed(rule,'Comprar',s))
  assert.ok(!orderAllowed(rule,'Vender',lines))
  assert.ok(orderAllowed({...rule,kind:'sell'},'Anunciar',lines))
  assert.ok(!orderAllowed({...rule,kind:'sell',limit:6},'Anunciar',lines))
})
test('estimated return from drops',()=>{
  const {outland}=require('./farm-math')
  const input={killsPerHour:100,multiplier:1,drops:[{baseProbability:.05,price:3}]}
  assert.equal(outland(input).net,15)
  input.drops[0].baseProbability=2
  assert.throws(()=>outland(input))
})
test('RMT preview explains each decision and matches the live filter',()=>{
  const {inspectOrder}=require('./strategy')
  const rule={kind:'buy',limit:7,item:'Boss Token'}
  const base='Item: Boss Token\nQuantidade: 1\nTotal: 7 Gemas'
  for(const [lines,reason] of [[base,/Dentro/],[base.replace('7','8'),/acima/],[base.replace('Boss','Other'),/nome/],[base.replace('1','2'),/quantidade/],[base+'\nTotal: 6 Gemas',/repetidos/]]){
    const result=inspectOrder(rule,'Comprar',lines)
    assert.match(result.text,reason)
    assert.equal(result.ok,lines===base)
    assert.equal(result.ok,orderAllowed(rule,'Comprar',lines))
  }
})
