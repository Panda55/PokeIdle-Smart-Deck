const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const source=require('node:fs').readFileSync('bot.js','utf8')
function account(){
  const clicks=[]
  let selected='Ultra Ball'
  const target={dataset:{slot:'1',shiny:'true'},querySelector:()=>null,getAttribute:()=>null,click:()=>clicks.push(selected)}
  const entry={name:'1',shiny:true}
  const balls=['Ultra Ball','Beast Ball'].map(title=>({title:title+' — você tem 20',classList:{contains:key=>key==='on'&&title===selected},click:()=>{selected=title}}))
  const api=vm.runInNewContext(source.slice(source.indexOf('const ballName='),source.indexOf('let blockedBall='))+
    '\n;({throwProtected,compareTargets,stats:()=>[shinyClicks,beastClicks]})',
    {beastPlan:{species:'1',until:Date.now()+60000,left:1,reserve:2},norm:s=>s.toLowerCase(),ballOptions:()=>balls,$:()=>({checked:true}),visible:()=>true,catching:()=>true,busy:false,armed:false})
  return {api,target,entry,balls,clicks,selected:()=>selected}
}
test('four independent accounts use Beast once, restore and count attempts',()=>{
  for(const {api,target,entry,clicks,selected} of Array.from({length:4},account)){
    assert.ok(api.throwProtected(target,entry))
    assert.equal(selected(),'Ultra Ball')
    assert.ok(api.throwProtected(target,entry))
    target.dataset.shiny='false'
    assert.ok(api.throwProtected(target,{name:'1',shiny:false}))
    assert.deepEqual(clicks,['Beast Ball','Ultra Ball','Ultra Ball'])
    assert.deepEqual([...api.stats()],[2,1])
  }
})
test('target slot replaced while selecting Beast cancels the throw',()=>{
  const {api,target,entry,balls,clicks,selected}=account()
  const select=balls[1].click
  balls[1].click=()=>{select();target.dataset.slot='2'}
  assert.equal(api.throwProtected(target,entry),false)
  assert.equal(selected(),'Ultra Ball')
  assert.equal(clicks.length,0)
})
test('shiny first, then urgent retry before fresh normal target',()=>{
  const {api}=account()
  const rows=[{life:90,count:0},{life:20,count:1},{life:80,count:2,shiny:true}].map(entry=>({entry:{shiny:false,...entry}}))
  assert.deepEqual(rows.sort(api.compareTargets).map(x=>x.entry.life),[80,20,90])
})

test('Beast disabled by default, missing stock, expired rule, mismatched species and reserve',()=>{
 const src=source.slice(source.indexOf('function allowBeast'),source.indexOf('function throwProtected'))
 const valid={species:'abra',left:1,reserve:10,until:Date.now()+50000}
 const allowed=(plan,title='Beast Ball — você tem 11')=>vm.runInNewContext(src+';allowBeast(entry,rare)',{entry:{name:'Abra Nv12'},rare:{title},norm:s=>s.toLowerCase(),beastPlan:plan})
 assert.ok(allowed(valid))
 for(const plan of [null,{...valid,left:0},{...valid,reserve:11},{...valid,until:0},{...valid,species:'ditto'}])assert.equal(allowed(plan),false)
 assert.equal(allowed(valid,'Beast Ball'),false)
})
test('session reads only unambiguous paired game counters',()=>{
 const src=source.slice(source.indexOf('function sessionShiny'),source.indexOf('function tracker('))
 const read=(seen,caught)=>vm.runInNewContext(src+';sessionShiny()',{visible:()=>true,document:{querySelectorAll:q=>(q.includes('Vistos')?seen:caught).map(textContent=>({textContent}))}})
 assert.equal(read(['2'],['1']).caught,1)
 assert.equal(read(['1'],['2']),null)
 assert.equal(read([],[]),null)
 assert.equal(read(['2','2'],['1']),null)
})
test('shiny capture thresholds are minimal with or without lure',()=>{
 const {shinyForecast}=require('./strategy')
 for(const lure of [false,true])for(const pct of [1,10,50,100]){
   const f=shinyForecast(24000,500,pct,lure)
   for(const [n,p] of [[f.median,.5],[f.p90,.9],[f.p99,.99]]){
     assert.ok(shinyForecast(24000,n,pct,lure).caught>=p)
     assert.ok(shinyForecast(24000,n-1,pct,lure).caught<p)
   }
 }
})
