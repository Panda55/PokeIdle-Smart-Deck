'use strict'
const path=require('node:path')
const fs=require('node:fs')
const crypto=require('node:crypto')
const {build,Platform}=require('electron-builder')
const pkg=require('./package.json')
function config(publicKey,rehearsal){
  const key=crypto.createPublicKey(publicKey)
  if(key.asymmetricKeyType!=='ed25519')throw Error('Chave pública inválida')
  const test=rehearsal===true
  return {
    ...pkg.build,appId:test?'local.smartdeck.qa':'local.smartdeck.individual',
    productName:test?'Smart Deck QA':'Smart Deck Individual',executableName:test?'SmartDeckQA':'SmartDeckIndividual',
    artifactName:test?'SmartDeck-QA-${version}.${ext}':'SmartDeck-Individual-${version}.${ext}',
    directories:{output:test?'dist-qa':'dist-individual'},
    extraMetadata:{edition:'individual',testEdition:test,licensePublicKey:key.export({type:'spki',format:'pem'})},
    publish:null,forceCodeSigning:!test,nsis:{...pkg.build.nsis,allowToChangeInstallationDirectory:false}
  }
}
if(require.main===module){
  const test=process.argv.includes('--rehearsal')
  if(!test&&(!process.env.CSC_LINK||!process.env.CSC_KEY_PASSWORD))throw Error('Configure o certificado de assinatura no ambiente de compilação.')
  const pub=test?crypto.generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'}):
    fs.readFileSync(path.join(require('node:os').homedir(),'.smartdeck-seller','public.pem'))
  build({targets:Platform.WINDOWS.createTarget('nsis',require('electron-builder').Arch.x64),publish:'never',config:config(pub,test)}).catch(e=>{console.error(e.message);process.exitCode=1})
}
module.exports={config}
