const {BrowserWindow,ipcMain}=require('electron')
const path=require('node:path')
const {licenseStore}=require('./licensing')
module.exports=async function activate(dir,key){
  const store=licenseStore(dir,key)
  if(store.active())return true
  const gate=new BrowserWindow({width:635,height:680,autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'activation-preload.js')}})
  gate.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  gate.webContents.on('will-navigate',e=>e.preventDefault())
  const valid=e=>e.sender===gate.webContents&&e.senderFrame===gate.webContents.mainFrame
  let accepted=false
  return new Promise((resolve,reject)=>{
    ipcMain.handle('activation:id',e=>valid(e)?store.id:null)
    ipcMain.handle('activation:enter',(e,token)=>{
      if(!valid(e)||!store.activate(token))return false
      accepted=true
      gate.hide()
      resolve(gate)
      return true
    })
    gate.once('closed',()=>{
      ipcMain.removeHandler('activation:id')
      ipcMain.removeHandler('activation:enter')
      if(!accepted)resolve(false)
    })
    gate.loadFile('activate.html').catch(reject)
  })
}
