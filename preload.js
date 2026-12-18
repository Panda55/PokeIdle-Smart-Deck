const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('deck',{manage:()=>ipcRenderer.invoke('deck:manage'),subscription:()=>ipcRenderer.invoke('deck:subscription'),edition:()=>ipcRenderer.invoke('deck:edition'),stopAll:()=>ipcRenderer.invoke('deck:stop-all'),report:()=>ipcRenderer.invoke('deck:report'),restoreGrid:()=>ipcRenderer.invoke('deck:restore-grid'),onGridRestored:fn=>{ipcRenderer.on('deck:grid-restored',()=>fn())},background:value=>ipcRenderer.invoke('deck:background',value),updateStatus:()=>ipcRenderer.invoke('deck:update-status'),updateCheck:()=>ipcRenderer.invoke('deck:update-check'),strategy:async(i,a,d)=>{
  const result=await ipcRenderer.invoke('deck:strategy',i,a,d).catch(e=>{
    throw Error(e.message.split('Error: ').pop())
  })
  if(!result?.ok)throw Error(result?.message||'Regra indisponível')
  return result.value
},updateInstall:()=>ipcRenderer.invoke('deck:update-install'),fullscreen:()=>ipcRenderer.invoke('deck:fullscreen'),visual:x=>ipcRenderer.invoke('deck:visual',x),prefs:()=>ipcRenderer.invoke('deck:prefs'),preferences:x=>ipcRenderer.invoke('deck:preferences',x),farmSnapshot:i=>ipcRenderer.invoke('deck:farm-snapshot',i),usage:()=>ipcRenderer.invoke('deck:usage'),health:()=>ipcRenderer.invoke('deck:health'),version:()=>ipcRenderer.invoke('deck:version'),layout:(p,f,c)=>ipcRenderer.invoke('deck:layout',p,f,c),command:(i,a,s)=>ipcRenderer.invoke('deck:command',i,a,s),reload:i=>ipcRenderer.invoke('deck:reload',i),browser:()=>ipcRenderer.invoke('deck:browser')});

