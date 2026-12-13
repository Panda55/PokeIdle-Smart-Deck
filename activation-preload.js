const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('activation',{
  identity:()=>ipcRenderer.invoke('activation:id'),
  enter:token=>ipcRenderer.invoke('activation:enter',token)
})
