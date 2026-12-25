const $=id=>document.getElementById(id),dialog=document.querySelector('dialog')
const labels={ready:'Para ativar',active:'Ativa',expired:'Vencida',revoked:'Revogada',inactive:'Sem acesso'}
let items=[],current,signature='',busy=false,timer
function notify(text){$('msg').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('msg').textContent='',4700)}
async function post(op,body={}){
 const r=await fetch('/'+op,{method:'POST',headers:{'X-Smart-Deck':'lab'},body:JSON.stringify(body)})
 if(!r.ok)throw Error(r.status===409?'Referência repetida ou licença indisponível.':r.status===400?'Confira a referência e o prazo máximo de 370 dias.':'Não foi possível acessar a API.')
 return r.json()
}
const soon=x=>['ready','active'].includes(x.state)&&x.until>Date.now()&&x.until<=Date.now()+604800000
function rows(){
 const box=$('rows');box.replaceChildren()
 for(const x of items){
  if(!x.id.toLowerCase().includes($('search').value.trim().toLowerCase())||($('filter').value==='soon'?!soon(x):$('filter').value&&x.state!==$('filter').value))continue
  const b=document.createElement('button'),label=document.createElement('span'),name=document.createElement('strong'),state=document.createElement('b')
  name.textContent=x.id;label.append(name,'Até '+new Date(x.until).toLocaleDateString('pt-BR'))
  state.textContent=labels[x.state];state.className=x.state;b.append(label,state)
  if(x.id===current)b.className='selected'
  b.onclick=()=>{current=x.id;$('key').value='';draw()}
  box.append(b)
 }
 $('results').textContent=box.children.length+' de '+items.length+' • Seleção: '+(current||'nenhuma')
 if(!box.children.length)box.textContent=items.length?'Nenhuma referência encontrada.':'Clique em Simular compra para começar.'
}
function draw(){
 const stats=$('metrics');stats.replaceChildren()
 for(const [caption,n] of [['Total',items.length],['Ativas',items.filter(x=>x.state==='active').length],['Para ativar',items.filter(x=>x.state==='ready').length],['Vencem em 7 dias',items.filter(soon).length]]){
  const d=document.createElement('div'),b=document.createElement('b');b.textContent=n;d.append(caption,b);stats.append(d)
 }
 rows()
 const x=items.find(x=>x.id===current)
 if(x)updateNotice(x)
 if(!x||signature===JSON.stringify(x))return
 signature=JSON.stringify(x)
 $('ref').textContent=x.id;$('actions').hidden=x.state==='revoked';$('rotate').disabled=x.state==='expired'
 smartDeckConta($('card'),{'X-Lab-Id':x.id})
}
async function sync(){
 const x=await post('list');items=x.items;current??=items[0]?.id
 $('health').textContent='● API online'
 x.pcs.forEach((s,i)=>{$('s'+i).textContent=labels[s]+(x.slots?.[i]?' · '+x.slots[i]:'');$('s'+i).className=s})
 draw()
}
async function run(op,data={}){
 if(busy){if(op)notify('Aguarde a atualização e tente novamente.');return}
 busy=true
 try{
  if(op){
   const x=await post(op,data)
   const event=document.createElement('li')
   event.textContent=new Date().toLocaleTimeString('pt-BR')+' · '+(op==='redeem'?'PC '+(data.pc+1)+(x.ok?' ativado':' recusado'):data.id+' · '+({issue:'emitida',renew:'renovada',rotate:'chave substituída',revoke:'revogada'})[op])
   $('events').prepend(event)
   if($('events').children.length>30)$('events').lastChild.remove()
   simulatedId=null
   if(op==='issue'){current=data.id;$('filter').value=$('search').value='';dialog.close()}
   $('key').value=''
   notify(op==='redeem'?(x.ok?'Ativação confirmada':'Recusada. Confira a chave, validade e vínculo.'):{issue:'Licença criada',rotate:'Chave antiga invalidada',renew:'Mais 30 dias adicionados',revoke:'Licença revogada'}[op])
  }
  await sync()
 }catch(e){dialog.close();$('health').textContent='Atualize para conferir';notify(e.message)}
 finally{busy=false}
}
$('search').oninput=rows;$('filter').onchange=rows;$('refresh').onclick=()=>{signature='';run()}
$('new').onclick=()=>{$('order').value='teste-'+crypto.randomUUID().slice(0,8);dialog.showModal()}
$('cancel').onclick=()=>dialog.close()
document.querySelector('form').onsubmit=e=>{e.preventDefault();run('issue',{id:$('order').value,minutes:Number($('period').value)})}
for(const op of ['renew','rotate','revoke'])$(op).onclick=()=>{
 const x=items.find(x=>x.id===current)
 if(x&&confirm(x.id+' • '+({renew:'Adicionar 30 dias?',rotate:'Invalidar a chave antiga e liberar o PC?',revoke:'Revogar definitivamente?'})[op]))run(op,{id:x.id,version:x.version,until:x.until})
}
for(const pc of [0,1])$('pc'+pc).onclick=()=>{const key=$('key').value.trim();if(key)run('redeem',{pc,key});else notify('Cole a chave para ativar.')}
run();setInterval(()=>{if(!document.hidden&&!dialog.open)run()},15000)
var simulatedId
function updateNotice(x){
 const demo=simulatedId===x.id
 const allowed=x.state==='active'||x.state==='ready'
 if(!allowed||!demo)simulatedId=null
 const notice=$('notice'),btn=$('preview')
 btn.disabled=!allowed
 btn.textContent=allowed&&demo?'Voltar à validade real':'Simular vencimento em 24 h'
 const w=allowed&&deckExpiry(demo?Date.now()+86400000:x.until)
 notice.hidden=!w
 notice.textContent=w?(demo?'SIMULAÇÃO • ':'')+'⚠ '+w.text:''
}
$('preview').onclick=()=>{
 const x=items.find(x=>x.id===current)
 if(!x)return
 simulatedId=simulatedId===current?null:current
 updateNotice(x)
}
$('export').onclick=()=>{
 const summary={generatedAt:new Date().toISOString(),total:items.length,expiresWithinWeek:items.filter(soon).length}
 for(const state of ['active','ready','expired','revoked'])summary[state]=items.filter(x=>x.state===state).length
 const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)],{type:'application/json'}))
 const link=document.createElement('a')
 link.href=url;link.download='smart-deck-resumo.json';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dialog.open)run()})
