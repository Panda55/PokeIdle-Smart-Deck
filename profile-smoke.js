// Two separate Electron launches on a clean Windows runner, local fixtures only.
const {app, BrowserWindow}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const http=require('node:http')
const assert=require('node:assert/strict')
const {flushProfiles}=require('./profile')
const dir=path.join(process.env.RUNNER_TEMP,'deck-test-'+process.env.GITHUB_RUN_ID)
fs.mkdirSync(dir,{recursive:true})
app.setPath('userData',dir)
app.setPath('sessionData',dir)
const server=http.createServer((req,res)=>res.end('<html>Test</html>'))
const windows=[]
app.whenReady().then(async()=>{
  await new Promise((resolve,reject)=>server.once('error',reject).listen(31843,'127.0.0.1',resolve))
  for(let i=1;i<=4;i++){
    const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:true,partition:'persist:smartdeck-'+i}})
    windows.push(w)
    assert.ok(w.webContents.session.isPersistent())
    await w.loadURL('http://127.0.0.1:31843/')
    if(process.argv.includes('--write'))await w.webContents.executeJavaScript('localStorage.setItem("demo","'+i+'")')
    else assert.equal(await w.webContents.executeJavaScript('localStorage.getItem("demo")'),String(i))
  }
  const mode=require('./background').createBackgroundMode(require('electron').powerSaveBlocker,()=>windows.map(w=>w.webContents))
  assert.equal(mode.apply(true).held,true)
  await Promise.all(windows.map(w=>w.webContents.executeJavaScript('window.backgroundTicks=0;window.timer=setInterval(()=>window.backgroundTicks++,200);true')))
  await new Promise(r=>setTimeout(r,3000))
  for(const w of windows){
    const ticks=await w.webContents.executeJavaScript('clearInterval(window.timer);window.backgroundTicks')
    assert.ok(ticks>=6,'Timer em segundo plano limitado')
  }
  assert.equal(mode.apply(false).held,false)
  mode.apply(true)
  mode.release()
  const {checkPage,assess}=require('./monitor')
  await Promise.all(windows.map(async w=>{
    const wc=w.webContents
    wc.invalidate()
    const h={}
    await wc.executeJavaScript("document.body.innerHTML='<div id=hud-hunt>Game</div><div id=psb08></div>';document.getElementById('psb08').dataset.heartbeat=Date.now();true")
    assert.equal(assess(h,await checkPage(wc),Date.now()),'Operacional')
    await wc.executeJavaScript("document.getElementById('hud-hunt').remove()")
    const blank=await checkPage(wc)
    assert.throws(()=>assess(h,blank,Date.now()),/Tela vazia/)
    await wc.loadURL('http://127.0.0.1:31843/')
    assert.equal(await wc.executeJavaScript('localStorage.getItem("demo")'),String(windows.indexOf(w)+1))
  }))
  // Detach all four native game surfaces while their local timers are running.
  const {repairGrid}=require('./grid')
  const frame=new BrowserWindow({show:false,width:840,height:620})
  const panels=windows.map((_,i)=>new (require('electron').WebContentsView)({
    webPreferences:{backgroundThrottling:false,partition:'persist:smartdeck-'+(i+1)}
  }))
  const parent=frame.contentView
  const arrange=()=>panels.forEach((v,i)=>{
    v.setBounds({x:(i%2)*400,y:Math.floor(i/2)*250,width:400,height:250})
    v.setVisible(true)
  })
  for(const v of panels)parent.addChildView(v)
  arrange()
  await Promise.all(panels.map(async(v,i)=>{
    await v.webContents.loadURL('http://127.0.0.1:31843/')
    await v.webContents.executeJavaScript('window.n=0;window.timer=setInterval(()=>n++,100);true')
  }))
  for(const v of panels)parent.removeChildView(v)
  await new Promise(r=>setTimeout(r,800))
  assert.ok(repairGrid(parent,panels,-1,arrange))
  assert.equal(parent.children.filter(v=>panels.includes(v)).length,4)
  assert.equal(repairGrid(parent,panels,-1,arrange),false)
  for(const [i,v] of panels.entries()){
    assert.ok(v.getVisible())
    assert.ok(await v.webContents.executeJavaScript('window.n>0'))
    assert.equal(await v.webContents.executeJavaScript('localStorage.getItem("demo")'),String(i+1))
    parent.removeChildView(v)
    v.webContents.close()
  }
  frame.destroy()
  // Regression for isolated market activation.
  const {invokeRule}=require('./rule-bridge')
  const wc=windows[0].webContents
  const script=['strategy.js','bot.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8')).join('\n;')
  const instrumented=script.replace('setInterval(tick,1250)','window.farmTest={queue:rankedTick,restock:supplyTick,roll:preyTick,fire:throwProtected};setInterval(tick,1250)')
  await wc.executeJavaScript('(()=>{'+instrumented+'\n})()')
  const pvp=await wc.executeJavaScript('('+testQueue.toString()+')()')
  assert.deepEqual(pvp,[0,1,1,2,false,false])
  const stocked=await wc.executeJavaScript('('+testSupplies.toString()+')()')
  assert.deepEqual(stocked,[0,20000,9000,50,2])
  const protection=await wc.executeJavaScript('('+testFarm.toString()+')()')
  assert.deepEqual(protection,[true,0,1,2000000,1,false,1000,12.5,'Ultra','Beast','Ultra',false])
  // Exercise reward collection, full log redraw and adaptive selection without network.
  const burst=await wc.executeJavaScript('('+loadHunt.toString()+')(10)')
  assert.deepEqual(burst,[1200,144000,null,1200,144000,null])
  const huntResult=await wc.executeJavaScript(`(async()=>{
    const host=document.getElementById('psb08')
    const original=Date.now
    let now=original()
    Date.now=()=>now
    try{
      document.body.insertAdjacentHTML('beforeend','<div id="hud-hunt"></div><div id="hud-log"></div>')
      const hud=document.getElementById('hud-hunt'),log=document.getElementById('hud-log')
      const read=()=>host.strategy('read').sample
      host.strategy('plan',{learn:true,mode:'xp',table:'kanto;A;10;1;0;0\\nkanto;B;10;999;0;0'})
      async function visit(name,value){
        hud.textContent=name+' · nível 10'
        log.replaceChildren()
        read()
        const line='<div>Alvo derrotado! +50 xp treinador, +'+value+' xp pokemon</div>'
        for(let i=0;i<6;i++){
          now+=10000
          log.insertAdjacentHTML('afterbegin',line)
          await Promise.resolve()
          log.innerHTML=log.innerHTML
          await Promise.resolve()
          read()
        }
        return read()
      }
      const a=await visit('A',200),b=await visit('B',100)
      host.shadowRoot.getElementById('scan').click()
      await Promise.resolve()
      return [a.xp,b.xp,b.trainer,host.shadowRoot.getElementById('best').textContent]
    }finally{
      Date.now=original
      document.getElementById('hud-hunt')?.remove()
      document.getElementById('hud-log')?.remove()
    }
  })()`)
  assert.deepEqual(huntResult.slice(0,3),[72000,36000,18000])
  assert.match(huntResult[3],/^A Nv 10/)
  const rule={kind:'buy',item:'Boss Token',limit:7}
  await wc.executeJavaScript(`(()=>{
    const el=document.createElement('section')
    el.setAttribute('role','dialog')
    el.id='test-order'
    el.innerHTML='<div>Item: Boss Token</div><div>Quantidade: 1</div><div>Total: 7 Gemas</div><button class="cm-publicar" id="cm-confirmar">Comprar</button>'
    document.body.append(el)
    window.testOrders=0
    el.querySelector('button').onclick=()=>window.testOrders++
  })()`)
  assert.equal((await invokeRule(wc,'preview',rule)).value.ok,true)
  assert.equal((await invokeRule(wc,'preview',{...rule,limit:6})).value.ok,false)
  assert.equal((await invokeRule(wc,'ruleStatus',{})).value.running,false)
  assert.equal(await wc.executeJavaScript('window.testOrders'),0)
  await wc.executeJavaScript("document.getElementById('test-order').remove()")
  const result=await invokeRule(wc,'arm',rule)
  assert.equal(result.value.running,true)
  assert.match(result.value.text,/Boss Token/)
  assert.equal((await invokeRule(wc,'read',{})).value.remaining,7)
  const duplicate=await invokeRule(wc,'arm',rule)
  assert.equal(duplicate.ok,false)
  assert.match(duplicate.message,/Cancele/)
  assert.equal((await invokeRule(wc,'cancel',{})).value.running,false)
  // Check that fresh spawns receive a first attempt before retries.
  await wc.executeJavaScript(`(()=>{
    const r=document.getElementById('psb08').shadowRoot
    r.getElementById('cd').value='2'
    r.getElementById('cl').value='6'
    const list=document.createElement('div')
    document.body.insertAdjacentHTML('beforeend','<div id="caidos-bolas"><button class="caidos-bola on" title="Poke Ball — você tem 99"></button></div>')
    list.id='caidos-lista'
    window.shots=[]
    for(let i=1;i<=4;i++){
      const b=document.createElement('button')
      b.className='caido';b.dataset.slot=i;b.textContent='Target'
      b.onclick=()=>shots.push(i)
      list.append(b)
    }
    document.body.append(list)
  })()`)
  for(let i=0;i<40;i++){
    if(await wc.executeJavaScript('shots.length>=4'))break
    await new Promise(r=>setTimeout(r,250))
  }
  assert.equal(await wc.executeJavaScript('shots.slice(0,4).join(",")'),'1,2,3,4')
  if(process.argv.includes('--read')){
    const resultMap=await wc.executeJavaScript('('+mapRegression.toString()+')()')
    assert.equal(resultMap[0],'B · nível 12',resultMap[1])
  }
  await flushProfiles(windows.map(w=>w.webContents.session))
  server.close()
  app.quit()
}).catch(e=>{console.error(e);app.exit(1)})

