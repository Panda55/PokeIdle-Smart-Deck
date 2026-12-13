const {extractFile,listPackage}=require('@electron/asar')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=process.argv[2]
const commercial=root!=='dist'
const app=path.join(root,'win-unpacked','resources','app.asar')
const metadata=JSON.parse(extractFile(app,'package.json'))
const allow=new Set(require('./package.json').build.files)
assert.equal(metadata.version,require('./package.json').version)
assert.equal(metadata.edition,commercial?'monthly':undefined)
if(commercial){
  assert.equal(metadata.testEdition,root==='dist-qa')
  assert.ok(metadata.billingOrigin.startsWith('https://'))
  assert.ok(!fs.existsSync(path.join(root,'win-unpacked','resources','app-update.yml')))
}
for(const name of listPackage(app)){
  const file=name.replaceAll('\\','/').replace(/^\//,'')
  if(file==='node_modules'||file.startsWith('node_modules/'))continue
  assert.ok(allow.has(file),'Arquivo inesperado: '+file)
  allow.delete(file)
}
assert.deepEqual([...allow],[])
console.log('Manifesto verificado',metadata.version,metadata.edition||'beta')
