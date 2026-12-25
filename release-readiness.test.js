const test=require('node:test'),assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(require.resolve('./ui.js'),'utf8')
const vm=require('node:vm')
test('a slow snapshot cannot starve Hunt or overwrite another account',async()=>{
 const pending=[],painted=[],account={value:'0'},button={}
 const ctx={changingHunt:false,page:'game',document:{hidden:false},huntRequest:0,$:id=>id==='huntAccount'?account:button,
 deck:{farmSnapshot:i=>new Promise(resolve=>pending.push({i,resolve}))},paintHunt:(on,text)=>painted.push(text)}
 vm.runInNewContext(source.slice(source.indexOf('let readingHunt='),source.indexOf("$('huntAccount').onchange")),ctx)
 const first=ctx.refreshQuickHunt()
 await ctx.refreshQuickHunt()
 assert.equal(pending.length,1)
 account.value='1'
 const next=ctx.refreshQuickHunt(true)
 pending[0].resolve({hunt:'old'})
 await first
 await ctx.refreshQuickHunt()
 assert.equal(pending.length,2)
 pending[1].resolve({hunt:'new'})
 await next
 assert.deepEqual(painted,['XP · new'])
})
test('paid webhook replay keeps key and end, renewal extends once',async t=>{
 const token='1'.repeat(64)
 const s=require('./licenses/api.cjs').api({ADMIN_TOKEN:token,KEY_SEED:'2'.repeat(64),BILLING_MODE:'test',DB_PATH:':memory:',STORE_NAME:'Test',SUPPORT_EMAIL:'demo@example.invalid',ACCOUNT_URL:'https://example.invalid'})
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close())
 const {paid,admin}=require('./licenses/lab/site.cjs').connect('http://127.0.0.1:'+s.address().port,token)
 const end=Date.now()+86400000,id='test'
 await paid(id,end)
 const read=()=>admin('detail',{id,reveal:true})
 const original=await read()
 await Promise.all([paid(id,end),paid(id,end+86400000),paid(id,end+86400000)])
 const current=await read()
 assert.equal(original.key,current.key)
 assert.equal(current.until,end+86400000)
 await admin('revoke',{id})
 await assert.rejects(paid(id,end+86400000))
 assert.equal((await read()).key,undefined)
})