async function loadHunt(value){
  const original=Date.now
  let now=original()
  Date.now=()=>now
  const hud=document.createElement('div'),log=document.createElement('div')
  hud.id='hud-hunt'
  hud.textContent='A · nível 10'
  log.id='hud-log'
  document.body.append(hud,log)
  const read=()=>document.getElementById('psb08').strategy('read').sample
  try{
    read()
    const results=[]
    for(let round=0;round<2;round++){
      for(let i=0;i<300;i++){
        now+=1000
        for(let j=0;j<4;j++){
          const row=document.createElement('div')
          row.textContent='A derrotado! +10 xp treinador, +'+value+' xp pokemon'
          log.prepend(row)
          if(log.children.length>4)log.lastChild.remove()
        }
        await Promise.resolve()
        if(i%10===0){
          log.innerHTML=log.innerHTML
          await Promise.resolve()
        }
        read()
      }
      results.push(read()?.count,read()?.xp)
      now+=30000
      results.push(read())
    }
    return results
  }finally{Date.now=original;hud.remove();log.remove()}
}

async function mapRegression(){
  document.body.insertAdjacentHTML('beforeend',`
    <div class="ativo-info"><div class="ativo-nome">Starter <span class="pl-lv">Nv 80</span></div></div>
    <div id="hud-hunt">A · nível 10</div><div id="hud-log"></div>
    <button data-modal="mapa">Mapa</button>
    <div id="mockMap" hidden>
      <div id="mapa-modo"><button data-modo="lista" aria-checked="false">Lista</button></div>
      <input id="f-mapa">
      <button class="mapa-reg-bt" data-regiao="kanto" aria-selected="true">Kanto</button>
      <button class="mapa-reg-bt" data-regiao="sinnoh" aria-selected="false">Sinnoh</button>
      <div id="rows" hidden>
        <button class="ml-linha on" data-slug="a"><b class="ml-nome">A</b><span class="ml-nv">Nv 10</span></button>
        <button class="ml-linha" data-slug="b"><b class="ml-nome">B</b><span class="ml-nv">Nv 12</span></button>
      </div>
      <div id="hunt-analyser" hidden><div class="ha-area">B</div><div class="ha-nivel">Nv 12</div><button class="ha-cacar">Caçar</button></div>
    </div>`)
  const q=s=>document.querySelector(s)
  q('[data-modal="mapa"]').onclick=()=>q('#mockMap').hidden=false
  q('[data-modo]').onclick=e=>e.target.setAttribute('aria-checked','true')
  q('[data-regiao="sinnoh"]').onclick=e=>{
    q('[data-regiao="kanto"]').setAttribute('aria-selected','false')
    e.target.setAttribute('aria-selected','true')
    q('#rows').hidden=q('[data-modo]').getAttribute('aria-checked')!=='true'
  }
  q('[data-slug="b"]').onclick=()=>q('#hunt-analyser').hidden=false
  q('.ha-cacar').onclick=()=>q('#hud-hunt').textContent='B · nível 12'
  const host=q('#psb08'),r=host.shadowRoot
  let now=Date.now()
  const original=Date.now
  try{
    Date.now=()=>now
    host.strategy('plan',{mode:'smart',table:''})
    host.strategy('read')
    for(let i=0;i<7;i++){
      now+=10000
      q('#hud-log').insertAdjacentHTML('afterbegin','<div>A derrotado! +100 xp treinador, +100 xp pokemon</div>')
      await Promise.resolve()
      host.strategy('read')
    }
    r.getElementById('auto').checked=true
    r.getElementById('start').click()
    for(let i=0;i<80&&!q('#hud-hunt').textContent.startsWith('B');i++)await new Promise(resolve=>setTimeout(resolve,100))
    return [q('#hud-hunt').textContent,r.getElementById('best').textContent]
  }finally{Date.now=original;r.getElementById('stop').click()}
}

