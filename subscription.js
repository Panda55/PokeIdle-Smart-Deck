'use strict'
const crypto=require('node:crypto')
const path=require('node:path')
const fs=require('node:fs')
const {writeLocal}=require('./safety')
const MINUTE=60000
// The secret stays in the main process and is encrypted with the OS key store.
function deviceSecret(dir,safeStorage){
  if(!safeStorage.isEncryptionAvailable())throw Error('Não foi possível proteger a ativação neste computador.')
  const file=path.join(dir,'subscription.bin')
  if(!fs.existsSync(file)){
    writeLocal(file,safeStorage.encryptString(crypto.randomBytes(32).toString('hex')))
  }
  const value=safeStorage.decryptString(fs.readFileSync(file))
  if(!/^[a-f0-9]{64}$/.test(value))throw Error('Ativação local inválida. Solicite suporte.')
  return value
}
function service(origin,secret,request=fetch){
  const base=new URL(origin)
  if(base.origin!==origin||base.protocol!=='https:')throw Error('Endereço de ativação inválido')
  return async(action,amount)=>{
    if(!['status','start','manage','redeem'].includes(action))throw Error('Operação inválida')
    const response=await request(new URL('/api/'+action,base),{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
      body:action==='redeem'?JSON.stringify(amount):undefined,
      headers:{...(action==='redeem'?{'Content-Type':'application/json'}:{}),...(action==='start'?{'X-Deck-Amount':String(amount)}:{}),Authorization:'Bearer '+secret,Accept:'application/json'}
    })
    if(!response.ok)throw Error('Servidor temporariamente indisponível')
    const data=await response.json()
    if(!['active','inactive','pending','expired','past_due'].includes(data.state))throw Error('Resposta inválida')
    if(data.state==='active'&&(!Number.isSafeInteger(data.until)||data.until<=Date.now()))throw Error('Período inválido')
    return data
  }
}
function allowedLink(link){
  try{
    const u=new URL(link)
    return !u.username&&!u.password&&['https://checkout.stripe.com','https://billing.stripe.com'].includes(u.origin)
  }catch{return false}
}
function monitorSubscription(check,initial,onExpire,clock=Date.now){
  let end=initial.until,last=clock(),running=false,closed=false
  return async(force=false)=>{
    const now=clock()
    if(running||closed||(!force&&now>=last&&now-last<15*MINUTE&&now<end))return
    running=true
    try{
      const data=await check('status')
      if(data.state==='active'&&data.until>clock()){last=clock();end=data.until;return}
    }catch{
      if(clock()>=last&&clock()<Math.min(end,last+60*MINUTE))return
    }finally{running=false}
    closed=true
    await onExpire()
  }
}
module.exports={service,allowedLink,deviceSecret,monitorSubscription}

