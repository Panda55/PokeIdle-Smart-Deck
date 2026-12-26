'use strict'
// Only report booleans and timestamps. A live extension alone does not mean
// the game rendered. Never read chat, identifiers or login field values.
function probe(){
  const host=document.getElementById('psb08')
  const game=!!document.querySelector('#hud-hunt,#hud-log,#caidos-lista')
  const login=!!document.querySelector('input[type=password],input[autocomplete=username],iframe,form,[role=dialog]')
  const content=[...(document.body?.children||[])].some(e=>
    e!==host&&!['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(e.tagName)&&
    (e.offsetHeight>0||e.querySelector('canvas,button,input,img,video,svg')))
  const rate=typeof host?.deckRateActive==='function'&&host.deckRateActive()?Number(host.dataset.frameRate):null
  return {game,login,rate,blank:!game&&!login&&!content,beat:Number(host?.dataset.heartbeat||0)}
}
async function checkPage(wc,timeout=8000){
  let timer
  try{
    return await Promise.race([
      wc.executeJavaScript('('+probe.toString()+')()'),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Sem resposta')),timeout)})
    ])
  } finally { clearTimeout(timer) }
}
function assess(h,x,now){
  if(x.game)h.seenGame=true
  if(x.login&&!x.game)return 'Login ou confirmação'
  if(x.blank){
    if(h.seenGame)throw Error('Tela vazia')
    return 'Aguardando jogo'
  }
  if(!x.game)return 'Aguardando jogo ou login'
  if(!Number.isFinite(x.beat)||x.beat<=0||now-x.beat>45000)throw Error('Automação sem resposta')
  return 'Operacional'
}
module.exports={checkPage,assess}


// Back off only after a real reload. A cancelled recheck is not a failure.
function registerReload(h,now){
  h.stableSince=null
  h.reloads=Math.min(4,(h.reloads||0)+1)
  const delay=Math.min(600000,90000*2**(h.reloads-1))
  h.retry=now+delay
  return delay
}
function recordHeartbeat(h,now){
  if(h.state!=='Operacional'){h.stableSince=null;return}
  h.stableSince??=now
  if(now-h.stableSince>=60000){h.retry=0;h.reloads=0}
}
function recoveryCurrent(h,generation,wc,quitting,trusted){
  if(quitting||wc.isDestroyed()||generation!==h.generation)return false
  const url=wc.getURL()
  return !url||trusted(url)
}
Object.assign(module.exports,{registerReload,recordHeartbeat,recoveryCurrent})
