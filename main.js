const {checkPage,assess,registerReload,recordHeartbeat,recoveryCurrent}=require('./monitor')
const {app,BrowserWindow,WebContentsView,Tray,Menu,nativeImage,powerSaveBlocker,powerMonitor,ipcMain,shell}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const metadata=require('./package.json')
const pro=metadata.edition==='monthly'
const betaDir=path.join(app.getPath('appData'),metadata.testEdition?'Smart Deck QA':pro?'Smart Deck Mensal':'PokeIdle Smart Deck Beta');fs.mkdirSync(betaDir,{recursive:true});app.setPath('userData',betaDir);app.setPath('sessionData',betaDir);
const bot='const previewOnly='+JSON.stringify(pro)+';\n'+fs.readFileSync(path.join(__dirname,'strategy.js'),'utf8')+'\n;'+fs.readFileSync(path.join(__dirname,'bot.js'),'utf8'),url='https://pokeidle.io/app';
const {autoUpdater}=require('electron-updater');
let updateState={status:'Aguardando',ready:false};
autoUpdater.autoDownload=false;
autoUpdater.autoInstallOnAppQuit=false;
autoUpdater.channel='beta';
autoUpdater.allowDowngrade=false;
autoUpdater.allowPrerelease=true;
let checking=false;
async function checkBeta(){
  if(pro)return {status:'Atualize com o instalador entregue pelo vendedor.'};
  if(!app.isPackaged)return {status:'Disponível apenas no EXE instalado'};
  if(checking||updateState.ready)return updateState;
  checking=true;
  try{
    const result=await autoUpdater.checkForUpdates();
    if(result?.isUpdateAvailable && updateState.available)await autoUpdater.downloadUpdate();
    return updateState;
  }finally{checking=false}
}

