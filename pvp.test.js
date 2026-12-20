const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const src=require('node:fs').readFileSync('bot.js','utf8')
function account(){
  const a={time:10000,open:false,clicks:0,queue:false,vip:false,reason:'',cancel:false}
  const bt={textContent:'Entrar na fila',get dataset(){return {motivo:a.reason}},get disabled(){return !!a.reason},
    getAttribute:()=>null,classList:{contains:()=>a.cancel},closest:s=>s==='.buscando'?false:true,click:()=>a.clicks++}
  const panel={querySelectorAll:()=>[bt],querySelector:s=>s==='#pvp-auto-fila'?{checked:a.vip}:null}
  const box={querySelector:()=>true}
  function find(s){
    if(s.startsWith('#pvp-fila-pill'))return a.queue
    if(s.startsWith('#modal .modal-caixa'))return a.open?box:null
    if(s.startsWith('button[data-modal'))return {click:()=>a.open=true}
    if(s.startsWith('button.pvp-aba'))return {classList:{contains:()=>true}}
    if(s==='#modal-fechar')return {click:()=>a.open=false}
    if(s==='#pvp-painel-ranqueado')return panel
  }
  const ctx={Date:{now:()=>a.time},norm:s=>s.toLowerCase(),visible:()=>true,find,busy:false,armed:false,paused:false}
  const api=vm.runInNewContext(src.slice(src.indexOf('let pvpEnabled'),src.indexOf('host.strategy='))+';({pvpControl,rankedTick})',ctx)
  return Object.assign(a,{ctx,bt,control:api.pvpControl,tick(ms=2000){a.time+=ms;api.rankedTick()}})
}
test('four accounts queue once per cycle, never cancel and respect cooldown',()=>{
 for(const a of Array.from({length:4},account)){
  a.tick();assert.equal(a.open,false)
  a.control('pvpOn');a.tick()
  a.reason='espera';a.tick(10000);assert.equal(a.clicks,0)
  a.reason='';a.tick();a.tick();assert.equal(a.clicks,1)
  a.queue=true;a.tick();a.tick(60000);assert.equal(a.open,false)
  a.queue=false;a.tick();a.tick();assert.equal(a.clicks,2)
  a.control('pvpOff');a.tick();assert.equal(a.clicks,2)
 }
})
test('VIP, cancel, level, missing team, pause and busy state block clicks',()=>{
 for(const spec of [{vip:true},{cancel:true},{reason:'nivel'},{reason:'time'},{reason:'other'}]){
  const a=Object.assign(account(),spec)
  a.control('pvpOn');a.tick();a.tick();assert.equal(a.clicks,0)
 }
 const a=account()
 a.ctx.paused=true;assert.throws(()=>a.control('pvpOn'))
 a.ctx.paused=false;a.control('pvpOn');a.ctx.busy=true;a.tick();assert.equal(a.open,false)
})
test('no acknowledgement stops retries',()=>{
 const a=account();a.control('pvpOn');a.tick();a.tick();a.tick(31000);a.tick()
 assert.equal(a.clicks,1);assert.equal(a.control('pvpState').enabled,false)
})
