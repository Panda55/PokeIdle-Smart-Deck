'use strict'
const http=require('node:http')
const crypto=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
function createServer({file,provider,priceCents,store,serviceEmail,live,detail}){
  const db=new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS accounts(device TEXT PRIMARY KEY,nonce TEXT UNIQUE NOT NULL,checkout TEXT UNIQUE,subscription TEXT UNIQUE, previous_device TEXT); CREATE TABLE IF NOT EXISTS revoked(device TEXT PRIMARY KEY)')
  if(!db.prepare('PRAGMA table_info(accounts)').all().some(c=>c.name==='previous_device'))db.exec('ALTER TABLE accounts ADD COLUMN previous_device TEXT')
  const read=db.prepare('SELECT * FROM accounts WHERE device=?')
  const save=db.prepare('INSERT INTO accounts(device,nonce,checkout,subscription) VALUES(?,?,?,?) ON CONFLICT(device) DO UPDATE SET nonce=excluded.nonce,checkout=excluded.checkout,subscription=excluded.subscription,previous_device=NULL')
  const locks=new Set(),rates=new Map()
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    const send=(data,code=200)=>{
      res.writeHead(code,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    if(req.method==='GET'&&['/ok','/cancel','/health'].includes(req.url)){
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'})
      res.end(req.url==='/health'?'OK':'Volte ao Smart Deck e clique em Verificar assinatura. Somente o pagamento confirmado libera o acesso.')
      return
    }
    if(req.method!=='POST'||!['/api/status','/api/manage','/api/start'].includes(req.url))return send({},404)
    const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
    if(!token)return send({},401)
    const id=crypto.createHash('sha256').update(token).digest('hex')
    const now=Date.now()
    if(rates.size>5000)for(const [k,v] of rates)if(v.until<now)rates.delete(k)
    if(rates.size>10000&&!rates.has(id))return send({},429)
    let rate=rates.get(id)
    if(!rate||rate.until<now){rate={count:0,until:now+60000};rates.set(id,rate)}
    if(++rate.count>20||locks.has(id))return send({},429)
    locks.add(id)
    try{
      if(db.prepare('SELECT 1 FROM revoked WHERE device=?').get(id))return send({state:'expired',store,serviceEmail,priceCents,live,revoked:true})
      let row=read.get(id)
      const data=row?await provider.inspect(row):{state:'inactive'}
      if(db.prepare('SELECT 1 FROM revoked WHERE device=?').get(id))return send({state:'expired',store,serviceEmail,priceCents,live,revoked:true})
      const {state,until,cancels,customer,subscription}=data
      if(subscription&&subscription!==row?.subscription)save.run(id,row.nonce,row.checkout,subscription)
      const reply={state,until,cancels,store,serviceEmail,priceCents,live,manageable:!!customer,detail}
      if(req.url==='/api/manage'){
        if(!customer)return send({},409)
        return send({...reply,url:await provider.manage(customer)})
      }
      if(req.url==='/api/start'){
        if(req.headers['x-deck-amount']!==String(priceCents)||await provider.plan()!==priceCents)return send({},409)
        if(data.url&&state==='pending')return send({...reply,url:data.url})
        if(!['inactive','expired'].includes(state))return send(reply)
        const nonce=row&&!row.checkout?row.nonce:crypto.randomUUID()
        save.run(id,nonce,null,null)
        const created=await provider.start(id,nonce)
        save.run(id,nonce,created.id,null)
        return send({...reply,state:'pending',url:created.url})
      }
      send(reply)
    }catch{send({error:'billing_unavailable'},503)}
    finally{locks.delete(id)}
  })
  server.on('close',()=>db.close())
  return server
}
if(require.main===module){
  const e=process.env
  const {live,origin,detail}=require('./config.cjs').config(e)
  const provider=require('./stripe.cjs').stripe({key:e.STRIPE_SECRET_KEY,price:e.STRIPE_PRICE_ID,live,origin})
  provider.plan().then(priceCents=>createServer({file:e.DB_PATH,provider,live,priceCents,store:e.STORE_NAME,serviceEmail:e.SUPPORT_EMAIL,detail}).listen(Number(e.PORT||8080),e.BIND_HOST||'127.0.0.1')).catch(()=>{console.error('Verifique o preço mensal, modo e acesso ao provedor.');process.exitCode=1})
}
module.exports={createServer}