autoUpdater.on('error',e=>{updateState={status:'Erro: '+e.message,ready:false}});
autoUpdater.on('update-available',i=>{updateState={status:'Disponível: '+i.version,available:true,ready:false}});
autoUpdater.on('update-not-available',()=>{updateState={status:'Versão atualizada',ready:false}});
autoUpdater.on('download-progress',i=>{updateState={status:'Baixando '+Math.round(i.percent)+'%',ready:false}});
autoUpdater.on('update-downloaded',()=>{updateState={status:'Pronta para instalar',ready:true}});
let membership,win,tray,quitting=false,page='game',focus=-1;const views=[],health=[],pending=new Set();let prefs={background:true,names:['Conta 1','Conta 2','Conta 3','Conta 4'],theme:'dark',channel:'beta',visual:{splitX:50,splitY:50,mode:'grid',gap:8,zoom:[70,70,70,70],auto:true}};const prefPath=()=>path.join(app.getPath('userData'),'deck-preferences.json');function savePrefs(){safety.savePrefs(prefPath(),prefs)}
const origin=u=>{try{return new URL(u).origin}catch{return ''}};
const trusted=u=>origin(u)==='https://pokeidle.io';
const auth=u=>trusted(u)||origin(u)==='https://accounts.google.com';
const ids=['capture','cd','cl','sh','be','exclusive','wave','auto','interval','gain','retry','max'];
const limits={cd:[0.5,60],cl:[1,10],interval:[60,3600],gain:[0,100],retry:[3,60],max:[1,24]};
function visual(x){const clamp=(n,a,b,d)=>Number.isFinite(Number(n))?Math.max(a,Math.min(b,Number(n))):d;return {performance:['original','eco','night','ultra','low2','adaptive'].includes(x?.performance)?x.performance:'balanced',splitX:clamp(x?.splitX,20,80,50),splitY:clamp(x?.splitY,20,80,50),mode:['grid','side','vertical'].includes(x?.mode)?x.mode:'grid',gap:Math.round(clamp(x?.gap,0,24,8)),zoom:Array.from({length:4},(_,i)=>clamp(x?.zoom?.[i],40,150,70)),auto:x?.auto!==false}}
// Only aggregated measurements leave the main process.
function readUsage(metrics,pids){
  const summary=rows=>rows.length?{
    cpu:Math.round(rows.reduce((n,r)=>n+r.cpu.percentCPUUsage,0)*10)/10,
    ram:Math.round(rows.reduce((n,r)=>n+r.memory.workingSetSize,0)/1024)
  }:null
  return {
    accounts:pids.map(pid=>pid&&pids.filter(p=>p===pid).length===1?summary(metrics.filter(m=>m.pid===pid)):null),
    graphics:summary(metrics.filter(m=>m.type==='GPU')),
    total:summary(metrics)
  }
}
function makeGovernor(){
  // Start conservatively. Two high or four low 15-second samples per step.
  let level=1,high=0,low=0
  return {
    get level(){return level},
    reset(){high=low=0},
    sample(cpu){
      high=cpu>=18?high+1:0
      low=cpu<=8?low+1:0
      const next=high>=2?Math.max(0,level-1):low>=4?Math.min(3,level+1):level
      if(next===level)return false
      level=next
      high=low=0
      return true
    }
  }
}
const governor=makeGovernor()
const usageHistory=[]
let lastUsageAt=0,lastMode=''
function sampleUsage(){
  try{
    const now=Date.now()
    const mode=win.isMinimized()||!win.isVisible()?'Minimizado':page!=='game'?'Painel':focus>=0?'Foco':'Grade'
    const profile=prefs.visual.performance||'balanced'
    const scene=mode+'-'+profile+'-'+focus
    const metrics=app.getAppMetrics()
    if(lastUsageAt&&now-lastUsageAt<25000&&scene===lastMode){
      const data=readUsage(metrics,views.map(v=>v.webContents.isDestroyed()?0:v.webContents.getOSProcessId()))
      usageHistory.push({...data,at:now,mode,profile,limits:views.map((v,i)=>health[i]?.verifiedRate===rateCache.get(v.webContents)?health[i]?.verifiedRate:null)})
      if(usageHistory.length>20)usageHistory.shift()
      if(profile==='adaptive'&&(mode==='Grade'||mode==='Foco')){
        if(governor.sample(data.total.cpu))views.forEach(syncRate)
      }else governor.reset()
    }else governor.reset()
    lastMode=scene
    lastUsageAt=now
  }catch{lastUsageAt=0;governor.reset()}
}
const rateCache=new WeakMap()
function syncRate(v,i){
  const wc=v.webContents
  if(wc.isDestroyed()||!trusted(wc.getURL())||wc.isLoadingMainFrame())return
  const mode=prefs.visual.performance||'balanced'
  const minimized=win.isMinimized()||!win.isVisible()
  const hidden=page!=='game'||(focus>=0&&focus!==i)||minimized
  const fps=mode==='adaptive'?
    (hidden?2:focus>=0?[10,15,20,30][governor.level]:[2,5,10,20][governor.level]):
    mode==='low2'?(!hidden&&focus>=0?10:2):mode==='ultra'?(hidden?2:focus>=0?20:5):mode==='night'?(hidden?5:focus>=0?30:10):mode==='original'?0:minimized?5:hidden?(mode==='eco'?5:10):mode==='eco'?20:30
  if(rateCache.get(wc)===fps)return
  rateCache.set(wc,fps)
  wc.executeJavaScript("(()=>{const h=document.getElementById('psb08');if(!h?.setDeckRate)return false;h.setDeckRate("+fps+");return true})()")
    .then(ok=>{if(!ok)rateCache.delete(wc)}).catch(()=>rateCache.delete(wc))
}
let resizeTask
function queueLayout(){
  if(resizeTask)return
  resizeTask=setTimeout(()=>{resizeTask=null;layout()},45)
}
let railWidth=204
function layout(){if(!win||win.isDestroyed())return;const [w,h]=win.getContentSize(),top=112,p=prefs.visual,g=p.gap,cols=focus>=0?1:p.mode==='side'?4:p.mode==='vertical'?1:2,rows=focus>=0?1:4/cols;const aw=Math.max(cols,w-railWidth-g*(cols+1)),ah=Math.max(rows,h-top-g*(rows+1));views.forEach((v,i)=>{if(v.webContents.isDestroyed())return;const visible=page==='game'&&(focus<0||focus===i);syncRate(v,i);if(v.getVisible()!==visible)v.setVisible(visible);if(!visible)return;const j=focus>=0?0:i,c=j%cols,r=Math.floor(j/cols),sx=Math.round(aw*p.splitX/100),sy=Math.round(ah*p.splitY/100),x=cols===2?c*sx:Math.floor(c*aw/cols),y=rows===2?r*sy:Math.floor(r*ah/rows),width=cols===2?(c?aw-sx:sx):Math.floor((c+1)*aw/cols)-x,height=rows===2?(r?ah-sy:sy):Math.floor((r+1)*ah/rows)-y;const bounds={x:railWidth+g+c*g+x,y:top+g+r*g+y,width,height},old=v.getBounds();if(Object.keys(bounds).some(k=>bounds[k]!==old[k]))v.setBounds(bounds);const z=p.auto?Math.max(.4,Math.min(1,width/1000,height/650)):p.zoom[i]/100;if(Math.abs(v.webContents.getZoomFactor()-z)>.0001)v.webContents.setZoomFactor(z)})}
async function inject(wc){if(wc.isDestroyed()||!trusted(wc.getURL())||wc.isLoadingMainFrame())return;try{if(await wc.executeJavaScript("!!document.getElementById('psb08')"))return;await wc.executeJavaScript(`(()=>{if(location.origin!=='https://pokeidle.io'||!document.body)return;${bot}\n})()`)}catch(e){console.error('Bot:',e.message)}}
function guard(wc){wc.on('will-navigate',(e,u)=>{if(!auth(u))e.preventDefault()});wc.on('will-redirect',(e,u)=>{if(!auth(u))e.preventDefault()});wc.setWindowOpenHandler(({url:u})=>auth(u)?{action:'allow',overrideBrowserWindowOptions:{width:520,height:740,webPreferences:{session:wc.session,nodeIntegration:false,contextIsolation:true,sandbox:true}}}:{action:'deny'});wc.on('did-create-window',child=>guard(child.webContents))}
const safety=require('./safety')
async function stopEverywhere(){
  const results=await Promise.all(views.map(async(v,i)=>{
    let timer
    try{
      if(v.webContents.isDestroyed()||!trusted(v.webContents.getURL()))return false
      const state=await Promise.race([command(i,'stop'),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000)})])
      return state?.paused===true
    }catch{return false}finally{clearTimeout(timer)}
  }))
  return results
}
function setupSupport(){
  handle('deck:stop-all',stopEverywhere)
  handle('deck:edition',()=>pro?'monthly':'beta')
  handle('deck:report',()=>safety.diagnostics(app.getVersion(),health,views,background.held()))
}
function account(i){if(!Number.isInteger(i)||i<0||i>=views.length)throw Error('Conta inválida');return views[i].webContents}
function handle(name,fn){ipcMain.handle(name,(e,...args)=>{if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Origem inválida');return fn(...args)})}
async function command(i,action,settings){const wc=account(i);if(!trusted(wc.getURL()))throw Error('Abra o jogo nesta conta primeiro');await inject(wc);return wc.executeJavaScript(`(()=>{const r=document.getElementById('psb08')?.shadowRoot;if(!r)throw Error('Painel indisponível');const a=${JSON.stringify(action)},s=${JSON.stringify(settings||{})},ids=${JSON.stringify(ids)};if(a==='save'){for(const id of ids){if(!(id in s))continue;const e=r.getElementById(id);if(e.type==='checkbox')e.checked=s[id];else e.value=s[id];e.dispatchEvent(new Event('change'));}}else if(['start','stop','scan'].includes(a))r.getElementById(a).click();return {paused:r.getElementById('stop').dataset.paused==='true',settings:Object.fromEntries(ids.map(id=>{const e=r.getElementById(id);return [id,e.type==='checkbox'?e.checked:Number(e.value)]})),status:r.getElementById('status').textContent,current:r.getElementById('current').textContent,best:r.getElementById('best').textContent,counts:r.getElementById('counts').textContent,log:r.getElementById('log').textContent};})()`)}
handle('deck:strategy',async(i,action,data={})=>{
  const wc=account(i)
  if(!trusted(wc.getURL()))throw Error('Abra o jogo')
  if(!['read','plan','arm','cancel','catchOn','catchOff','pvpOn','pvpOff','pvpState','supplyRead','supplyOn','supplyOff','supplyStatus','ranking','tracker','beastPlan','beastOff','dexOdds','huntStart','huntStop','ruleStatus','preview'].includes(action))throw Error('Ação inválida')
  const {mode,table,kind,limit,item}=data
  if(action==='plan'){
    if(!['smart','xp','shiny','outland','hybrid'].includes(mode)||typeof table!=='string'||table.length>40000)throw Error('Plano inválido')
    require('./strategy').routes(table)
  }
  if(pro&&action==='arm')throw Error('Apenas simulação nesta edição')

  if(action==='arm'||action==='preview'){
    if(!['prey','buy','sell'].includes(kind)||!Number.isSafeInteger(limit)||limit<1||
       typeof item!=='string'||!item.trim()||item.length>100||/[\r\n]/.test(item)||
       (kind==='prey'&&!['spawn','captura','dano','defesa'].includes(item)))throw Error('Confira o alvo e o limite')
  }
  await inject(wc)
  return require('./rule-bridge').invokeRule(wc,action,{quoteAt:data.quoteAt,daily:data.daily,floor:data.floor,reserve:data.reserve,mode,table,kind,limit,item,learn:data.learn===true})

})
const {flushProfiles,shutdownOnce}=require('./profile')
const sessions=new Set()
const saveProfiles=()=>flushProfiles(sessions)
let installing=false
const finish=()=>{
  membership?.stop()
  quitting=true
  clearTimeout(resumeTimer);background.release()
  if(installing)autoUpdater.quitAndInstall()
  else app.quit()
}
const exitSafely=shutdownOnce(saveProfiles,finish,()=>{
  installing=false
  const answer=require('electron').dialog.showMessageBoxSync({
    type:'warning',buttons:['Continuar aberto','Sair sem salvar'],cancelId:0,
    message:'Não foi possível salvar todos os perfis. Verifique o espaço em disco e tente novamente.'
  })
  if(answer===1)finish()
})
app.on('before-quit',event=>{
  if(!quitting){event.preventDefault();void exitSafely();return}
  for(const v of views)if(!v.webContents.isDestroyed())v.webContents.close()
})
if(!app.requestSingleInstanceLock())app.exit(0)
app.on('second-instance',()=>{const target=win||BrowserWindow.getAllWindows()[0];if(target&&!target.isDestroyed()){target.show();target.restore();target.focus()}})
function trackProfile(wc){
  const session=wc.session
  sessions.add(session)
  let timer
  function schedule(){
    if(timer||quitting)return
    timer=setTimeout(()=>{
      timer=null
      if(!quitting)flushProfiles([session]).catch(()=>console.warn('Falha ao salvar perfil'))
    },1000)
    timer.unref()
  }
  session.cookies.on('changed',schedule)
  wc.on('did-finish-load',schedule)
  wc.on('did-navigate-in-page',schedule)
}
const background=require('./background').createBackgroundMode(powerSaveBlocker,()=>views.map(v=>v.webContents))
let resumeTimer
function applyBackground(){
  const state=background.apply(prefs.background)
  if(tray)tray.setToolTip('Smart Deck · '+(state.held?'Farm em segundo plano':'Energia padrão'))
  return state
}
function installBackground(){
  handle('deck:background',enabled=>{
    if(enabled!==undefined){
      if(typeof enabled!=='boolean')throw Error('Opção inválida')
      prefs.background=enabled
      savePrefs()
    }
    return applyBackground()
  })
  applyBackground()
  powerMonitor.on('suspend',()=>{
    if(!quitting)saveProfiles().catch(()=>console.warn('Falha ao salvar antes da suspensão'))
  })
  const resume=()=>{
    if(quitting)return
    clearTimeout(resumeTimer)
    resumeTimer=setTimeout(()=>{
      if(quitting)return
      if(membership)void membership.poll(true)
      applyBackground()
      views.forEach((view,i)=>{
        rateCache.delete(view.webContents)
        syncRate(view,i)
      })
      redraw()
      health.forEach((h,i)=>{h.fail=0;void watch(i)})
    },3000)
  }
  powerMonitor.on('resume',resume)
  powerMonitor.on('unlock-screen',resume)
}
app.whenReady().then(async()=>{
  if(pro){
    try{
      membership=await require('./activation')(betaDir,metadata.billingOrigin,metadata.testEdition===true,async()=>{
        await stopEverywhere()
        await saveProfiles().catch(()=>{})
        require('electron').dialog.showErrorBox('Acesso interrompido','Reabra o Smart Deck para verificar sua assinatura. Se já pagou, não pague novamente.')
        app.quit()
      })
    }catch{require('electron').dialog.showErrorBox('Ativação','Não foi possível iniciar a verificação. Confira o acesso ao perfil.')}
    if(!membership){app.quit();return}
    handle('deck:manage',()=>membership.manage())
    handle('deck:subscription',()=>membership.details())
  }
  try{const x=safety.loadPrefs(prefPath());if(Array.isArray(x.names)&&x.names.length===4)prefs.names=x.names.map(String);if(['dark','light'].includes(x.theme))prefs.theme=x.theme;prefs.channel=x.channel==='beta'?'beta':'stable';prefs.visual=visual(x.visual);prefs.background=x.background!==false}catch{}const icon=nativeImage.createFromPath(path.join(__dirname,'icon.png'));win=new BrowserWindow({icon,width:1500,height:950,minWidth:800,minHeight:600,title:pro?'Smart Deck Mensal':'Smart Deck Beta',backgroundColor:'#101521',webPreferences:{preload:path.join(__dirname,'preload.js'),nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:true}});membership?.gate?.destroy();win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
for(let i=0;i<4;i++){const v=new WebContentsView({webPreferences:{partition:'persist:smartdeck-'+(i+1),nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:!prefs.background}});views.push(v);trackProfile(v.webContents);
v.webContents.session.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false))
v.webContents.session.setPermissionCheckHandler(()=>false)
v.webContents.session.on('will-download',event=>event.preventDefault())
health.push({state:'Carregando',last:0,fail:0,retry:0,generation:0});win.contentView.addChildView(v);guard(v.webContents);v.webContents.on('did-start-navigation',(_e,_u,inPlace,main)=>{
  if(main&&!inPlace){
    const h=health[i];h.generation++;h.stableSince=null;h.loadingSince=Date.now();h.loadFailed=false;h.fail=0
  }
})
v.webContents.on('did-stop-loading',()=>void inject(v.webContents))
v.webContents.on('did-finish-load',()=>{health[i].loadFailed=false;health[i].loadingSince=null;inject(v.webContents).then(()=>{rateCache.delete(v.webContents);layout()})});v.webContents.on('render-process-gone',()=>{health[i].state='Renderizador interrompido';recover(i)});v.webContents.on('did-fail-load',(_e,code,_desc,_url,main)=>{if(main&&code!==-3){health[i].loadFailed=true;health[i].state='Falha de conexão';recover(i)}});v.webContents.loadURL(url).catch(console.error)}
handle('deck:update-status',()=>updateState);
handle('deck:update-check',checkBeta);
if(app.isPackaged&&!pro){
  const tick=()=>{if(prefs.channel==='beta'&&!quitting)checkBeta().catch(()=>{})};
  setTimeout(tick,30000).unref();
  setInterval(tick,21600000).unref();
}
handle('deck:update-install',async()=>{if(!updateState.ready)throw Error('Atualização não baixada');installing=true;await exitSafely()});
handle('deck:fullscreen',()=>win.setFullScreen(!win.isFullScreen()));handle('deck:visual',x=>{prefs.visual=visual(x);savePrefs();layout();return prefs.visual});handle('deck:prefs',()=>prefs);handle('deck:preferences',(x)=>{if(!Array.isArray(x.names)||x.names.length!==4||!['dark','light'].includes(x.theme))throw Error('Preferências inválidas');prefs={...prefs,channel:x.channel==='beta'?'beta':'stable',names:x.names.map(n=>String(n).trim().slice(0,40)),theme:x.theme};savePrefs();return prefs});handle('deck:usage',()=>usageHistory);handle('deck:health',()=>health);handle('deck:farm-snapshot',async i=>{const wc=account(i);if(!trusted(wc.getURL()))return null;let timeout,raw
try{
  raw=await Promise.race([wc.executeJavaScript("document.getElementById('psb08')?.dataset.farmSnapshot||null"),new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),3000)})])
}finally{clearTimeout(timeout)}
if(!raw)return null;const x=JSON.parse(raw);if(!Number.isFinite(x.observedAt)||Math.abs(Date.now()-x.observedAt)>15000)return null;return {sessionXP:Number.isSafeInteger(x.sessionXP)&&x.sessionXP>=0?x.sessionXP:0,sessionTrainer:Number.isSafeInteger(x.sessionTrainer)&&x.sessionTrainer>=0?x.sessionTrainer:0,sessionKills:Number.isSafeInteger(x.sessionKills)&&x.sessionKills>=0?x.sessionKills:0,hunting:x.hunting===true,recommendation:String(x.recommendation||"").slice(0,300),hunt:String(x.hunt||'').slice(0,200),reason:String(x.reason||"").slice(0,12),seconds:Number(x.seconds)||0,count:Number(x.count)||0,trainer:Number(x.trainer)||0,total:Number(x.total)||0,perKill:Number(x.perKill)||0,xp:Number(x.xp)||0,kills:Number(x.kills)||0,captureOn:x.captureOn===true,active:x.active===true,busy:x.busy===true,lastThrow:Number(x.lastThrow)||0,targets:Number(x.targets)||0,captureClicks:Number(x.captureClicks)||0,shinyClicks:Number(x.shinyClicks)||0,beastClicks:Number(x.beastClicks)||0,shinyAnnouncements:Number(x.shinyAnnouncements)||0,confirmedTrips:Number(x.confirmedTrips)||0,observedAt:x.observedAt}});handle('deck:version',()=>app.getVersion());handle('deck:layout',(p,f,compact)=>{if(!['game','accounts','settings','help'].includes(p)||![-1,0,1,2,3].includes(f))throw Error('Vista inválida');if(typeof compact==='boolean')railWidth=compact?64:204;page=p;focus=f;layout()});handle('deck:command',(i,a,s)=>{if(!['read','save','start','stop','scan'].includes(a))throw Error('Ação inválida');const clean={};if(a==='save'){for(const id of ids){if(!(id in (s||{})))continue;if(limits[id]){const n=Number(s[id]);if(!Number.isFinite(n))throw Error('Valor inválido');clean[id]=Math.max(limits[id][0],Math.min(limits[id][1],n))}else{if(typeof s[id]!=='boolean')throw Error('Valor inválido');clean[id]=s[id]}}}return command(i,a,clean)});handle('deck:reload',i=>account(i).loadURL(url));handle('deck:browser',()=>shell.openExternal(url));
setupSupport();installRecovery();installBackground();await win.loadFile('index.html');layout();win.on('resize',queueLayout);for(const event of ['hide','show','minimize','restore'])win.on(event,()=>views.forEach(syncRate));win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}});const show=()=>{win.show();win.restore();win.focus();layout()};tray=new Tray(icon.resize({width:32,height:32}));applyBackground();tray.setContextMenu(Menu.buildFromTemplate([{label:'Abrir',click:show},{label:'Restaurar quatro telas',click:restoreGrid},{label:'Sair',click:()=>app.quit()}]));tray.on('double-click',show);Menu.setApplicationMenu(null);setInterval(()=>{if(!quitting){sampleUsage();if(prefs.background&&!background.held())applyBackground();views.forEach((_,i)=>watch(i))}},15000).unref();setInterval(()=>{if(!quitting)saveProfiles().catch(()=>console.warn('Falha ao salvar perfis'))},30000).unref();
win.on('hide',()=>{if(!quitting)saveProfiles().catch(()=>console.warn('Falha ao salvar perfis'))});
});


