const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {farmTotals}=require('./strategy')
test('stable four-account statistics reuse nodes and reflect disconnect and reconnect',()=>{
  let allocations=0
  function element(){
    allocations++
    return {children:[],append(...items){this.children.push(...items)},
      get lastElementChild(){return this.children.at(-1)},
      setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},hasAttribute(k){return k in this}}
  }
  const nodes={},$=id=>nodes[id]??=element()
  const source=fs.readFileSync('ui.js','utf8')
  const render=vm.runInNewContext(source.slice(source.indexOf('function updateLabel('),source.indexOf('let farmReading='))+'\nshowFarmOverview',
    {document:{createElement:element},$,farmTotals,prefs:{names:['A','B','C','D']}})
  const active={hunt:'Test',xp:200,kills:2,sessionXP:100,sessionTrainer:10,sessionKills:1}
  const rows=[active,active,active,active]
  render(rows)
  const initial=allocations
  for(let i=0;i<1200;i++)render(rows)
  assert.equal(allocations,initial)
  const bar=$('farmRows').children[0].children[1]
  rows[0]=null
  render(rows)
  assert.equal(bar.value,0)
  assert.equal($('farmMetrics').children[0].lastElementChild.textContent,'300')
  rows[0]={...active,xp:500}
  render(rows)
  assert.equal(bar.value,500)
  assert.equal($('farmRows').children[1].children[1].max,500)
})
test('unchanged bot labels skip repeated writes',()=>{
  let writes=0,text=''
  const node={get textContent(){return text},set textContent(v){writes++;text=v}}
  const source=fs.readFileSync('bot.js','utf8')
  const update=vm.runInNewContext(source.slice(source.indexOf('function updateDeckText('),source.indexOf('function captureTick('))+'\nupdateDeckText',{$:()=>node})
  for(let i=0;i<1000;i++)update('status','A')
  update('status','B')
  assert.equal(writes,2)
})
