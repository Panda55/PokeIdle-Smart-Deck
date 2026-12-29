// ==UserScript==
// @name PokeIdle Smart Bot v0.8
// @namespace pokeidle-smart
// @version 0.8
// @match https://pokeidle.io/*
// @grant none
// @run-at document-idle
// ==/UserScript==
(()=>{'use strict';
if(document.getElementById('psb08'))return;
// Reattach the running controller if the game rebuilt the page in place.
const deckHostKey=Symbol.for('smartdeck.controller.v1')
const existing=window[deckHostKey]
if(existing instanceof HTMLElement&&existing.ownerDocument===document&&!existing.isConnected){
  document.documentElement.append(existing)
  return
}
const host=document.createElement('div');host.id='psb08';host.style.cssText='position:fixed;right:8px;bottom:8px;z-index:2147483647;display:none!important';document.documentElement.append(host);const r=host.attachShadow({mode:'open'});
r.innerHTML=`<style>*{box-sizing:border-box}section{width:min(320px,calc(100vw - 24px));max-height:85vh;overflow:auto;background:#101521;color:#eee;border:1px solid #9270ff;border-radius:12px;padding:14px;font:12px Arial;box-shadow:0 8px 30px #0009}header,label,nav{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:10px 0}button{background:#7353c9;color:white;border:0;border-radius:6px;padding:9px;cursor:pointer}input[type=number]{width:65px;background:#20293a;color:white;border:1px solid #46516b;padding:5px}article{background:#1b2333;padding:10px;border-radius:8px;margin:8px 0}pre{white-space:pre-wrap;max-height:120px;overflow:auto;background:#090d16;color:#a1d9b4;padding:8px}small{color:#aab4ca}[hidden]{display:none!important}</style><section><header><b>SMART DECK v1.5</b><button id="min">−</button></header><main id="body"><article id="status">PAUSADO</article><nav><button id="ct">CAPTURA</button><button id="ht">HUNT</button><button id="mt">MARKET</button></nav><div id="cap"><label>Auto Capture <input id="capture" type="checkbox" checked></label><label>Fila rápida<input id="wave" type="checkbox" checked></label><label>Intervalo (s)<input id="cd" type="number" value="0.6" min="0.5" step="0.1"></label><label>Tentativas por alvo<input id="cl" type="number" value="1" min="1"></label><label>Pausar captura ao shiny<input id="sh" type="checkbox" checked></label><label>Pausar captura se Beast diminuir<input id="be" type="checkbox" checked></label><input id="exclusive" type="checkbox"><article id="targets"></article><article id="stock"></article><div id="counts"></div></div><div id="hunt" hidden><label>Auto Hunt<input id="auto" type="checkbox"></label><label>Recalcular (s)<input id="interval" type="number" value="60" min="60"></label><label>Ganho mínimo (%)<input id="gain" type="number" value="0" min="0"></label><label>Intervalo de viagem (s)<input id="retry" type="number" value="5" min="3"></label><label>Máximo de cliques<input id="max" type="number" value="24" min="1"></label><article id="current"></article><article id="best">Melhor hunt: ---</article><div id="travel"></div><button id="scan">ANALISAR AGORA</button></div><div id="market" hidden>Regras em Configurações.</div><nav><button id="start" style="background:#238653">ATIVAR</button><button id="stop" style="background:#a33e4e">PAUSAR</button></nav><pre id="log"></pre></main></section>`;
// Pace animation callbacks only. Game timers and the catch queue keep their own clocks.
function installDeckFrames(host){
  const request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame
  const queue=new Map()
  let id=-1,pending=false,period=0,due=0
  let wake=null
  function schedule(){
    if(wake!==null)return
    if(!pending&&queue.size){
      // Avoid polling the display between paced frames. Keep long waits asleep until near the deadline.
      const delay=due-performance.now()-(period>=200?5:8)
      if(period&&delay>2){
        wake=setTimeout(()=>{wake=null;schedule()},delay)
        return
      }
      pending=true
      request.call(window,flush)
    }
  }
  function flush(time){
    pending=false
    if(!queue.size)return
    if(period&&time+1<due){schedule();return}
    // Carry fractional timing across refreshes. Rebase after stalls without a burst.
    due=(!due||time-due>=period?time:due)+period
    const batch=Array.from(queue.keys())
    for(const key of batch){
      const fn=queue.get(key)
      if(!fn)continue
      queue.delete(key)
      try{fn.call(window,time)}catch(error){window.reportError(error)}
    }
    restoreCancel()
    schedule()
  }
  function paced(fn){
    if(!period||typeof fn!=='function')return request.call(window,fn)
    const key=id--
    queue.set(key,fn)
    schedule()
    return key
  }
  function restoreCancel(){
    if(!period&&!queue.size&&window.cancelAnimationFrame===remove)window.cancelAnimationFrame=cancel
  }
  function remove(key){
    if(!queue.delete(key))cancel.call(window,key)
    restoreCancel()
  }
  host.deckRateActive=()=>period===0||window.requestAnimationFrame===paced
  host.setDeckRate=fps=>{
    if(![0,2,5,10,15,20,30].includes(fps))return
    if(wake!==null){clearTimeout(wake);wake=null}
    period=fps?1000/fps:0
    due=0
    if(fps&&window.requestAnimationFrame===request){
      window.requestAnimationFrame=paced
      window.cancelAnimationFrame=remove
    }else if(!fps&&window.requestAnimationFrame===paced){
      window.requestAnimationFrame=request
      restoreCancel()
    }
    host.dataset.frameRate=String(fps)
    schedule()
  }
}
installDeckFrames(host)
const $=id=>r.getElementById(id), norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim(), sleep=ms=>new Promise(a=>setTimeout(a,ms));
let active=false,busy=false,gen=0,next=0,last=0,throws=0,shinies=0,changes=0,wasShiny=false,beast=null;const attempts=new Map();
const num=(id,min,max,def)=>{const raw=$(id).value;const n=Number(raw);return Math.max(min,Math.min(max,raw!==''&&Number.isFinite(n)?n:def))};
function log(s){$('log').textContent=new Date().toLocaleTimeString()+' '+s+'\n'+$('log').textContent.slice(0,4000)}
function visible(e){return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible'&&!e.closest('[hidden],[aria-hidden="true"]')}
const find=(s,p=document)=>[...p.querySelectorAll(s)].find(visible), current=()=>document.getElementById('hud-hunt')?.textContent.trim()||'', level=s=>Number(norm(s).match(/(?:nv\.?|nivel)\s*([\d.]+)/)?.[1].replace(/\./g,'')||0), same=(t,s)=>norm(s.split('·')[0])===norm(t.name)&&level(s)===t.level;
function check(g){if(g!==gen)throw Error('Operação cancelada')}
async function wait(fn,g,ms=12000){const end=Date.now()+ms;while(Date.now()<end){check(g);const x=fn();if(x)return x;await sleep(250)}throw Error('Tempo de espera excedido')}
function click(e,g){check(g);if(!visible(e)||e.disabled||e.getAttribute('aria-disabled')==='true')throw Error('Controle indisponível');e.click()}
function xp(s){const m=norm(s).match(/^([\d.,]+)\s*(bi|mi|mil|k|m|b)?$/);return m?Number(m[1].replace(/\./g,'').replace(',','.'))*({bi:1e9,mi:1e6,mil:1e3,k:1e3,m:1e6,b:1e9}[m[2]]||1):NaN}
const fmt=n=>n.toLocaleString('pt-BR')+' XP/h';
// Count newly inserted battle lines only. Never retain chat or log content.
let meter,observer,progress={}
const history=new Map(),huntMemory=new Map()
const sessionTotals={sessionXP:0,sessionTrainer:0,sessionKills:0}
function measure(){
  const node=document.getElementById('hud-log'),hunt=current(),owner=playerInfo().name
  if(meter&&meter.owner!==owner){history.clear();huntMemory.clear()}

  if(meter?.node===node&&meter?.hunt===hunt&&meter.owner===owner)return
  observer?.disconnect()
  const update=xpWindow(Date.now())
  meter={node,hunt,update,owner}
  if(!node||!hunt)return
  const cache=new WeakMap()
  const parse=row=>{
    const pairs=battleRewards(row.textContent||'')
    cache.set(row,pairs)
    return pairs
  }
  const seen=new WeakSet()
  for(const row of node.childNodes){seen.add(row);parse(row)}
  observer=new MutationObserver(records=>{
    if(current()!==hunt||meter.update!==update)return
    // Unchanged siblings cancel in the multiset difference. Read only affected rows.
    const dirty=new Set(),added=new Set()
    let replaced=false
    for(const record of records){
      if(record.target!==node){
        replaced=true
        let row=record.target
        while(row&&row.parentNode!==node)row=row.parentNode
        if(row)dirty.add(row)
        continue
      }
      if(record.removedNodes.length&&!record.previousSibling&&!record.nextSibling)replaced=true
      for(const row of record.removedNodes)dirty.add(row)
      for(const row of record.addedNodes){dirty.add(row);added.add(row)}
    }
    const before=[],after=[],inserted=[]
    for(const row of dirty){
      if(replaced&&cache.has(row))before.push(...cache.get(row))
      cache.delete(row)
      const isNew=added.has(row)&&!seen.has(row)
      if(added.has(row))seen.add(row)
      // Even short-lived entries count if inserted and rotated out in one burst.
      if(row.parentNode!==node&&(!isNew||replaced))continue
      const pairs=parse(row)
      if(replaced)after.push(...pairs)
      else if(isNew)inserted.push(...pairs)
    }
    const fresh=replaced?rewardDelta(before,after):inserted
    for(const [trainer,pokemon] of fresh){
      sessionTotals.sessionXP+=pokemon
      sessionTotals.sessionTrainer+=trainer
      sessionTotals.sessionKills++
    }
    if(fresh.length)update(Date.now(),fresh)
  })
  observer.observe(node,{childList:true,subtree:true,characterData:true})
}
function sample(){
  measure()
  const now=Date.now()
  progress=meter.update(now)
  if(!progress.kills)return null
  const name=meter.hunt.split('·')[0].trim(),lv=level(meter.hunt)
  const key=name.toLowerCase()+'@'+lv
  history.delete(key)
  history.set(key,{name,level:lv,kills:progress.kills,xp:progress.xp,at:now})
  if(history.size>64)history.delete(history.keys().next().value)
  return {name,level:lv,...progress}
}
let plan={mode:'xp',table:''}, armed=null, nextRule=0
try {plan=JSON.parse(localStorage.getItem('deck15.plan'))||plan}catch{}
let ruleNote='Sem regra ativa'
function endRule(note){
  if(armed?.kind==='prey')note+=' · reservado '+(armed.limit-armed.left).toLocaleString('pt-BR')+' Coins'
  armed=null
  ruleNote=note
  log(note)
}
const ledgerKey='smartdeck.prey.v1'
function preyDay(){
  const date=new Date()
  const day=date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate()
  const raw=localStorage.getItem(ledgerKey)
  const d=raw===null?null:JSON.parse(raw)
  if(raw!==null&&(!d||!Number.isSafeInteger(d.day)||d.day>day||!Number.isSafeInteger(d.total)||d.total<0||!Array.isArray(d.events)))throw Error('Histórico de Prey inválido')
  return d?.day===day?d:{day,total:0,events:[]}
}
function reservePrey(rule,cost,after){
  const d=preyDay()
  if(rule.day!==d.day||cost>rule.left||cost>rule.daily-d.total||!Number.isSafeInteger(after)||after<rule.floor)return false
  d.total+=cost
  d.events=[{at:Date.now(),cost,item:rule.item},...d.events].slice(0,10)
  const value=JSON.stringify(d)
  localStorage.setItem(ledgerKey,value)
  return localStorage.getItem(ledgerKey)===value
}
function ruleStatus(){
  if(!armed)return {running:false,text:ruleNote}
  const seconds=Math.max(0,Math.ceil((armed.until-Date.now())/1000))
  const label=armed.kind==='prey'?'Prey · saldo em Coins':armed.kind==='buy'?'Compra · máximo em gemas':'Venda · mínimo em gemas'
  return {running:true,text:label+' '+armed.left+' · '+armed.item+' · '+seconds+' s — '+ruleNote}
}
let quick=false
const hunting=()=>quick||(active&&$('auto').checked)
const trackerStart=Date.now()
let beastPlan=null
function sessionShiny(){
  for(const attr of ['data-k','data-u']){
    const read=key=>{
      const matches=[...document.querySelectorAll('['+attr+'="'+key+'"]')].filter(visible)
      if(matches.length!==1)return null
      const raw=matches[0].textContent.trim()
      return /^(?:[0-9]+|[0-9]{1,3}(?:[.,][0-9]{3})+)$/.test(raw)?Number(raw.replace(/[.,]/g,'')):null
    }
    const seen=read('shiniesVistos'),caught=read('shinies')
    if(Number.isSafeInteger(seen)&&Number.isSafeInteger(caught)&&seen>=caught)return {seen,caught}
  }
  return null
}
function tracker(){
  const elapsed=Date.now()-trackerStart
  return {session:sessionShiny(),clicks:throws,rare:beastClicks,rate:elapsed>=60000?Math.round(throws*3600000/elapsed):null,
    plan:beastPlan&&beastPlan.until>Date.now()?{...beastPlan}:null}
}
// NPC shop only. Never use community listings, diamonds or gems.
let supply=null,quote=null,supplyNote='Reposição desligada',nextSupply=0
function supplyQty(stock,target,price,balance,reserve,left){
  if(![stock,target,price,balance,reserve,left].every(n=>Number.isSafeInteger(n)&&n>=0)||!price)return 0
  return Math.max(0,Math.min(9999,target-stock,Math.floor(Math.min(left,balance-reserve)/price)))
}
function shopNumber(raw){
  const s=String(raw??'').trim()
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(s))throw Error('Valor da loja ilegível')
  const n=Number(s.replaceAll('.',''))
  if(!Number.isSafeInteger(n))throw Error('Valor inválido')
  return n
}
function shopGold(node){
  if(!node?.querySelector('img[alt="ouro"]')||node.querySelectorAll('img').length!==1)throw Error('Moeda não confirmada')
  return shopNumber(node.textContent)
}
function shopStatus(){
  return {on:!!supply,text:supplyNote+(supply?' · Restam '+supply.left.toLocaleString('pt-BR')+' Coins autorizadas · até '+new Date(supply.until).toLocaleTimeString('pt-BR'):'')}
}
function stopSupply(note){
  supply=null;quote=null;supplyNote=note
  return shopStatus()
}
function npcShop(fn){
  if(busy||armed||find('#modal:not(.hidden),#confirmar:not(.hidden),[role="dialog"]'))throw Error('Feche os diálogos e aguarde a Hunt ou regra terminar.')
  const open=find('button[data-modal="market"]')
  if(!open||open.disabled)throw Error('Abra o menu com o botão do Market.')
  open.click()
  const box=find('#modal .modal-caixa[data-modal="market"]')
  if(!box)throw Error('A loja NPC não abriu.')
  try{
    const buy=find('#mk-modos [data-aba="compra"]',box)
    if(!buy)throw Error('Aba de compras não encontrada')
    if(!buy.classList.contains('on'))buy.click()
    const category=cat=>{
      const host=find('#mk-corpo[data-aba="compra"]',box)
      if(!host)throw Error('Compra NPC indisponível')
      if(host.dataset.tela!=='compra:'+cat){
        const tabs=host.querySelectorAll('.mk-lado button.mk-cat')
        tabs[cat==='bolas'?0:1]?.click()
      }
      if(host.dataset.tela!=='compra:'+cat)throw Error('Categoria não confirmada')
      return [...host.querySelectorAll('.mk-vitrine .mk-pal[data-chave]')].filter(visible).map(card=>{
        const id=card.dataset.chave,name=card.querySelector('.mk-nome')?.textContent.trim()
        if(!name||!(cat==='bolas'?/^b\d+$/:/^i\d+$/).test(id))throw Error('Item desconhecido')
        const price=shopGold(card.querySelector('.mk-pal-preco .mk-moeda'))
        if(!price)throw Error('Preço inválido')
        return {id,name,price,stock:shopNumber(card.querySelector('.mk-tem')?.dataset.tem),card}
      })
    }
    return fn(category,()=>shopNumber(document.getElementById('tr-gold')?.textContent))
  }finally{
    if(box.isConnected&&box.dataset.modal==='market')find('#modal-fechar')?.click()
  }
}
function supplyAction(action,data){
  if(action==='supplyStatus')return shopStatus()
  if(action==='supplyOff')return stopSupply('Reposição cancelada')
  if(supply)throw Error('Desative a reposição antes de alterar.')
  if(action==='supplyRead'){
    quote=null
    return npcShop((list,gold)=>{
      const clean=({id,name,price,stock})=>({id,name,price,stock})
      const balls=list('bolas').filter(x=>norm(x.name)==='ultra ball')
      if(balls.length!==1)throw Error('Ultra Ball não identificada')
      const potions=list('potions').map(clean)
      if(!potions.length)throw Error('Nenhuma poção disponível')
      quote={at:Date.now(),ball:clean(balls[0]),potions,gold:gold()}
      return quote
    })
  }
  if(paused||busy||armed||typeof previewOnly!=='undefined'&&previewOnly)throw Error('Conta pausada, ocupada ou em modo de leitura.')
  const potion=quote?.potions.find(p=>p.id===data.item)
  if(!potion||Date.now()-quote.at>120000||quote.at!==data.quoteAt)throw Error('Atualize os preços da loja.')
  if(!Number.isSafeInteger(data.limit)||data.limit<=0||!Number.isSafeInteger(data.reserve)||data.reserve<0)throw Error('Confira orçamento e reserva')
  supply={items:[quote.ball,potion],left:data.limit,reserve:data.reserve,until:Date.now()+43200000,index:0}
  quote=null;nextSupply=0;supplyNote='Reposição ativada'
  return shopStatus()
}
function supplyTick(){
  const p=supply,now=Date.now()
  if(!p)return
  if(now>=p.until){stopSupply('Reposição expirada');return}
  if(now<nextSupply||paused||armed||busy||find('#modal:not(.hidden),#confirmar:not(.hidden),[role="dialog"]'))return
  nextSupply=now+60000
  try{
    npcShop((list,gold)=>{
      for(let step=0;step<2;step++){
        const i=(p.index+step)%2,expected=p.items[i],target=i?9000:20000
        const matches=list(i?'potions':'bolas').filter(x=>x.id===expected.id)
        const x=matches[0]
        if(matches.length!==1||x.name!==expected.name||x.price!==expected.price)throw Error('Preço ou item mudou. Refaça a leitura.')
        if(p.pending?.id===x.id){
          if(x.stock<=p.pending.before)throw Error('Estoque não aumentou. Confira a última compra.')
          p.pending=null
        }
        const qty=supplyQty(x.stock,target,x.price,gold(),p.reserve,p.left)
        if(!qty)continue
        const input=find('.mk-qtd input[type="number"]',x.card),button=find('button.mk-pal-comprar',x.card)
        if(!input||!button||qty>shopNumber(input.max))throw Error('Quantidade indisponível')
        input.value=String(qty)
        input.dispatchEvent(new Event('input',{bubbles:true}))
        const cost=x.price*qty
        if(supply!==p||paused||busy||armed||!button.isConnected||button.disabled||input.valueAsNumber!==qty||
           shopGold(button.querySelector('.mk-moeda'))!==cost||shopNumber(x.card.querySelector('.mk-tem').dataset.tem)!==x.stock||
           gold()-cost<p.reserve||find('#confirmar:not(.hidden)'))throw Error('Compra não validada')
        p.left-=cost
        p.pending={id:x.id,before:x.stock}
        p.index=i
        supplyNote='Pedido enviado · '+qty+' × '+x.name+' · '+cost.toLocaleString('pt-BR')+' Coins'
        log(supplyNote)
        button.click()
        nextSupply=now+15000
        return
      }
      if(p.left<Math.min(...p.items.map(x=>x.price)))stopSupply('Orçamento esgotado')
      else supplyNote='Estoque atendido ou saldo livre insuficiente'
    })
  }catch(e){stopSupply('Reposição interrompida · '+e.message);log(supplyNote)}
}
let pvpEnabled=false,pvpNext=0,pvpPending=0,pvpOwned=null,pvpNote='Desligado',pvpClicks=0
const pvpBox=()=>find('#modal .modal-caixa[data-modal="pvp"]')
function releasePvp(){
  const own=pvpOwned
  pvpOwned=null
  if(own&&own===pvpBox()&&own.querySelector('.pvp-aba.on[data-aba="ranqueado"]'))find('#modal-fechar')?.click()
}
function pvpControl(action){
  if(action==='pvpOff'){
    pvpEnabled=false
    pvpNote='Desligado'
    releasePvp()
  }
  if(action==='pvpOn'&&!pvpEnabled){
    if(paused)throw Error('Retome a conta antes de ativar o PvP.')
    pvpEnabled=true
    pvpNext=0
    pvpNote='Verificando fila'
  }
  return {enabled:pvpEnabled,text:pvpNote,clicks:pvpClicks}
}
function rankedTick(){
  if(!pvpEnabled||paused||busy||armed)return
  const now=Date.now()
  if(now<pvpNext)return
  pvpNext=now+1200
  if(find('#pvp-fila-pill:not(.hidden),#gwr:not(.hidden),#pvp-mini:not(.hidden),#pvp-tick:not(.hidden)')){
    pvpPending=0
    pvpNote='Em fila ou partida'
    releasePvp()
    return
  }
  if(find('#confirmar:not(.hidden),input[type="password"]'))return
  let box=pvpBox()
  if(pvpOwned&&pvpOwned!==box){
    pvpOwned=null
    pvpNext=now+15000
    pvpNote='Painel fechado · aguardando'
    return
  }
  if(!box){
    if(find('#modal:not(.hidden),[role="dialog"]')){pvpNote='Aguardando outro painel';return}
    const open=find('button[data-modal="pvp"]')
    if(!open||open.disabled){pvpNote='Aguardando menu PvP';pvpNext=now+10000;return}
    pvpNext=now+10000
    open.click()
    box=pvpBox()
    if(!box){pvpNote='Aguardando painel PvP';return}
    pvpOwned=box
    const rank=find('button.pvp-aba[data-aba="ranqueado"]',box)
    if(rank&&!rank.classList.contains('on')&&!rank.disabled)rank.click()
    pvpNext=now+1500
    pvpNote='Consultando ranqueado'
    return
  }
  if(!find('button.pvp-aba.on[data-aba="ranqueado"]',box)){
    pvpOwned=null
    pvpNote='Aguardando aba Ranqueado'
    return
  }
  const panel=find('#pvp-painel-ranqueado',box)
  const buttons=panel?[...panel.querySelectorAll('button#pvp-fila-bt.pvp-btn-fila')].filter(visible):[]
  const bt=buttons[0]
  if(buttons.length!==1){pvpNote='Aguardando dados da fila';return}
  if(panel.querySelector('#pvp-auto-fila')?.checked){pvpControl('pvpOff');pvpNote='Fila do jogo já ativa';return}
  if(bt.classList.contains('cancelar')||bt.closest('.buscando')||panel.querySelector('.pvp-fila-estado')||/cancel|sair|leave/.test(norm(bt.textContent))){
    pvpPending=0
    pvpNote='Na fila'
    releasePvp()
    return
  }
  const reason=bt.dataset.motivo
  if(reason==='nivel'||reason==='time'){
    pvpControl('pvpOff')
    pvpNote=reason==='nivel'?'Nível insuficiente':'Configure a equipe PvP'
    return
  }
  if(reason==='espera'){pvpPending=0;pvpNote='Aguardando intervalo do jogo';return}
  if(pvpPending){
    if(now-pvpPending>30000){pvpControl('pvpOff');pvpNote='Entrada sem confirmação. Confira o jogo.'}
    return
  }
  if(reason!==''||bt.disabled||bt.getAttribute('aria-disabled')==='true'||!bt.textContent.trim()||!bt.closest('.pvp-fila-bloco')){
    pvpNote='Aguardando liberação do botão'
    return
  }
  pvpPending=now
  pvpNote='Entrada solicitada'
  pvpClicks++
  bt.click()
}
host.strategy=(action,data)=>{
  if(['pvpOn','pvpOff','pvpState'].includes(action))return pvpControl(action)
  if(['supplyRead','supplyOn','supplyOff','supplyStatus'].includes(action))return supplyAction(action,data)
  if(action==='tracker')return tracker()
  if(action==='beastOff'){beastPlan=null;return tracker()}
  if(action==='beastPlan'){
    if(!catching())throw Error('Ative o Auto Catch nesta conta antes de criar a regra.')
    if(!data.item?.trim()||data.item.length>60||!Number.isSafeInteger(data.limit)||data.limit<1||data.limit>100||
      !Number.isSafeInteger(data.reserve)||data.reserve<1||data.reserve>999999)throw Error('Confira espécie, limite e reserva.')
    if(beastPlan?.until>Date.now()&&beastPlan.left)throw Error('Cancele a regra anterior primeiro.')
    beastPlan={species:norm(data.item),left:data.limit,reserve:data.reserve,until:Date.now()+3600000}
    return tracker()
  }
  if(action==='huntStop'){
    if(hunting()){gen++;quick=false;active=false;trial=null;next=0}
    $('best').textContent='Hunt parada'
    return false
  }
  if(action==='huntStart'){
    if(armed||busy)throw Error('Aguarde a operação atual terminar')
    if(hunting())return true
    quick=true
    trial=null
    gen++
    next=0
    $('best').textContent='Identificando Pokémon e mapa…'
    tick()
    return true
  }
  if(action==='dexOdds')return dexOdds()
  if(action==='preview'){
    if(data.kind==='prey'){const {ok,text}=inspectPrey(data);return {ok,text}}
    if(armed)throw Error('Cancele a regra ativa antes de testar.')
    const {ok,text}=inspectMarket(data)
    return {ok,text}
  }
  if(action==='ruleStatus'){
    let daily=null
    try{daily=preyDay()}catch{}
    return {...ruleStatus(),daily}
  }
  if(action==='ranking')return [...history.values()].filter(x=>Date.now()>=x.at&&Date.now()-x.at<=1800000).sort((a,b)=>b.xp-a.xp).slice(0,64)
  if(action==='read')return {...plan,sample:sample(),remaining:armed?.left??null}
  if(action==='catchOn'||action==='catchOff'){
    if(action==='catchOff')beastPlan=null
    if(armed||busy)throw Error('Aguarde a ação em andamento')
    const on=action==='catchOn'
    if(on)pause(false)
    $('capture').checked=on
    $('capture').dispatchEvent(new Event('change'))
    log(on?'Auto Catch retomado':'Auto Catch pausado')
    tick()
    return
  }
  if(action==='cancel'){if(armed)endRule('Regra cancelada');return ruleStatus()}
  if(action==='plan'){
    if(quick)throw Error('Pare a Hunt rápida antes de mudar as rotas')
    if(busy)throw Error('Aguarde a análise terminar')
    routes(data.table)
    localStorage.setItem('deck15.plan',JSON.stringify(data))
    trial=null
    plan=data
    gen++
    next=0
    return
  }
  if(action==='arm'){
    if(quick)throw Error('Pare a Hunt rápida antes de ativar uma regra')
    if(typeof previewOnly!=='undefined'&&previewOnly)throw Error('Apenas simulação nesta edição')
    if(armed)throw Error('Cancele a regra anterior antes de ativar outra')
    if(busy)throw Error('Aguarde o fim da análise ou viagem.')
    if(paused)throw Error('A conta está em pausa geral. Retome a conta antes de ativar uma regra.')
    if(data.kind==='prey'){const check=inspectPrey(data);if(!check.ok)throw Error(check.text)}
    nextRule=0
    ruleNote=data.kind==='prey'?'Abra a primeira cartela.':'Abra a confirmação de uma unidade no Mercado.'
    armed={...data,day:data.kind==="prey"?preyDay().day:null,left:data.limit,until:Date.now()+300000}
    log('Regra temporária ativada por até 5 min');return ruleStatus()
  }
}
function inspectMarket(rule){
  const blocked=text=>({ok:false,text})
  const buttons=[...document.querySelectorAll('button#cm-confirmar.cm-publicar')].filter(visible)
  if(!buttons.length)return blocked('Não encontrei o botão final. Abra uma ordem de uma unidade no RMT e deixe a confirmação aberta.')
  if(buttons.length>1)return blocked('Mais de uma confirmação visível. Deixe apenas uma aberta.')
  const b=buttons[0]
  const dialog=b.closest('[role="dialog"],dialog,.cm-modal,.cm-confirmar')
  if(!dialog)return blocked('Botão encontrado, mas o formato da janela não foi reconhecido.')
  if(b.closest('.cm-retido')||dialog.querySelector('.cm-retido'))return blocked('O Mercado sinalizou uma retenção.')
  if(b.disabled||b.getAttribute('aria-disabled')==='true')return blocked('O botão de confirmação está desabilitado no jogo.')
  if(dialog.querySelector('input:enabled,select:enabled,textarea:enabled'))return blocked('Ainda há campos editáveis. A regra exige uma revisão final sem campos abertos.')
  const result=inspectOrder(rule,b.innerText.trim(),dialog.innerText)
  return result.ok?{...result,button:b}:result
}
function inspectPrey(rule){
  const block=text=>({ok:false,text})
  const cards=[...document.querySelectorAll('.pry-cartela[data-cartela="0"]')].filter(visible)
  if(cards.length!==1||cards[0].classList.contains('bloqueada'))return block('Abra a primeira cartela desbloqueada.')
  const card=cards[0]
  if(find('#confirmar:not(.hidden)'))return block('Feche a confirmação aberta antes de iniciar.')
  if(card.querySelector('.girando'))return block('Aguarde o fim da rolagem.')
  const selected=card.querySelectorAll('.pry-c-bonus.on')
  if(selected.length!==1)return block('Faça a rolagem gratuita primeiro.')
  const current=selected[0].dataset.bonus
  if(!['spawn','captura','dano','defesa'].includes(current))return block('Bônus desconhecido.')
  if(current===rule.item)return block('Bônus alvo atingido.')
  const buttons=[...card.querySelectorAll('button.pry-re[data-cat="bonus"]')].filter(visible)
  if(buttons.length!==1||buttons[0].disabled)return block('Rolagem de bônus indisponível. Confira o saldo.')
  const button=buttons[0],cost=preyCost(button.title,Number.MAX_SAFE_INTEGER)
  if(!Number.isSafeInteger(rule.daily)||rule.daily<1||!Number.isSafeInteger(rule.floor)||rule.floor<0)return block('Informe teto diário e saldo mínimo.')
  let d
  try{d=preyDay()}catch{return block('Não foi possível verificar o orçamento diário.')}
  if(rule.day&&rule.day!==d.day)return block('Dia alterado. Ative uma nova regra.')
  const plan=preyBudget(cost,Math.min(rule.left??rule.limit,Math.max(0,rule.daily-d.total)))
  if(!plan)return block('Preço não reconhecido.')
  if(!plan.rolls)return block('Orçamento insuficiente para '+cost.toLocaleString('pt-BR')+' Coins.')
  return {ok:true,button,cost,text:'Teto diário '+rule.daily.toLocaleString('pt-BR')+' · reservado hoje '+d.total.toLocaleString('pt-BR')+' · saldo mínimo '+rule.floor.toLocaleString('pt-BR')+' · '+current+' → '+rule.item+' · próxima '+cost.toLocaleString('pt-BR')+' Coins · até '+plan.rolls+' rolagens, total '+plan.total.toLocaleString('pt-BR')+' Coins.'}
}
function preyTick(){
  const rule=armed
  if(document.querySelector('.pry-cartela[data-cartela="0"] .girando')){ruleNote='Aguardando resultado';return}
  const check=inspectPrey(rule)
  if(!check.ok){endRule(check.text);return}
  const {button,cost}=check
  if(rule.previous&&cost!==rule.previous*2){
    if(cost===rule.previous&&Date.now()-rule.sent<15000)return
    endRule('Preço não avançou como previsto. Confira o resultado.');return
  }
  const token=gen
  click(button,token)
  const box=find('#confirmar:not(.hidden) #confirmar-texto')
  const yes=find('#confirmar:not(.hidden) #confirmar-sim')
  const read=selector=>box?.querySelector(selector)?.textContent.trim()||''
  if(!box||!yes||yes.disabled||yes.classList.contains('perigo')||
    box.querySelectorAll('.dlg-custo').length!==1||!box.querySelector('.dlg-custo-moeda.ouro')||
    !preyReceipt({lead:read('.dlg-lead'),category:read('.dlg-ator.novo .dlg-ator-nome'),
      price:read('.dlg-custo-num'),balance:read('.saldo > span'),after:read('.fim > b')},cost)||
    rule!==armed||cost>rule.left||Date.now()>=rule.until){
    endRule('Confirmação incompatível. Nenhum gasto autorizado pelo Deck. Feche o diálogo.');return
  }
  let reserved=false
  try{reserved=reservePrey(rule,cost,Number(read('.fim > b').replaceAll('.','')))}catch{}
  if(!reserved){endRule('Saldo mínimo, teto diário ou registro indisponível. Feche a confirmação.');return}
  rule.left-=cost
  rule.previous=cost
  rule.sent=Date.now()
  ruleNote='Reservado '+(rule.limit-rule.left).toLocaleString('pt-BR')+' Coins · aguardando resultado'
  log(ruleNote)
  click(yes,token)
}
function dexOdds(){
  const base=find('.fi-cartao-shiny .fi-placa.shiny b')
  const match=base?.textContent.trim().match(/^1\s+em\s+([\d.]+)$/i)
  const den=Number(match?.[1].replaceAll('.',''))
  if(!Number.isSafeInteger(den)||den<1)throw Error('Abra a ficha shiny da espécie na Pokédex.')
  const balls=[...document.querySelectorAll('.fi-cartao-shiny .fi-tabela tbody tr')].filter(visible).map(row=>{
    const pct=row.cells[2]?.textContent.trim().match(/^([\d,]+)\s*%$/)
    return {name:row.cells[0]?.textContent.trim().slice(0,40),pct:Number(pct?.[1].replace(',','.'))}
  }).filter(b=>b.name&&b.pct>=0&&b.pct<=100)
  return {den,balls}
}
function ruleTick(){
  if(!armed)return
  if(Date.now()>armed.until){endRule('Regra expirada');return}
  if(Date.now()<nextRule)return
  nextRule=Date.now()+3000
  if(armed.kind==='prey')return preyTick()
  const check=inspectMarket(armed)
  if(!check.ok){ruleNote=check.text;return}
  const b=check.button
  armed=null
  click(b,gen)
  endRule('Confirmação enviada uma vez. Confira o histórico do Mercado.')
}
function playerInfo(){
  const el=document.querySelector('.ativo-info .ativo-nome')
  const lv=el?.querySelector('.pl-lv')
  const name=el?.textContent.replace(lv?.textContent||'','').trim()
  return {name,level:level(lv?.textContent)}
}
function huntPanel(player){
  const panel=find('.pih-painel')
  const identity=panel?.querySelector('.pih-titulo small')?.textContent||''
  if(norm(identity.split('·')[0])!==norm(player.name)||level(identity)!==player.level)return []
  const rows=[]
  for(const tr of panel.querySelectorAll('.pih-tab tbody tr')){
    const cells=tr.cells,name=tr.querySelector('.pih-hunt b')?.textContent.trim()
    const label=tr.querySelector('.pih-hunt small')?.textContent||''
    if(!name||!level(label)||cells.length<6)continue
    const kills=cells[3].cloneNode(true)
    kills.querySelectorAll('.pih-medido,small').forEach(el=>el.remove())
    const measured=tr.querySelector('.pih-medido')?.title?.match(/([\d.]+) abates\/h/i)
    const seconds=Number(norm(cells[4].textContent).replace(/\s*s$/,'').replace(',','.'))
    rows.push({region:norm(label.split('·')[0]),name,level:level(label),xp:Math.round(xp(cells[2].textContent)),
      observed:measured?xp(measured[1]):0,kills:xp(kills.textContent),seconds,safe:!!cells[5].querySelector('.pih-ok')})
  }
  return rows
}
function moveTypes(){
  return [...new Set([...document.querySelectorAll('#golpes-lista [data-golpe] img')]
    .map(el=>el.getAttribute('src')?.match(/\/tipos\/([a-z]+)\.svg/i)?.[1].toUpperCase())
    .filter(t=>Object.hasOwn(typeEdges,t)))]
}
async function listMode(g){
  const toggle=find('#mapa-modo [data-modo="lista"]')
  if(toggle&&toggle.getAttribute('aria-checked')!=='true'){
    click(toggle,g)
    await wait(()=>find('#mapa-modo [data-modo="lista"][aria-checked="true"]'),g,3000)
  }
}
async function locateRegion(g,live,note){
  const selected=()=>find('.mapa-reg-bt[aria-selected="true"]')?.dataset.regiao
  const tabs=()=>[...document.querySelectorAll('.mapa-reg-bt[data-regiao]')]
    .filter(e=>visible(e)&&!e.disabled&&!e.classList.contains('mapa-area-travada')&&e.getAttribute('aria-disabled')!=='true')
  const regions=new Set([selected(),...tabs().map(e=>e.dataset.regiao)])
  for(const region of regions){
    if(!region||region==='outland')continue
    check(g)
    if(!same(live,current()))throw Error('A hunt mudou durante a leitura')
    note('Localizando '+live.name+' · '+region)
    if(selected()!==region){
      const tab=tabs().find(e=>e.dataset.regiao===region)
      if(!tab)continue
      click(tab,g)
      await wait(()=>selected()===region,g,3000)
    }
    await listMode(g)
    const input=await wait(()=>find('#f-mapa'),g)
    if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}
    await sleep(500)
    check(g)
    if(selected()===region&&area(live))return region
  }
  throw Error('Hunt fora da lista. Limpe os filtros do mapa e reinicie a busca.')
}
function confirmCompact(t,g){
  const dialog=find('#hunt-analyser')
  const confirm=dialog&&find('button.ha-cacar',dialog)
  if(!confirm)return
  if(norm(dialog.querySelector('.ha-area')?.textContent)!==norm(t.name)||
     level(dialog.querySelector('.ha-nivel')?.textContent)!==t.level||
     confirm.classList.contains('travada')||!hunting()||
     (t.owner&&playerInfo().name!==t.owner))throw Error('Confira a área na ficha antes de viajar')
  click(confirm,g)
}
function rememberHunt(row,player,live){
  const key=JSON.stringify([row.region,row.slug,row.level,player.level])
  huntMemory.delete(key)
  huntMemory.set(key,{xp:live.xp,kills:live.kills,at:Date.now()})
  if(huntMemory.size>64)huntMemory.delete(huntMemory.keys().next().value)
}
let trial=null
async function smartHunt(g,go){
  const player=playerInfo(),live=sample()
  const note=text=>{$('best').textContent=(player.name||'Auto Hunt')+' · '+text}
  if(!player.name||!player.level||!level(current())){note('Aguardando Pokémon e hunt');return}
  if(trial){
    if(trial.owner!==player.name){note('Pokémon alterado. Reinicie a busca para recalcular.');return}
    if(live?.xp>0&&live.kills>0&&same(trial.here,current()))rememberHunt(trial.here,player,live)
    note(same(trial.here,current())?trial.summary:'Mapa alterado manualmente. Reinicie a busca para recalcular.')
    return
  }
  if(!go){note('Inicie a busca para comparar o XP/h antes de viajar.');return}
  {
    if(!live||!live.xp){
      note(!meter.node?'Aguardando histórico de combate':progress.seconds>=60&&progress.count<3?
        'Poucos abates registrados. Confira o log de combate.':'Medindo · '+progress.seconds+' s (mín. 60) · '+progress.count+' abates (mín. 3)')
      return
    }
    const panel=huntPanel(player),moves=moveTypes()
    const opened=!find('#f-mapa')
    if(opened)click(await wait(()=>find('button[data-modal="mapa"]'),g),g)
    await wait(()=>find('#f-mapa'),g)
    const region=await locateRegion(g,live,note)
    const rows=[...document.querySelectorAll('button.ml-linha[data-slug]')]
      .filter(e=>visible(e)&&!e.disabled&&!e.classList.contains('travada')&&e.getAttribute('aria-disabled')!=='true')
      .map(e=>({region,types:[...e.querySelectorAll(".ml-tipos .tipo")].map(el=>el.textContent.trim().toUpperCase()).filter(Boolean),slug:e.dataset.slug,name:e.querySelector('.ml-nome')?.textContent.trim(),level:level(e.querySelector('.ml-nv')?.textContent)}))
      .filter(r=>r.name&&r.level&&r.slug)
    const matches=rows.filter(r=>same(r,current()))
    if(playerInfo().name!==player.name||matches.length!==1||!same(live,current()))throw Error('Mapa atual não identificado com segurança')
    const here=matches[0]
    check(g)
    const baseline=sample()
    if(!baseline?.xp||!same(baseline,current())||playerInfo().level!==player.level){
      note('Dados mudaram. Aguardando nova medição.')
      return
    }
    rememberHunt(here,player,baseline)
    const choices=huntTrials(rows,here,player.level,baseline,moves,panel,huntMemory)
    const min=Math.max(10,num('gain',0,100,0))
    const candidate=choices.find(r=>Number.isFinite(r.estimate)&&r.estimate*100>=baseline.xp*(100+min)&&r.kph>0&&r.seconds>0)
    const base=here.name+' · '+fmt(baseline.xp)+' · '+baseline.kills+' abates/h'
    if(!candidate){
      const summary=base+' · Mantida. Sem ganho previsto de '+min+'% ou mais.'
      trial={here,summary,owner:player.name}
      note(summary)
      log(summary)
      if(opened)find('#modal .modal-caixa[data-modal="mapa"] #modal-fechar')?.click()
      return
    }
    const gain=(candidate.estimate/baseline.xp-1)*100
    const summary=base+' → '+candidate.name+' ≈ '+fmt(candidate.estimate)+' (+'+gain.toFixed(1)+'% · '+candidate.source+') · '+candidate.kph+' abates/h · '+candidate.seconds.toFixed(1)+' s/abate'
    note(summary)
    check(g)
    if(!hunting()||!same(here,current())||playerInfo().name!==player.name)return
    await travel({...candidate,owner:player.name},g)
    check(g)
    trial={here:candidate,summary,owner:player.name}
    log(summary)
  }
}
async function analyze(g){
  check(g)
  let rows=routes(plan.table)
  if(!rows.length)throw Error('Cadastre as hunts liberadas em Configurações')
  if(plan.learn&&plan.mode==='xp'){
    const live=sample()
    rows=observedRoutes(rows,history,Date.now())
    if(!live||!rows.some(t=>same(t,current()))||rows.length<2||!rows.some(t=>t.xp>0)){
      $('best').textContent='XP automático · '+rows.length+' rotas medidas. Meça a atual e outra salva.'
      return null
    }
  }
  const result=rank(rows,plan.mode,t=>same(t,current()))
  const {best,gain}=result
  $('best').textContent=best.name+' Nv '+best.level+' · '+fmt(best.xp)+' · '+best.shiny+' shiny/h · '+best.rmt+' gemas/h'
  log($('best').textContent)
  if(gain===null)log('Cadastre também a hunt atual para habilitar viagens')
  return result
}
function area(t){const a=[...document.querySelectorAll('button.ml-linha[data-slug]')].filter(e=>visible(e)&&norm(e.querySelector('.ml-nome')?.textContent)===norm(t.name)&&level(e.querySelector('.ml-nv')?.textContent)===t.level);return a.length===1?a[0]:null}
async function openArea(t,g){if(!find('#f-mapa'))click(await wait(()=>find('button[data-modal="mapa"]'),g),g);const reg=await wait(()=>[...document.querySelectorAll('.mapa-reg-bt[data-regiao]')].find(e=>visible(e)&&norm(e.dataset.regiao)===t.region),g);if(reg.getAttribute('aria-selected')!=='true')click(reg,g);await sleep(700);check(g);await listMode(g);const s=await wait(()=>find('#f-mapa'),g);s.value=t.name;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));return await wait(()=>area(t),g)}
async function travel(t,g){const end=Date.now()+120000;const limit=Math.floor(num('max',1,24,24));let clicks=0;await openArea(t,g);while(Date.now()<end&&clicks<limit){check(g);if(!hunting())throw Error('Viagem cancelada');if(same(t,current()))break;let a=area(t);if(!a)a=await openArea(t,g);check(g);if(same(t,current()))break;if(t.owner&&(playerInfo().name!==t.owner||a.dataset.slug!==t.slug||a.classList.contains('travada')||a.getAttribute('aria-disabled')==='true'))throw Error('Pokémon ou mapa mudou. Viagem cancelada.');if(!a.disabled&&a.getAttribute('aria-disabled')!=='true'){click(a,g);if(!same(t,current()))confirmCompact(t,g);clicks++;log('Viagem: clique '+clicks+'/'+limit)}else log('Aguardando cooldown do botão');const until=Math.min(end,Date.now()+num('retry',3,60,5)*1000);while(Date.now()<until){check(g);if(same(t,current()))break;$('travel').textContent='Viagem: '+clicks+'/'+limit+' | próximo clique em '+Math.ceil((until-Date.now())/1000)+'s';await sleep(250)}if(same(t,current()))break}if(!same(t,current()))throw Error('Viagem não confirmada; limite atingido');changes++;$('travel').textContent='Viagens confirmadas: '+changes;log('Hunt confirmada: '+t.name)}
async function run(go){if(busy||armed)return;busy=true;const g=gen;try{if(quick||plan.mode==="smart"){await smartHunt(g,go);return}const result=await analyze(g);check(g);if(!result)return;const {best,gain}=result;if(go&&active&&$('auto').checked&&!same(best,current())&&gain!==null&&gain>0&&gain>=num('gain',0,100,0))await travel(best,g);else log(same(best,current())?'Já está na melhor hunt.':'Análise concluída; sem viagem.')}catch(e){log(e.message);if(g===gen){if(quick||plan.mode==='smart')$('best').textContent='Busca interrompida · '+e.message;if(quick){quick=false;return}$('auto').checked=false;$('auto').dispatchEvent(new Event('change'));log('Auto Hunt desativado para verificação.')}}finally{busy=false;next=Date.now()+(quick||plan.mode==='smart'?5000:num('interval',60,3600,60)*1000)}}
function ballOptions(){
  return [...document.querySelectorAll('#caidos-bolas button.caidos-bola[title]')].filter(b=>
    visible(b)&&!b.disabled&&!b.classList.contains('vazio')&&b.getAttribute('aria-disabled')!=='true')
}
const ballName=b=>norm(b?.title.split(' —')[0])
const shinyTarget=b=>b.dataset.shiny==='true'||(b.dataset.shiny==null&&/^shiny\s+\S/i.test(b.querySelector('.caido-quem')?.textContent.trim()||''))
let shinyClicks=0,beastClicks=0
function compareTargets(a,b){
  const urgent=e=>Number.isFinite(e.life)&&e.life<=20
  return Number(b.entry.shiny)-Number(a.entry.shiny)||
    Number(urgent(b.entry))-Number(urgent(a.entry))||
    a.entry.count-b.entry.count||a.entry.life-b.entry.life||a.entry.at-b.entry.at
}
function allowBeast(entry,rare){
  if(!rare||entry.beastTried||!beastPlan||beastPlan.left<=0||Date.now()>=beastPlan.until)return false
  const species=norm(entry.name).replace(/\s+nv\.?\s*\d+$/,'')
  const match=rare.title.match(/— você tem (\d+|\d{1,3}(?:[.]\d{3})+)$/i)
  return species===beastPlan.species&&!!match&&Number(match[1].replaceAll('.',''))>beastPlan.reserve
}
function throwProtected(button,entry){
  const slot=button.dataset.slot
  const identity=()=>button.dataset.slot===slot&&
    (button.querySelector('.caido-quem')?.textContent.trim()||slot)===entry.name&&
    shinyTarget(button)===entry.shiny
  if(!identity())return false
  const options=ballOptions(),selected=options.filter(b=>b.classList.contains('on'))
  if(selected.length!==1)return false
  const normal=options.find(b=>!ballName(b).includes('beast')&&/ball$/.test(ballName(b))&&b.classList.contains('on'))||
    options.find(b=>['poke ball','great ball','ultra ball'].includes(ballName(b)))
  const rare=options.find(b=>ballName(b)==='beast ball')
  const useRare=allowBeast(entry,rare)
  const choice=useRare?rare:normal
  if(!choice||useRare&&!normal||button.disabled||!visible(button))return false
  const before=ballName(normal)
  const chosen=ballName(choice)
  try{
    if(!choice.classList.contains('on'))choice.click()
    const on=ballOptions().filter(b=>b.classList.contains('on'))
    if(on.length!==1||ballName(on[0])!==chosen||!visible(button)||button.disabled||
      !catching()||busy||armed||!identity()||button.getAttribute('aria-disabled')==='true'||(useRare&&!allowBeast(entry,on[0])))return false
    if(useRare){entry.beastTried=true;beastPlan.left--}
    button.click()
    if(entry.shiny)shinyClicks++
    if(useRare)beastClicks++
    return true
  }finally{
    if(useRare){
      const back=ballOptions().find(b=>ballName(b)===before)
      if(back&&!back.classList.contains('on'))back.click()
      if(!back||!ballOptions().some(b=>ballName(b)===before&&b.classList.contains('on')))pause(true)
    }
  }
}
let blockedBall=false
function updateDeckText(id,text){
  const node=$(id)
  if(node.textContent!==text)node.textContent=text
}
function captureTick(){const chips=[...(document.getElementById('auto-ball-opts')||document).querySelectorAll('button.auto-chip[title]')].filter(b=>/Ball —/.test(b.title)&&visible(b));const stock=chips.map(b=>({name:b.title.split(' —')[0],q:b.querySelector('.q')?.textContent.trim()||'?'}));updateDeckText('stock',stock.map(b=>b.name+': '+b.q).join(' | ')||'Estoque indisponível');const raw=stock.find(b=>b.name==='Beast Ball')?.q;const n=raw&&/^\d[\d.,]*$/.test(raw)?Number(raw.replace(/\D/g,'')):null;if(n!==null){if(catching()&&$('be').checked&&beast!==null&&n<beast){$('capture').checked=false;$('capture').dispatchEvent(new Event('change'));setReason('beast');log('Beast diminuiu; captura pausada')}beast=n}const modal=document.getElementById('shiny-anuncio'),show=visible(modal)&&!modal.classList.contains('hidden');if(show&&!wasShiny){shinies++;if($('sh').checked){$('capture').checked=false;$('capture').dispatchEvent(new Event('change'));setReason('shiny')}log('Anúncio shiny detectado')}wasShiny=show;const all=[...document.querySelectorAll('#caidos-lista button.caido[data-slot]')]
const live=new Set(all.map(t=>t.dataset.slot))
for(const k of attempts.keys())if(!live.has(k))attempts.delete(k)
const targets=all.filter(b=>visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true')
updateDeckText('targets','Alvos: '+targets.length)
updateDeckText('counts','Cliques: '+throws+' | Shinies: '+shinies)
if(!targets.length)blockedBall=false
if(!catching()||busy||show||armed||!targets.length)return
const now=performance.now()
const max=num('cl',1,10,1)
const eligible=targets.map(button=>{
  const key=button.dataset.slot
  const name=button.querySelector('.caido-quem')?.textContent.trim()||key
  const width=button.querySelector('.caido-tempo i')?.style.width||''
  const life=width.endsWith('%')?parseFloat(width):NaN
  const shiny=shinyTarget(button)
  let entry=attempts.get(key)
  // A countdown starting over signals a new target even if a slot is reused.
  if(!entry||name!==entry.name||shiny!==entry.shiny||life>entry.life+2){
    entry={name,shiny,count:0,life,at:0,beastTried:entry?.name===name&&entry.beastTried}
    attempts.set(key,entry)
  }
  if(Number.isFinite(life))entry.life=life
  return {button,entry}
}).filter(({entry})=>entry.count<max&&entry.life!==0)
if(!eligible.length)return
const interval=num('cd',0.5,60,0.6)*1000
if(targets.length>1)waveUntil=now+1500
const fast=$('wave').checked&&now<waveUntil
const gap=fast?500:interval
const due=({entry})=>Math.max(last?last+gap:0,entry.count?entry.at+interval:0)
const ready=eligible.filter(t=>due(t)<=now).sort(compareTargets)
if(!ready.length){
  scheduleThrow(Math.min(...eligible.map(due))-now)
  return
}
const {button,entry}=ready[0]
if(!throwProtected(button,entry)){
  if(!blockedBall)log('Sem bola normal confirmada. Verifique a seleção.')
  blockedBall=true
  return
}
blockedBall=false
last=now
entry.at=now
entry.count++
lastThrow=Date.now()
throws++
log('Captura: '+entry.name)
if(eligible.length>1||entry.count<max)scheduleThrow(gap)
}
let throwTimer,waveUntil=0,lastThrow=0
function scheduleThrow(delay){
  clearTimeout(throwTimer)
  throwTimer=setTimeout(tryCatch,Math.max(10,Math.ceil(delay)))
}
const ids=['capture','cd','cl','sh','be','exclusive','wave','auto','interval','gain','retry','max'];for(const id of ids){const e=$(id);try{const v=localStorage.getItem('smartdeck:'+id);if(v!==null){if(e.type==='checkbox')e.checked=v==='true';else e.value=v;}e.addEventListener('change',()=>localStorage.setItem('smartdeck:'+id,e.type==='checkbox'?String(e.checked):e.value));}catch{}};let reason=''
try{reason=localStorage.getItem('smartdeck:reason')||''}catch{}
function setReason(value){
  reason=value
  try{localStorage.setItem('smartdeck:reason',value)}catch{}
}
function captureReason(){
  if(paused)return reason==='error'?'error':'paused'
  if(busy)return 'travel'
  if(armed)return 'rule'
  if(!$('capture').checked)return reason||'disabled'
  return blockedBall?'ball':'running'
}
let paused=false
try{paused=localStorage.getItem('smartdeck:paused')==='true'}catch{}
function pause(value){
  if(value){trial=null;pvpControl('pvpOff');beastPlan=null;stopSupply('Reposição pausada')}
  paused=value
  $('stop').dataset.paused=String(value)
  try{localStorage.setItem('smartdeck:paused',String(value))}catch{}
}
$('capture').addEventListener('change',()=>{if(!$('capture').checked)beastPlan=null;if($('capture').checked)setReason('');updateDeckText('status',statusText())})
const catching=()=>!paused&&$('capture').checked
$('start').onclick=()=>{pause(false);active=true;next=0;updateDeckText('status',statusText());log('Automações ativadas')}
$('stop').onclick=()=>{pause(true);if(armed)endRule("Regra interrompida pela pausa geral");quick=false;active=false;gen++;updateDeckText('status',statusText());log('Tudo pausado')}
$('scan').onclick=()=>run(false)
let list=null, queued=false
function tryCatch(){
  if(!catching()||busy||armed)return
  try{captureTick()}catch(e){pause(true);setReason('error');log(e.message)}
}
const catchObserver=new MutationObserver(()=>{
  if(queued||!catching())return
  queued=true
  setTimeout(()=>{queued=false;tryCatch()},60)
})
function statusText(){
  return (catching()&&!busy&&!armed?'Auto Catch ligado':'Auto Catch pausado')+' · '+(busy?'Viagem':armed?'Regra em andamento':quick?'Hunt de XP ativa':active?'Automações ativas':'Demais automações pausadas')
}
function tick(){
  try{
    host.dataset.heartbeat=String(Date.now())
    const target=document.getElementById('caidos-lista')
    if(target!==list){
      catchObserver.disconnect()
      list=target
      if(list)catchObserver.observe(list,{childList:true,subtree:true})
    }
    if(!paused&&!busy&&armed)ruleTick()
    else tryCatch()
    if(supply)supplyTick()
    if(pvpEnabled)try{rankedTick()}catch{pvpEnabled=false;pvpNote='Verifique a tela PvP'}
    sample()
    const captureOn=catching()&&!busy&&!armed
    host.dataset.farmSnapshot=JSON.stringify({...sessionTotals,hunt:current(),hunting:hunting(),recommendation:$('best').textContent,active,busy,captureOn,lastThrow,targets:target?.querySelectorAll("button.caido[data-slot]").length||0,reason:captureReason(),...progress,captureClicks:throws,shinyClicks,beastClicks,shinyAnnouncements:shinies,confirmedTrips:changes,observedAt:Date.now()})
    updateDeckText('current','Atual: '+current())
    updateDeckText('status',statusText())
    if(hunting()&&!busy&&!armed&&Date.now()>=next)run(true)
  }catch(e){if(armed)endRule("Regra interrompida. Confira o histórico.");quick=false;active=false;pause(true);gen++;log(e.message)}
}
tick()
setInterval(tick,1250)
window[deckHostKey]=host
log('Smart Deck 1.5 beta 39 carregado')
})();
