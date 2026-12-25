'use strict'
const {BrowserWindow,ipcMain,safeStorage,shell,dialog}=require('electron')
const path=require('node:path')
const {service,deviceSecret,allowedLink,monitorSubscription}=require('./subscription')
module.exports=async function activate(dir,origin,test,expire){
  const secret=deviceSecret(dir,safeStorage)
  const supportCode=require('node:crypto').createHash('sha256').update(secret).digest('hex')
  const check=service(origin,secret)
  let lastCheck=0,offline=false
  let pending=false,gate=null,current=null
  async function read(action,key){
    const data=await check(action,action==='redeem'?{key,live:!test}:current?.priceCents)
    if(data.live!==!test)throw Error('Ambiente de cobrança divergente')
    if(action!=='manage'||!current||gate&&!gate.isDestroyed()){current=data;lastCheck=Date.now();offline=false}
    return data
  }
  async function open(action){
    if(pending)return
    pending=true
    try{
      const data=await read(action)
      if(data.url&&(allowedLink(data.url)||(action==='manage'&&data.keys&&new URL(data.url).origin===origin&&!new URL(data.url).username&&!new URL(data.url).password)))await shell.openExternal(data.url)
      else if(!data.url&&data.state==='active')return
      else throw Error('Link inválido')
    }finally{pending=false}
  }
  try{await read('status')}catch{}
  if(current?.state!=='active'){
    gate=new BrowserWindow({width:640,height:740,autoHideMenuBar:true,
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'activation-preload.js')}})
    gate.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    gate.webContents.on('will-navigate',e=>e.preventDefault())
    const accepted=await new Promise((resolve,reject)=>{
      ipcMain.handle('subscription:gate',async(e,action,key)=>{
        if(e.sender!==gate.webContents||e.senderFrame!==gate.webContents.mainFrame||!['status','start','manage','redeem'].includes(action))return null
        try{
          if(action==='redeem'){
            if(!current?.keys||typeof key!=='string'||key.length>64)return null
            await read(action,key)
          }else if(action==='status')await read(action)
          else await open(action)
          const {state,priceCents,store,serviceEmail,manageable,live}=current
          if(state==='active'){gate.hide();resolve(true)}
          return {keys:!!current.keys,invalid:!!current.invalid,state,priceCents,store,serviceEmail,manageable,live,detail:current.detail,supportCode,revoked:!!current.revoked}
        }catch{return null}
      })
      gate.once('closed',()=>{ipcMain.removeHandler('subscription:gate');resolve(false)})
      gate.loadFile('activate.html').catch(reject)
    })
    if(!accepted)return false
  }
  const poll=monitorSubscription(async action=>{
    try{return await read(action)}catch(error){offline=true;throw error}
  },current,async()=>{
    await expire()
  })
  const timer=setInterval(()=>void poll(),60000)
  timer.unref()
  return {gate,poll,stop:()=>clearInterval(timer),
    details:()=>({lastCheck,offline,store:current.store,support:current.serviceEmail,until:current.until,cancels:current.cancels}),
    manage:async()=>{try{await open('manage')}catch{dialog.showErrorBox('Assinatura','Não foi possível abrir o portal. Tente novamente ou contate o suporte.')}}}
}