function testFarm(){
  const section=document.createElement('section')
  section.innerHTML=`<section class="pry-cartela" data-cartela="0"><div class="pry-c-bonus on" data-bonus="dano"></div><button class="pry-re" data-cat="bonus" title="Roletar só Bônus de novo: 1.000.000 Coins">Rolar</button></section>
    <div id="confirmar" hidden><div id="confirmar-texto"><div class="dlg-ator novo"><span class="dlg-ator-nome">Bônus</span></div><p class="dlg-lead">Trocar o bônus da cartela 1?</p>
    <div class="dlg-custo"><i class="dlg-custo-moeda ouro"></i><span class="dlg-custo-num">1.000.000</span><div class="saldo"><span>3.000.000</span></div><div class="fim"><b>2.000.000</b></div></div></div><button id="confirmar-sim">Confirmar</button></div>
    <div class="fi-cartao-shiny"><div class="fi-placa shiny"><b>1 em 1.000</b></div><table class="fi-tabela"><tr><td>Ultra Ball</td><td>2</td><td>12,5%</td></tr></table></div>
    <div id="caidos-bolas"><button class="caidos-bola on" title="Ultra Ball — você tem 20">Ultra</button><button class="caidos-bola" title="Beast Ball — você tem 2">Beast</button></div>
    <button id="target" class="caido" data-slot="1"><span class="caido-quem">Alvo</span></button>`
  document.body.append(section)
  const q=s=>section.querySelector(s),api=document.getElementById('psb08').strategy
  const rule={kind:'prey',item:'spawn',limit:3000000,daily:10000000,floor:1000000}
  let paid=0
  q('.pry-re').onclick=()=>q('#confirmar').hidden=false
  q('#confirmar-sim').onclick=()=>{paid++;q('#confirmar').hidden=true}
  const result=[api('preview',rule).ok,paid]
  api('arm',rule)
  window.farmTest.roll()
  window.farmTest.roll()
  result.push(paid,api('read').remaining)
  api('cancel')
  q('.dlg-custo-num').textContent='2.000.000'
  api('arm',rule)
  window.farmTest.roll()
  result.push(paid,api('ruleStatus').running)
  q('#confirmar').hidden=true
  const odds=api('dexOdds')
  result.push(odds.den,odds.balls[0].pct)
  const exclusive=document.getElementById('psb08').shadowRoot.getElementById('exclusive')
  exclusive.checked=true
  for(const b of section.querySelectorAll('.caidos-bola'))b.onclick=()=>{
    q('.caidos-bola.on').classList.remove('on');b.classList.add('on')
  }
  const target=q('#target')
  target.onclick=()=>result.push(q('.caidos-bola.on').textContent)
  window.farmTest.fire(target,{name:'Alvo',shiny:target.dataset.shiny==='true'})
  api('beastPlan',{item:'Alvo',limit:1,reserve:1})
  target.dataset.shiny='true'
  window.farmTest.fire(target,{name:'Alvo',shiny:target.dataset.shiny==='true'})
  result.push(q('.caidos-bola.on').textContent)
  delete target.dataset.shiny
  q('.caidos-bola.on').remove()
  q('.caidos-bola').classList.add('on')
  result.push(window.farmTest.fire(target,{name:'Alvo',shiny:target.dataset.shiny==='true'}))
  api('beastOff')
  exclusive.checked=false
  section.remove()
  delete window.farmTest
  return result
}




