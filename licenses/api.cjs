'use strict'
const {DatabaseSync}=require('node:sqlite')
const {createServer}=require('node:http')
const {createHash,createHmac,timingSafeEqual}=require('node:crypto')
const hash=s=>createHash('sha256').update(s).digest()
function api(e,clock=Date.now){
 const {ADMIN_TOKEN:admin,KEY_SEED:seed,DB_PATH:file,STORE_NAME:store,SUPPORT_EMAIL:serviceEmail,ACCOUNT_URL:url}=e
 const live=e.BILLING_MODE==='live'
 if(![admin,seed].every(x=>/^[a-f0-9]{64}$/.test(x))||admin===seed||!file||!store||!serviceEmail||
 !['live','test'].includes(e.BILLING_MODE)||!url?.startsWith('https://')||new URL(url).username||new URL(url).password)throw Error('Confira a configuração de licenças')
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS licenses(id TEXT PRIMARY KEY, code TEXT UNIQUE, device TEXT UNIQUE, until INTEGER NOT NULL, revoked INTEGER DEFAULT 0, version INTEGER DEFAULT 0)')
 const deviceRef=d=>hash(d).toString('hex')
 const lookup=db.prepare('SELECT * FROM licenses WHERE id=?')
 const byDevice=db.prepare('SELECT * FROM licenses WHERE device=?')
 const keyFor=(id,v)=>'SD-'+createHmac('sha256',seed).update(JSON.stringify([live,id,v])).digest('hex').slice(0,32).toUpperCase().match(/.{4}/g).join('-')
 const server=createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
  const send=(n,x={})=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(x))}
  try{
   if(req.method==='GET'&&req.url==='/health')return send(200,{ok:true})
   const op=req.url
   const internal=['/admin/list','/admin/detail','/admin/issue','/admin/renew','/admin/revoke','/admin/rotate'].includes(op)
   if(req.method!=='POST'||(!internal&&!['/api/status','/api/redeem','/api/manage'].includes(op)))return send(404)
   const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
   if(!token||internal&&!timingSafeEqual(hash(token),hash(admin)))return send(401)
   let raw=''
   req.setEncoding('utf8')
   for await(const chunk of req){raw+=chunk;if(raw.length>2048)return send(413)}
   let body
   try{body=JSON.parse(raw||'{}')}catch{return send(400)}
   if(!body||typeof body!=='object')return send(400)
   const now=clock()
   if(internal){
    const summary=r=>({id:r.id,until:r.until,version:r.version,bound:!!r.device,
      state:r.revoked?'revoked':r.until<=now?'expired':r.device?'active':'ready'})
    if(op==='/admin/list'){
     const offset=body.offset??0
     if(!Number.isSafeInteger(offset)||offset<0)return send(400)
     const items=db.prepare('SELECT * FROM licenses ORDER BY rowid DESC LIMIT 100 OFFSET ?').all(offset).map(summary)
     const slots=!live&&Array.isArray(body.slots)?body.slots.slice(0,2).map(d=>typeof d==='string'&&/^[a-f0-9]{64}$/.test(d)?byDevice.get(deviceRef(d))?.id:null):undefined
     return send(200,{items,slots})
    }
    const {id,until}=body
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,96}$/.test(id))return send(400)
    const row=lookup.get(id)
    if(op==='/admin/detail'){
     if(!row)return send(404)
     const info=summary(row)
     if(body.reveal===true&&!row.revoked&&row.until>now){
      const key=keyFor(id,row.version)
      if(hash(key).toString('hex')!==row.code)return send(409)
      info.key=key
     }
     return send(200,info)
    }
    if(op==='/admin/revoke'){
     if(!row)return send(404)
     db.prepare('UPDATE licenses SET revoked=1,device=NULL WHERE id=?').run(id)
     return send(200,{id,revoked:true})
    }
    if(row?.revoked)return send(409)
    if(op==='/admin/rotate'){
     if(!row||row.until<=now||body.version!==row.version)return send(409)
     const key=keyFor(id,row.version+1)
     db.prepare('UPDATE licenses SET code=?,version=version+1,device=NULL WHERE id=?').run(hash(key).toString('hex'),id)
     return send(200,{id,key,version:row.version+1,until:row.until})
    }
    if(!Number.isSafeInteger(until)||until<=now||until>now+370*86400000)return send(400)
    if(op==='/admin/renew'){
     if(!row)return send(404)
     if(body.expectedUntil!==undefined&&body.expectedUntil!==row.until)return send(409)
     if(!db.prepare('UPDATE licenses SET until=max(until,?) WHERE id=? AND revoked=0 AND until=?').run(until,id,row.until).changes)return send(409)
     return send(200,{id,until:Math.max(row.until,until)})
    }
    const key=keyFor(id,row?.version||0),code=hash(key).toString('hex')
    if(row&&row.code!==code)return send(409)
    if(!row)db.prepare('INSERT INTO licenses(id,code,until) VALUES(?,?,?)').run(id,code,until)
    return send(200,{id,key,version:row?.version||0,until:row?.until||until})
   }
   const device=deviceRef(token)
   let row=byDevice.get(device)
   const base={live,store,serviceEmail,keys:true,manageable:true}
   if(op==='/api/redeem'){
    if(typeof body.key!=='string'||body.live!==live)return send(400)
    const code=hash(body.key.trim().toUpperCase()).toString('hex')
    const target=db.prepare('SELECT * FROM licenses WHERE code=? AND revoked=0 AND until>?').get(code,now)
    if(!target||target.device&&target.device!==device||row&&row.until>now&&row.id!==target.id)
      return send(200,{...base,state:'inactive',invalid:true})
    db.exec('BEGIN IMMEDIATE')
    try{
     const fresh=byDevice.get(device)
     if(fresh&&fresh.id!==target.id&&fresh.until>clock())throw Error('occupied')
     if(fresh&&fresh.id!==target.id)db.prepare('UPDATE licenses SET device=NULL WHERE device=?').run(device)
     const result=db.prepare('UPDATE licenses SET device=? WHERE id=? AND code=? AND revoked=0 AND until>? AND (device IS NULL OR device=?)').run(device,target.id,code,clock(),device)
     if(result.changes!==1)throw Error('not available')
     row=byDevice.get(device)
     db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
   }
   return send(200,{...base,state:!row?'inactive':row.until>now?'active':'expired',until:row?.until,url:op==='/api/manage'?url:undefined})
  }catch{return send(503)}
 })
 server.once('close',()=>db.close())
 return server
}
if(require.main===module)api(process.env).listen(8080,process.env.BIND_HOST||'127.0.0.1')
module.exports={api}
