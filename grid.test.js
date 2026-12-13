const test=require('node:test')
const assert=require('node:assert/strict')
const {repairGrid}=require('./grid')
function fixture(focus=-1){
  const views=Array.from({length:4},(_,i)=>({
    shown:focus===-1||focus===i,
    getBounds:()=>({width:400,height:250}),
    setVisible(x){this.shown=x},getVisible(){return this.shown},
    webContents:{isDestroyed:()=>false,isCrashed:()=>false,invalidate(){}}
  }))
  const parent={children:views.slice(),removeChildView(v){this.children.splice(this.children.indexOf(v),1)},addChildView(v){this.children.push(v)}}
  const run=force=>repairGrid(parent,views,focus,()=>views.forEach((v,i)=>v.setVisible(focus<0||focus===i)),force)
  return {parent,views,run}
}
test('repair missing, hidden and zero-sized panels without replacing sessions',()=>{
  const {parent,views,run}=fixture()
  const sessions=views.map(v=>v.webContents)
  assert.equal(run(),false)
  parent.children.length=0
  assert.ok(run())
  views.forEach(v=>v.setVisible(false))
  assert.ok(run())
  assert.ok(views.every(v=>v.getVisible()))
  views[0].getBounds=()=>({width:0,height:0})
  assert.ok(run())
  parent.children.forEach((v,i)=>assert.equal(v.webContents,sessions[i]))
})
test('normal focus mode stays untouched during checks and redraw',()=>{
  const {views,run}=fixture(2)
  assert.equal(run(),false)
  assert.ok(run(true))
  assert.deepEqual(views.map(v=>v.getVisible()),[false,false,true,false])
})
