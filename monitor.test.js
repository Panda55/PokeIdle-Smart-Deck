const {test}=require('node:test')
const assert=require('node:assert/strict')
const {checkPage,assess}=require('./monitor')
test('a live bot cannot mask four blank games',()=>{
  const accounts=Array.from({length:4},()=>({}))
  for(const h of accounts){
    assert.equal(assess(h,{game:true,beat:99000},100000),'Operacional')
    assert.throws(()=>assess(h,{blank:true,beat:100000},100000),/vazia/)
    assert.equal(assess(h,{login:true},100000),'Login ou confirmação')
  }
})
test('initial blank pages and stale game timers are distinct',()=>{
  assert.equal(assess({},{blank:true},100000),'Aguardando jogo')
  assert.throws(()=>assess({},{game:true,beat:1},100000),/resposta/)
})
test('a nonresponsive renderer never holds the whole dashboard',async()=>{
  await assert.rejects(checkPage({executeJavaScript:()=>new Promise(()=>{})},10),/Sem resposta/)
})