function testSupplies(){
  const original=Date.now
  let now=original(),orders=0,gold=350
  const stock=[19900,8990]
  const zone=document.createElement('section')
  zone.innerHTML='<button data-modal="market">NPC</button><span id="tr-gold">350</span><div id="modal" hidden><div class="modal-caixa" data-modal="market"><button id="modal-fechar">X</button><div id="mk-modos"><button data-aba="compra" class="on">Comprar</button></div><div id="mk-corpo" data-aba="compra"></div></div></div>'
  document.body.append(zone)
  const q=s=>zone.querySelector(s)
  function render(i){
    const host=q('#mk-corpo'),price=i?10:2
    const money=n=>'<span class="mk-moeda"><img alt="ouro">'+n+'</span>'
    host.dataset.tela=i?'compra:potions':'compra:bolas'
    host.innerHTML='<div class="mk-lado"><button class="mk-cat">B</button><button class="mk-cat">P</button></div><div class="mk-vitrine"><div class="mk-pal" data-chave="'+(i?'i2':'b1')+'"><b class="mk-nome">'+(i?'Potion':'Ultra Ball')+'</b><div class="mk-pal-preco">'+money(price)+'</div><span class="mk-tem" data-tem="'+stock[i]+'"></span><div class="mk-qtd"><input type="number" max="9999"></div><button class="mk-pal-comprar">Comprar</button></div></div>'
    host.querySelectorAll('.mk-cat').forEach((el,j)=>el.onclick=()=>render(j))
    q('input').oninput=()=>q('.mk-pal-comprar').innerHTML=money(price*q('input').valueAsNumber)
    q('.mk-pal-comprar').onclick=()=>{
      const n=q('input').valueAsNumber
      stock[i]+=n;orders++;gold-=n*price;q('#tr-gold').textContent=gold
    }
  }
  q('button').onclick=()=>{q('#modal').hidden=false;render(0)}
  q('#modal-fechar').onclick=()=>q('#modal').hidden=true
  const api=document.getElementById('psb08').strategy
  try{
    Date.now=()=>now
    const quote=api('supplyRead'),before=orders
    api('supplyOn',{item:'i2',quoteAt:quote.at,limit:300,reserve:50})
    for(let i=0;i<3;i++){window.farmTest.restock();now+=60000}
    return [before,...stock,gold,orders]
  }finally{api('supplyOff');Date.now=original;zone.remove()}
}


