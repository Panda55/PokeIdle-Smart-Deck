'use strict'
// Reattach existing native views. Never navigate, change storage or start a bot.
function repairGrid(parent,views,focus,layout,force=false){
  const attached=new Set(parent.children)
  const live=views.filter(v=>!v.webContents.isDestroyed())
  const broken=views.some((v,i)=>{
    if(v.webContents.isDestroyed()||(focus!==-1&&focus!==i))return false
    const bounds=v.getBounds()
    return !attached.has(v)||!v.getVisible()||bounds.width<1||bounds.height<1
  })
  if(!force&&!broken)return false
  for(const v of live){
    if(attached.has(v)){
      v.setVisible(false)
      parent.removeChildView(v)
    }
    parent.addChildView(v)
  }
  layout()
  for(const v of live){
    if(v.getVisible()&&!v.webContents.isCrashed())v.webContents.invalidate()
  }
  return true
}
module.exports={repairGrid}
