// Seller utility. Never shipped with the installed product.
const crypto=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const {validId}=require('./licensing')
function issue(privateKey,id){
  if(!validId(id)||privateKey.asymmetricKeyType!=='ed25519')throw Error('Identificador ou chave inválida')
  const body=['SD1',id,crypto.randomBytes(16).toString('hex')].join('.')
  return body+'.'+crypto.sign(null,Buffer.from(body),privateKey).toString('base64url')
}
if(require.main===module){
  const [operation,id]=process.argv.slice(2)
  const dir=path.join(require('node:os').homedir(),'.smartdeck-seller')
  const privateFile=path.join(dir,'private.pem')
  const publicFile=path.join(dir,'public.pem')
  const passphrase=process.env.DECK_KEY_PASSWORD
  if(!passphrase||passphrase.length<16)throw Error('Defina DECK_KEY_PASSWORD com pelo menos 16 caracteres somente nesta sessão.')
  if(operation==='init'){
    fs.mkdirSync(dir,{recursive:true,mode:0o700})
    if(fs.existsSync(privateFile)||fs.existsSync(publicFile))throw Error('Já existe uma chave. Não sobrescreva o par em uso.')
    const keys=crypto.generateKeyPairSync('ed25519')
    fs.writeFileSync(privateFile,keys.privateKey.export({type:'pkcs8',format:'pem',cipher:'aes-256-cbc',passphrase}),{flag:'wx',mode:0o600})
    fs.writeFileSync(publicFile,keys.publicKey.export({type:'spki',format:'pem'}),{flag:'wx'})
    console.log('Chave pública para a compilação:',publicFile)
  }else if(operation==='issue'){
    const key=crypto.createPrivateKey({key:fs.readFileSync(privateFile),passphrase})
    const token=issue(key,id)
    if(!require('./licensing').verify(fs.readFileSync(publicFile),id,token))throw Error('Par de chaves divergente')
    console.log(token)
  }else throw Error('Use init ou issue seguido do identificador da instalação.')
}
module.exports={issue}
