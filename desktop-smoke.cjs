// Exercise the real main process, sandboxed preload, activation window and four
// views with a private temporary profile and local responses only.
const {app,session,BrowserWindow}=require('electron')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const crypto=require('node:crypto')
const assert=require('node:assert/strict')
const {issue}=require('./seller.cjs')
const isolated=fs.mkdtempSync(path.join(os.tmpdir(),'smart-deck-qa-'))
app.setPath('appData',isolated)
const pkg=require('./package.json')
const keys=crypto.generateKeyPairSync('ed25519')
pkg.edition='individual'
pkg.testEdition=true
pkg.licensePublicKey=keys.publicKey.export({type:'spki',format:'pem'})
let requests=0
app.whenReady().then(()=>{
  for(let i=1;i<=4;i++){
    session.fromPartition('persist:smartdeck-'+i).protocol.handle('https',req=>{
      if(req.url!=='https://pokeidle.io/app')return new Response('',{status:404})
      requests++
      return new Response('<!doctype html><html><body><div id="hud-hunt">Route '+i+'</div><div id="caidos-lista"></div></body></html>',{headers:{'Content-Type':'text/html'}})
    })
  }
})
const delay=ms=>new Promise(done=>setTimeout(done,ms))
async function waitFor(fn,description){
  for(let i=0;i<120;i++){
    const value=await fn()
    if(value)return value
    await delay(100)
  }
  throw Error('Timeout '+description)
}
const windowFor=file=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/'+file)&&!w.webContents.isLoadingMainFrame())
async function test(){
  const gate=await waitFor(()=>windowFor('activate.html'),'activation')
  const id=await gate.webContents.executeJavaScript('window.activation.identity()')
  assert.equal(await gate.webContents.executeJavaScript("window.activation.enter('bad')"),false)
  assert.equal(requests,0)
  const token=issue(keys.privateKey,id)
  await gate.webContents.executeJavaScript('window.activation.enter('+JSON.stringify(token)+')').catch(()=>{})
  const win=await waitFor(()=>windowFor('index.html'),'home')
  const run=js=>win.webContents.executeJavaScript(js)
  await waitFor(()=>run("document.getElementById('edition').textContent==='Individual'"),'edition')
  await waitFor(()=>requests>=4,'accounts')
  await delay(1000)
  for(const view of win.contentView.children){
    if(view.webContents)console.log('QA',await view.webContents.executeJavaScript('[location.origin,document.readyState,!!document.getElementById("psb08"),!!document.getElementById("psb08")?.dataset.farmSnapshot]'))
  }
  await waitFor(()=>run("Promise.all([0,1,2,3].map(i=>deck.farmSnapshot(i))).then(a=>a.every(Boolean))"),'telemetry')
  assert.equal(await run("deck.strategy(0,'arm',{kind:'buy',item:'Test',limit:1}).then(()=>false,()=>true)"),true)
  assert.equal(await run('deck.stopAll().then(a=>a.length===4&&a.every(Boolean))'),true)
  assert.equal(await run("deck.report().then(raw=>JSON.parse(raw).accounts.length)"),4)
  await run("document.querySelector('[data-page=help]').click()")
  await waitFor(()=>run("!document.getElementById('help').hidden"),'help')
  await run("deck.restoreGrid()")
  await delay(600)
  assert.equal(requests,4)
  console.log('Desktop offline smoke passed')
  app.quit()
}
setTimeout(()=>{console.error('Desktop QA timeout');app.exit(1)},60000).unref()
require('./main.js')
test().catch(e=>{console.error(e.message);app.exit(1)})
