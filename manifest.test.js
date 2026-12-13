const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {config}=require('./commercial.cjs')
const pkg=require('./package.json')
const crypto=require('node:crypto')
test('all editions exclude private data, seller and diagnostic files',()=>{
 const key='https://local.invalid'
 const pro=config(key,false)
 const qa=config(key,true)
 assert.equal(pro.forceCodeSigning,true)
 assert.equal(pro.publish,null)
 assert.equal(pro.extraMetadata.billingOrigin,key)
 assert.equal(new Set([pkg.build.appId,pro.appId,qa.appId]).size,3)
 for(const file of pro.files){
   assert.ok(fs.existsSync(file),file)
   assert.match(file,/^[\w.-]+\.(js|html|css|webp|png)$|^package\.json$/)
   assert.doesNotMatch(file,/test|smoke|seller|\.pem|diagnostic/i)
 }
})
