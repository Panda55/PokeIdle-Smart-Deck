'use strict'
const {build,Platform}=require('electron-builder')
const pkg=require('./package.json')
function config(origin,rehearsal){
  if(!origin?.startsWith('https://')||new URL(origin).origin!==origin)throw Error('Defina BILLING_ORIGIN com a origem HTTPS do servidor.')
  const test=rehearsal===true
  return {
    ...pkg.build,appId:test?'local.smartdeck.qa':'local.smartdeck.individual',
    productName:test?'Smart Deck QA':'Smart Deck Mensal',executableName:test?'SmartDeckQA':'SmartDeckMensal',
    artifactName:test?'SmartDeck-QA-${version}.${ext}':'SmartDeck-Mensal-${version}.${ext}',
    directories:{output:test?'dist-qa':'dist-individual'},
    extraMetadata:{edition:'monthly',testEdition:test,billingOrigin:origin},
    publish:null,forceCodeSigning:!test,nsis:{...pkg.build.nsis,allowToChangeInstallationDirectory:false}
  }
}
if(require.main===module){
  const rehearsal=process.argv.includes('--rehearsal')
  const test=rehearsal||process.argv.includes('--sandbox')
  if(!test&&(!process.env.CSC_LINK||!process.env.CSC_KEY_PASSWORD))throw Error('Configure o certificado de assinatura no ambiente de compilação.')
  const pub=rehearsal?'https://qa.invalid':process.env.BILLING_ORIGIN
  build({targets:Platform.WINDOWS.createTarget('nsis',require('electron-builder').Arch.x64),publish:'never',config:config(pub,test)}).catch(e=>{console.error(e.message);process.exitCode=1})
}
module.exports={config}
