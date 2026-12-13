'use strict'
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')

function writeLocal(file,data){
  const tmp=path.join(path.dirname(file),'.'+crypto.randomUUID()+'.tmp')
  try{
    fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600,flush:true})
    fs.renameSync(tmp,file)
  } finally {fs.rmSync(tmp,{force:true})}
}
function loadPrefs(file){
  for(const name of [file,file+'.bak']){
    try{
      const data=JSON.parse(fs.readFileSync(name,'utf8'))
      if(data&&typeof data==='object'&&!Array.isArray(data))return data
    }catch{}
  }
  return {}
}
function savePrefs(file,prefs){
  const old=loadPrefs(file)
  if(Object.keys(old).length)writeLocal(file+'.bak',JSON.stringify(old))
  writeLocal(file,JSON.stringify(prefs))
}
// Only include numerical counts and fixed status codes. Never export page text.
function diagnostics(version,health,views,held){
  return JSON.stringify({
    version,system:process.platform,arch:process.arch,energyRequest:!!held,
    time:new Date().toISOString(),
    accounts:health.map((h,i)=>{
      const wc=views[i].webContents
      return {slot:i+1,closed:wc.isDestroyed(),crashed:!wc.isDestroyed()&&wc.isCrashed(),
        seenGame:!!h.seenGame,failedLoad:!!h.loadFailed,failures:Number(h.fail)||0,
        heartbeatSeconds:h.last>0?Math.max(0,Math.floor((Date.now()-h.last)/1000)):null}
    })
  },null,2)
}
module.exports={writeLocal,loadPrefs,savePrefs,diagnostics}
