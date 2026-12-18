const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const source=require('node:fs').readFileSync('bot.js','utf8')
function account(){
  const clicks=[]
  let selected='Ultra Ball'
  const target={dataset:{slot:'1',shiny:'true'},querySelector:()=>null,getAttribute:()=>null,click:()=>clicks.push(selected)}
  const entry={name:'1',shiny:true}
  const balls=['Ultra Ball','Beast Ball'].map(title=>({title,classList:{contains:key=>key==='on'&&title===selected},click:()=>{selected=title}}))
  const api=vm.runInNewContext(source.slice(source.indexOf('const ballName='),source.indexOf('let blockedBall='))+
    '\n;({throwProtected,compareTargets,stats:()=>[shinyClicks,beastClicks]})',
    {norm:s=>s.toLowerCase(),ballOptions:()=>balls,$:()=>({checked:true}),visible:()=>true,catching:()=>true,busy:false,armed:false})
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
