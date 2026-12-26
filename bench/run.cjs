const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawn,execFileSync}=require('node:child_process')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const results=[],cores=os.cpus().length
let slots={},rate=5,route
const server=http.createServer(async(req,res)=>{
 const file={'/bot.js':'../bot.js','/strategy.js':'../strategy.js'}[req.url]
 if(file){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(__dirname,file)))}
 const id=req.url.slice(1)
 if(!/^[0-3]$/.test(id)){res.writeHead(404);return res.end()}
 if(req.method==='POST'){
  let body=''
  for await(const c of req){body+=c;if(body.length>2048)return res.end()}
  try{slots[id]=JSON.parse(body)}catch{}
  return res.end(String(rate))
 }
 res.setHeader('Content-Type','text/html')
 res.end(fs.readFileSync(path.join(__dirname,'page.html')))
})
const round=n=>Math.round(n*10)/10
async function run(engine){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-ab-'))
 slots={};rate=5
 const electron=engine==='Electron'
 const child=spawn(electron?require('electron'):path.join(__dirname,'host.exe'),electron?[path.join(__dirname,'electron.cjs')]:[],{env:{...process.env,LAB_DIR:dir,LAB_URL:route},stdio:'inherit'})
 const sample=(mode='read')=>execFileSync('pwsh',['-NoProfile','-File',path.join(__dirname,'sample.ps1'),child.pid+'',mode],{encoding:'utf8'})
 try{
  for(let n=0;n<90&&Object.keys(slots).length<4;n++){
   if(child.exitCode!==null)throw Error(engine+' exit '+child.exitCode)
   await sleep(500)
  }
  if(Object.keys(slots).length!==4)throw Error('Missing profiles '+engine+' '+Object.keys(slots).length)
  for(const phase of ['grid','minimized']){
   if(phase==='minimized'){rate=2;await sleep(1500);sample('hide')}
   await sleep(5000)
   const points=[]
   for(let i=0;i<4;i++){
    if(i)await sleep(4000)
    const m=JSON.parse(sample())
    await sleep(60)
    points.push({...m,profiles:structuredClone(slots)})
   }
   const first=points[0],last=points.at(-1),sec=(last.at-first.at)/1000
   const cpu=last.rows.reduce((s,p)=>s+p.cpu-(first.rows.find(q=>q.id===p.id)?.cpu||0),0)
   const mean=k=>round(points.reduce((s,m)=>s+m.rows.reduce((a,p)=>a+p[k],0),0)/points.length)
   const delta=k=>Object.keys(slots).map(i=>last.profiles[i][k]-first.profiles[i][k])
   const row={engine,phase,cores,sec:round(sec),cpu:round(cpu*100/sec/cores),workingMB:mean('ram'),privateMB:mean('privateMB'),processes:last.rows.length,stablePids:first.rows.length===last.rows.length&&last.rows.every(p=>first.rows.some(q=>q.id===p.id)),isolated:points.every(p=>Object.values(p.profiles).every(x=>x.isolated)),fps:delta('frames').map(n=>round(n/sec)),spawn:delta('spawn'),caught:delta('caught'),kills:delta('kills'),version:slots[0].version}
   console.log('SDBENCH '+JSON.stringify(row))
   results.push(row);fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(results,null,2))
  }
 }finally{
  if(child.exitCode===null)try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'})}catch{child.kill()}
  await sleep(1500)
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:5})
 }
}
server.listen(0,'127.0.0.1',async()=>{
 route='http://127.0.0.1:'+server.address().port+'/'
 try{for(const e of ['Electron','WebView2','WebView2','Electron'])await run(e)}
 finally{server.close()}
})
