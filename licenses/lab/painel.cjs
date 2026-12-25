const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const rand=()=>require('node:crypto').randomBytes(32).toString('hex')
const root=path.join(process.env.LOCALAPPDATA||os.homedir(),'SmartDeck-Lab-v2')
fs.mkdirSync(root,{recursive:true,mode:0o700})
const file=path.join(root,'lab.json')
if(!fs.existsSync(file)){
 if(fs.existsSync(path.join(root,'lab.db')))throw Error('Restaure o lab.json original')
 fs.writeFileSync(file,JSON.stringify({seed:rand(),devices:[rand(),rand()]}),{flag:'wx',mode:0o600})
}
const {seed,devices}=JSON.parse(fs.readFileSync(file))
const host='127.0.0.1',token=rand()
const api=require('../api.cjs').api({ADMIN_TOKEN:token,KEY_SEED:seed,DB_PATH:path.join(root,'lab.db'),BILLING_MODE:'test',ACCOUNT_URL:'https://example.invalid',STORE_NAME:'Smart Deck',SUPPORT_EMAIL:'demo@example.invalid'})
api.listen(0,host,()=>{
 const {admin,call,paid,account}=require('./site.cjs').connect('http://'+host+':'+api.address().port,token)
 let origin
 const assets={'/expiry.js':'expiry.js','/':'index.html','/app.js':'app.js','/conta.js':'conta.js','/style.css':'style.css','/conta.css':'conta.css'}
 const server=require('node:http').createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  const reply=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
  if('http://'+req.headers.host!==origin)return reply({},403)
  const route=req.url
  if(req.method==='GET'&&Object.hasOwn(assets,route)){
   res.setHeader('Content-Type',(route==='/'?'text/html':route.endsWith('.js')?'text/javascript':'text/css')+'; charset=utf-8')
   return res.end(fs.readFileSync(path.join(__dirname,assets[route])))
  }
  if(req.method!=='POST'||req.headers.origin!==origin)return reply({},403)
  // Apenas no laboratório, a referência escolhida simula uma sessão.
  if(route==='/minha-licenca')return account(()=>req.headers['x-lab-id'])(req,res)
  if(req.headers['x-smart-deck']!=='lab')return reply({},403)
  try{
   let raw=''
   for await(const c of req){raw+=c;if(raw.length>1024)return reply({},413)}
   const {id,minutes,version,pc,key,until}=JSON.parse(raw)
   if(route==='/list'){
    let items=[],batch,slots
    do{const page=await admin('list',{offset:items.length,slots:devices});slots=page.slots;batch=page.items;items.push(...batch)}while(batch.length===100)
    const pcs=await Promise.all(devices.map(d=>call('/api/status',{},d)))
    return reply({items,slots,pcs:pcs.map(p=>p.state)})
   }
   if(route==='/redeem'&&[0,1].includes(pc)&&typeof key==='string'){
    const result=await call('/api/redeem',{key,live:false},devices[pc])
    return reply({ok:result.state==='active'})
   }
   if(route==='/issue'&&[1,60,1440,43200,129600].includes(minutes)){
    try{await admin('detail',{id});return reply({},409)}catch(e){if(e.status!==404)throw e}
    await paid(id,Date.now()+minutes*60000)
   }else if(route==='/renew'){
    const x=await admin('detail',{id})
    if(until!==undefined&&until!==x.until)return reply({},409)
    await admin('renew',{id,until:Math.max(Date.now(),x.until)+2592000000,expectedUntil:x.until})
   }else if(route==='/rotate'||route==='/revoke')await admin(route.slice(1),{id,version})
   else return reply({},400)
   reply({ok:true})
  }catch(e){reply({},e.status||503)}
 })
 server.listen(0,host,()=>{
  origin='http://'+host+':'+server.address().port
  console.log(origin+'\nSmart Deck Lab | Mantenha esta janela aberta. Ctrl+C para sair.')
  if(process.platform==='win32'&&!process.env.DECK_TEST)require('node:child_process').execFile('cmd.exe',['/c','start','',origin])
 })
})