const {repairGrid}=require('./grid')
let paintTimer
function paintGrid(force){
  if(quitting||page!=='game'||!win||win.isDestroyed()||win.isMinimized()||!win.isVisible())return
  if(repairGrid(win.contentView,views,focus,layout,force)){
    win.webContents.invalidate()
    if(!force)health.forEach(h=>note(h,'Grade restaurada'))
  }
}
function redraw(){
  clearTimeout(paintTimer)
  paintTimer=setTimeout(()=>paintGrid(true),250)
}
function restoreGrid(){
  if(quitting||win.isDestroyed())return
  page='game'
  focus=-1
  if(win.isMinimized())win.restore()
  win.show()
  win.webContents.send('deck:grid-restored')
  redraw()
}
function installRecovery(){
  handle('deck:restore-grid',()=>restoreGrid())
  for(const event of ['restore','show','leave-full-screen','enter-full-screen'])win.on(event,redraw)
  require('electron').screen.on('display-metrics-changed',redraw)
  setInterval(()=>paintGrid(false),4000).unref()
  for(const wc of [win.webContents,...views.map(v=>v.webContents)]){
    wc.on('before-input-event',(event,key)=>{
      if(key.type==='keyDown'&&key.control&&key.shift&&key.code==='KeyG'&&!key.isAutoRepeat){
        event.preventDefault()
        restoreGrid()
      }
    })
  }
  let lastShell=0
  win.webContents.on('render-process-gone',()=>{
    if(quitting||Date.now()-lastShell<30000)return
    lastShell=Date.now()
    page='game'
    focus=-1
    layout()
    setTimeout(()=>{if(!quitting&&!win.isDestroyed())win.loadFile('index.html').catch(()=>{})},1200)
  })
  app.on('child-process-gone',(_,details)=>{
    if(quitting||details.type!=='GPU')return
    for(const h of health)note(h,'Reinício gráfico')
    setTimeout(redraw,1500)
  })
}
function note(h,event){
  h.event=new Date().toLocaleTimeString('pt-BR')+' · '+event
}
function recover(i){
  const h=health[i],wc=views[i].webContents
  if(quitting||wc.isDestroyed()||pending.has(i)||Date.now()<h.retry)return
  if(wc.getURL()&&!trusted(wc.getURL()))return
  const generation=h.generation
  h.stableSince=null
  pending.add(i)
  note(h,h.state)
  h.state='Verificando reconexão'
  setTimeout(async()=>{
    try{
      if(quitting||wc.isDestroyed()||generation!==h.generation)return
      if(wc.getURL()&&!trusted(wc.getURL()))return
      if(!wc.isCrashed()&&!wc.isLoadingMainFrame()){
        const x=await checkPage(wc,3000).catch(()=>null)
        if(!recoveryCurrent(h,generation,wc,quitting,trusted))return
        if(x){
          try{
            const state=assess(h,x,Date.now())
            if(!h.loadFailed||x.login||x.game){
              h.state=state;h.fail=0;return
            }
          }catch{}
        }
      }
      if(!recoveryCurrent(h,generation,wc,quitting,trusted))return
      h.state='Reabrindo jogo'
      h.fail=0
      const delay=registerReload(h,Date.now())
      note(h,'Reconexão automática · intervalo '+delay/1000+' s')
      wc.loadURL(url).catch(error=>{
        if(error?.code==='ERR_ABORTED'||h.generation>generation+1||quitting||wc.isDestroyed())return
        h.state='Falha ao reconectar';h.loadFailed=true
      })
    }finally{pending.delete(i)}
  },3000+i*1600)
}
async function watch(i){
  const h=health[i],wc=views[i].webContents
  if(quitting||wc.isDestroyed()||pending.has(i)||h.checking)return
  if(!trusted(wc.getURL())&&wc.getURL()){h.state='Login / navegação';return}
  if(wc.isCrashed()||h.loadFailed){
    h.stableSince=null
    if(h.retry>Date.now())h.state='Nova tentativa em '+Math.ceil((h.retry-Date.now())/1000)+' s'
    recover(i);return
  }
  if(wc.isLoadingMainFrame()){
    h.loadingSince??=Date.now()
    if(Date.now()-h.loadingSince>90000&&h.seenGame){h.state='Carregamento travado';recover(i)}
    return
  }
  h.loadingSince=null
  if(!trusted(wc.getURL()))return
  h.checking=true
  const generation=h.generation
  try{
    const x=await checkPage(wc)
    if(generation!==h.generation||quitting)return
    if(!x.beat&&x.game){
      await inject(wc)
      if(generation!==h.generation||quitting)return
      rateCache.delete(wc)
    }
    h.verifiedRate=x.rate
    if(x.rate!==rateCache.get(wc))rateCache.delete(wc)
    syncRate(views[i],i)
    h.state=assess(h,x,Date.now())
    recordHeartbeat(h,Date.now())
    h.last=x.beat
    h.fail=0
  }catch(e){
    if(generation!==h.generation||quitting)return
    h.stableSince=null
    h.state=['Tela vazia','Automação sem resposta'].includes(e.message)?e.message:'Sem resposta'
    if(++h.fail>=3)recover(i)
  }finally{h.checking=false}
}
