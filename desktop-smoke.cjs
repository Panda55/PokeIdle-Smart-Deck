// Exercise the real main process, sandboxed preload, activation window and four
// views with a private temporary profile and local responses only.
const {app,session,BrowserWindow}=require('electron')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const crypto=require('node:crypto')
const assert=require('node:assert/strict')

const isolated=fs.mkdtempSync(path.join(os.tmpdir(),'smart-deck-qa-'))
app.setPath('appData',isolated)
const pkg=require('./package.json')
pkg.edition='monthly'
pkg.billingOrigin='https://qa.invalid'
pkg.testEdition=true
let paid=false
const original=global.fetch
global.fetch=async(url,opts)=>{
  if(url.origin!==pkg.billingOrigin)return original(url,opts)
  if(!/^Bearer [a-f0-9]{64}$/.test(opts.headers.Authorization))throw Error('Missing account')
  return Response.json({live:false,state:paid?'active':'inactive',until:Date.now()+86400000,store:'Test',serviceEmail:'test@example.invalid',priceCents:1000})
}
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
  await waitFor(()=>gate.webContents.executeJavaScript("!document.getElementById('start').hidden"),'price')
  assert.equal(requests,0)
  paid=true
  await gate.webContents.executeJavaScript("document.getElementById('status').click();true")
  const win=await waitFor(()=>windowFor('index.html'),'home')
  const run=js=>win.webContents.executeJavaScript(js)
  await waitFor(()=>run("document.getElementById('edition').textContent==='Mensal'"),'edition')
  await waitFor(()=>requests>=4,'accounts')
  await delay(1000)
  for(const view of win.contentView.children){
    if(view.webContents)console.log('QA',await view.webContents.executeJavaScript('[location.origin,document.readyState,!!document.getElementById("psb08"),!!document.getElementById("psb08")?.dataset.farmSnapshot]'))
  }
  await waitFor(()=>run("Promise.all([0,1,2,3].map(i=>deck.farmSnapshot(i))).then(a=>a.every(Boolean))"),'telemetry')
  assert.equal(await run("deck.strategy(0,'arm',{kind:'buy',item:'Test',limit:1}).then(()=>false,()=>true)"),true)
  assert.equal(await run('deck.stopAll().then(a=>a.length===4&&a.every(Boolean))'),true)
  assert.equal(await run("deck.report().then(raw=>JSON.parse(raw).accounts.length)"),4)
  await run("document.getElementById('huntAccount').value='2';document.getElementById('huntAccount').onchange()")
  await waitFor(()=>run("!document.getElementById('huntSwitch').disabled"),'hunt ready')
  await run("document.getElementById('huntSwitch').click()")
  await waitFor(()=>run("deck.farmSnapshot(2).then(x=>x.hunting&&!x.captureOn)"),'hunt without capture')
  assert.equal(await run("deck.farmSnapshot(0).then(x=>x.hunting)"),false)
  await waitFor(()=>run("document.getElementById('huntSwitch').dataset.running==='true'"),'hunt button')
  await run("document.getElementById('huntSwitch').click()")
  await waitFor(()=>run("deck.farmSnapshot(2).then(x=>!x.hunting&&!x.captureOn)"),'hunt stopped')
  const rates=()=>Promise.all(win.contentView.children.filter(v=>v.webContents).map(v=>v.webContents.executeJavaScript("document.getElementById('psb08')?.dataset.frameRate")))
  await run("deck.visual({performance:'adaptive'})")
  await waitFor(async()=> (await rates()).join(',')==='5,5,5,5','adaptive grid')
  await run("deck.visual({performance:'low2'})")
  await waitFor(async()=> (await rates()).join(',')==='2,2,2,2','minimum grid')
  await run("deck.visual({performance:'ultra'})")
  await waitFor(async()=> (await rates()).join(",")==="5,5,5,5","ultra grid")
  win.hide()
  await waitFor(async()=> (await rates()).join(",")==="2,2,2,2","ultra background")
  win.show()
  assert.equal(await run("deck.usage().then(Array.isArray)"),true)
  await run("deck.visual({performance:'night'})")
  await waitFor(async()=> (await rates()).join(',')==='10,10,10,10','night grid')
  await run("deck.layout('game',0,false)")
  await waitFor(async()=> (await rates()).join(',')==='30,5,5,5','night focus')
  await run("deck.layout('game',-1,false).then(()=>deck.visual({performance:'eco'}))")
  await waitFor(async()=> (await rates()).filter(v=>v==='20').length===4,'eco grid')
  win.hide()
  await waitFor(async()=> (await rates()).join(',')==='5,5,5,5','hidden eco')
  win.show()
  await waitFor(async()=> (await rates()).join(',')==='20,20,20,20','restored eco')
  await run("deck.layout('game',0,false)")
  await waitFor(async()=> (await rates()).join(',')==='20,5,5,5','focused rates')
  await run("deck.layout('game',-1,false).then(()=>deck.visual({performance:'original'}))")
  await waitFor(async()=> (await rates()).join(',')==='0,0,0,0','original rates')
  await run("document.querySelector('[data-page=stats]').click()")
  await waitFor(()=>run("document.querySelectorAll('#farmRows progress').length===4"),'account dashboard')
  await run("document.getElementById('rankKills').click()")
  assert.equal(await run("document.getElementById('rankKills').getAttribute('aria-pressed')"),'true')
  await run("document.getElementById('rankXP').click()")
  await run("document.querySelector('[data-page=game]').click()")
  await waitFor(()=>run("document.getElementById('content').hidden"),'return to grid')
  const left=()=>Math.min(...win.contentView.children.filter(v=>v.webContents).map(v=>v.getBounds().x))
  const initial=left()
  await run("document.getElementById('collapse').click()")
  await waitFor(()=>left()===initial-140,'sidebar collapsed')
  await run("document.getElementById('collapse').click()")
  await waitFor(()=>left()===initial,'sidebar expanded')
  await run("document.querySelector('[data-page=help]').click()")
  await waitFor(()=>run("!document.getElementById('help').hidden"),'help')
  await run("document.getElementById('hideGuide').click()")
  assert.equal(await run("document.getElementById('firstGuide').hidden"),true)
  await run("document.getElementById('showGuide').click()")
  for(const [button,target] of Object.entries({openAccounts:'title',guideCapture:'account',guideHunt:'huntAccount',guideOpt:'perfMode'})){
    await run(`document.getElementById('${button}').click()`)
    await waitFor(()=>run(`document.activeElement.id==='${target}'`),button)
    await run("document.querySelector('[data-page=help]').click()")
    await waitFor(()=>run("!document.getElementById('help').hidden"),'return to guide')
  }
  await run("deck.restoreGrid()")
  await delay(600)
  assert.equal(requests,4)
  console.log('Desktop offline smoke passed')
  app.quit()
}
setTimeout(()=>{console.error('Desktop QA timeout');app.exit(1)},60000).unref()
require('./main.js')
test().catch(e=>{console.error(e.message);app.exit(1)})
