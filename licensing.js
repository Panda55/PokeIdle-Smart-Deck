'use strict'
const crypto=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const {writeLocal}=require('./safety')
function validId(id){
  return typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)
}
function installation(dir){
  const file=path.join(dir,'installation.id')
  if(!fs.existsSync(file))writeLocal(file,crypto.randomBytes(16).toString('hex'))
  const id=fs.readFileSync(file,'utf8')
  if(!validId(id))throw Error('Identificador inválido. Restaure o perfil ou solicite suporte.')
  return id
}
function verify(key,id,token){
  if(!validId(id)||typeof token!=='string'||token.length>200)return false
  const parts=token.split('.')
  if(parts.length!==4||parts[0]!=='SD1'||parts[1]!==id||!validId(parts[2]))return false
  try{
    const pub=crypto.createPublicKey(key)
    const sig=Buffer.from(parts[3],'base64url')
    return pub.asymmetricKeyType==='ed25519'&&sig.length===64&&sig.toString('base64url')===parts[3]&&
      crypto.verify(null,Buffer.from(parts.slice(0,3).join('.')),pub,sig)
  }catch{return false}
}
function licenseStore(dir,key){
  const id=installation(dir)
  const file=path.join(dir,'smartdeck.lic')
  return {
    id,
    active(){try{return verify(key,id,fs.readFileSync(file,'utf8'))}catch{return false}},
    activate(token){
      if(typeof token!=='string'||!verify(key,id,token.trim()))return false
      writeLocal(file,token.trim())
      return true
    }
  }
}
module.exports={validId,verify,licenseStore}
