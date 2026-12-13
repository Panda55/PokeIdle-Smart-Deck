'use strict'
const {BrowserWindow,ipcMain,safeStorage,shell,dialog}=require('electron')
const path=require('node:path')
const {service,deviceSecret,allowedLink,monitorSubscription}=require('./subscription')
module.exports=async function activate(dir,origin,test,expire){
  const secret=deviceSecret(dir,safeStorage)
  const supportCode=require('node:crypto').createHash('sha256').update(secret).digest('hex')
  const check=service(origin,secret)
  let pending=false,gate=null,current=null
  async function read(action){
    const data=await check(action,current?.priceCents)
    if(data.live!==!test)throw Error('Ambiente de cobrança divergente')
    current=data
    return data
  }
  async function open(action){
    if(pending)return
    pending=true
    try{
      const data=await read(action)
      if(data.url&&allowedLink(data.url))await shell.openExternal(data.url)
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
      ipcMain.handle('subscription:gate',async(e,action)=>{
        if(e.sender!==gate.webContents||e.senderFrame!==gate.webContents.mainFrame||!['status','start','manage'].includes(action))return null
        try{
          if(action==='status')await read(action)
          else await open(action)
          const {state,priceCents,store,serviceEmail,manageable,live}=current
          if(state==='active'){gate.hide();resolve(true)}
          return {state,priceCents,store,serviceEmail,manageable,live,detail:current.detail,supportCode,revoked:!!current.revoked}
        }catch{return null}
      })
      gate.once('closed',()=>{ipcMain.removeHandler('subscription:gate');resolve(false)})
      gate.loadFile('activate.html').catch(reject)
    })
    if(!accepted)return false
  }
  const poll=monitorSubscription(read,current,async()=>{
    await expire()
  })
  const timer=setInterval(()=>void poll(),60000)
  timer.unref()
  return {gate,poll,stop:()=>clearInterval(timer),
    details:()=>({store:current.store,support:current.serviceEmail,until:current.until,cancels:current.cancels}),
    manage:async()=>{try{await open('manage')}catch{dialog.showErrorBox('Assinatura','Não foi possível abrir o portal. Tente novamente ou contate o suporte.')}}}
}
