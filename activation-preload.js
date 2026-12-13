const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('activation',{run:action=>ipcRenderer.invoke('subscription:gate',action)})