function testQueue(){
  const original=Date.now,api=document.getElementById('psb08').strategy
  let now=original(),clicks=0
  const section=document.createElement('section')
  section.innerHTML=`<button data-modal="pvp">PvP</button><div id="modal" hidden>
  <div class="modal-caixa" data-modal="pvp"><button id="modal-fechar">X</button>
  <button class="pvp-aba on" data-aba="ranqueado">Ranqueado</button>
  <div id="pvp-painel-ranqueado"><div class="pvp-fila-bloco">
  <button id="pvp-fila-bt" class="pvp-btn-fila" disabled data-motivo="espera">Aguarde 10s</button>
  <input id="pvp-auto-fila" type="checkbox" disabled></div></div></div></div>`
  document.body.append(section)
  const q=s=>section.querySelector(s),button=q('#pvp-fila-bt')
  q('button').onclick=()=>q('#modal').hidden=false
  q('#modal-fechar').onclick=()=>q('#modal').hidden=true
  button.onclick=()=>clicks++
  const step=()=>{now+=2500;window.farmTest.queue()}
  try{
    Date.now=()=>now
    api('pvpOn');step();step()
    const result=[clicks]
    button.disabled=false;button.dataset.motivo='';button.textContent='Procurar partida'
    step();step();result.push(clicks)
    button.classList.add('cancelar');step();step();step();result.push(clicks)
    button.classList.remove('cancelar');step();step()
    result.push(clicks,q('#pvp-auto-fila').checked,api('pvpOff').enabled)
    return result
  }finally{api('pvpOff');Date.now=original;section.remove()}
}
