const test=require('node:test'),assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(require.resolve('./ui.js'),'utf8')
const code=source.slice(source.indexOf('function deckExpiry(')).split('\n}')[0]+'\n}'
const expiry=require('node:vm').runInNewContext('('+code+')')
test('subscription reminder thresholds and renewal',()=>{
 const now=1700000000000,h=3600000
 for(const [delta,expected] of [[73*h,null],[72*h,'3 d'],[48*h,'2 d'],[24*h,'24 h'],[h,'60 min'],[1,'1 min'],[0,null],[-1,null],[720*h,null]]){
  assert.equal(expiry(now+delta,now)?.short??null,expected)
 }
})
test('monthly badge follows renewal and preview leaves actual date unchanged',async()=>{
 const nodes={edition:{},subscriptionInfo:{},subscription:{append(...x){this.children=x}}}
 for(const x of Object.values(nodes))x.setAttribute=()=>{}
 let until=Date.now()+3600000,refresh
 const sandbox={$:id=>nodes[id],deck:{subscription:async()=>({until})},document:{createElement:()=>({setAttribute(){}}),addEventListener(){}},setInterval:f=>refresh=f,deckExpiry:expiry}
 require('node:vm').runInNewContext(source.slice(source.indexOf('  const badge=$(\'edition\')'),source.indexOf("  $('updateChannel').hidden")),sandbox)
 await refresh()
 assert.match(nodes.edition.textContent,/⚠/)
 const [btn,sample]=nodes.subscription.children
 btn.onclick()
 assert.match(sample.textContent,/Simulação/)
 btn.onclick()
 assert.equal(sample.textContent,'')
 until+=30*86400000
 await refresh()
 assert.equal(nodes.edition.textContent,'Mensal')
})
