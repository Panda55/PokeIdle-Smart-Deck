'use strict'
// Somente no backend. A aplicação fornece a identidade a partir da sessão validada.
function connect(origin,token){
 const url=new URL(origin)
 if(url.origin!==origin||!(url.protocol==='https:'||url.hostname==='127.0.0.1'&&url.protocol==='http:')||!/^[a-f0-9]{64}$/.test(token))throw Error('Configuração inválida')
 async function call(path,body,credential=token){
  const r=await fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+credential},redirect:'error',signal:AbortSignal.timeout(5000),body:JSON.stringify(body)})
  if(!r.ok)throw Object.assign(Error('Falha na API'),{status:r.status})
  return r.json()
 }
 const admin=(action,data)=>call('/admin/'+action,data)
 async function paid(id,until){
  // Idempotência por assinatura e data absoluta de fim do período pago.
  const issued=await admin('issue',{id,until})
  if(issued.until<until)return admin('renew',{id,until})
  return {id,until:issued.until}
 }
 function account(resolveSubscription){
  return async(req,res)=>{
   res.setHeader('Cache-Control','private, no-store')
   res.setHeader('Content-Type','application/json')
   const fail=n=>{res.statusCode=n;res.end('{}')}
   if(req.method!=='POST'||req.headers['x-smart-deck']!=='account'||req.headers['sec-fetch-site']!=='same-origin')return fail(403)
   try{
    const id=await resolveSubscription(req)
    if(!id)return fail(403)
    const info=await admin('detail',{id,reveal:req.headers['x-show-key']==='yes'})
    const {state,bound,until,key}=info
    res.end(JSON.stringify({state,bound,until,key}))
   }catch(e){fail(e.status===404?404:503)}
  }
 }
 return {admin,call,paid,account}
}
module.exports={connect}
