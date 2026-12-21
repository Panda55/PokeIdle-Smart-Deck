const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('activation',{run:(action,key)=>ipcRenderer.invoke('subscription:gate',action,key)})

