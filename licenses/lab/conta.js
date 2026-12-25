window.smartDeckConta=async function(root,labHeaders={}){
 clearTimeout(root.sdTimer)
 const stamp=Symbol()
 root.sdStamp=stamp
 root.replaceChildren()
 root.classList.add('sd-card')
 const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;root.append(el);return el}
 const load=async show=>{
  const r=await fetch('/minha-licenca',{method:'POST',cache:'no-store',redirect:'error',headers:{...labHeaders,'X-Smart-Deck':'account','X-Show-Key':show?'yes':'no'}})
  if(!r.ok)throw Error()
  return r.json()
 }
 try{
  const info=await load(false)
  if(root.sdStamp!==stamp)return
  const refresh=add('button','Atualizar')
  refresh.type='button'
  refresh.onclick=()=>window.smartDeckConta(root,labHeaders)
  add('small','SMART DECK  /  MENSAL')
  add('h3',({ready:'Pronta para ativar',active:'Licença ativa',expired:'Licença vencida',revoked:'Licença revogada'})[info.state])
  add('p',info.state==='revoked'?'Entre em contato com o suporte.':'Validade • '+new Date(info.until).toLocaleString('pt-BR'))
  if(!['ready','active'].includes(info.state))return
  const remaining=info.until-Date.now()
  if(remaining>0&&remaining<=259200000)add('p','Vence em até '+(remaining<=3600000?Math.ceil(remaining/60000)+' min':Math.ceil(remaining/3600000)+' h')+'. Confira a renovação.')
  if(remaining>0)root.sdTimer=setTimeout(()=>{
    if(root.isConnected&&root.sdStamp===stamp)window.smartDeckConta(root,labHeaders)
  },Math.min(remaining+500,300000))
  const code=add('code','••••  ••••  ••••  ••••')
  const reveal=add('button','Mostrar chave'),copy=add('button','Copiar')
  reveal.type=copy.type='button'
  let timer,visible=false
  function hide(){visible=false;code.textContent='••••  ••••  ••••  ••••';reveal.textContent='Mostrar chave';clearTimeout(timer)}
  async function act(isCopy){
   if(!isCopy&&visible)return hide()
   reveal.disabled=copy.disabled=true
   try{
    const {key}=await load(true)
    if(root.sdStamp!==stamp||!root.isConnected||document.hidden)return
    if(!key)throw Error()
    if(isCopy){await navigator.clipboard.writeText(key);copy.textContent='Copiada ✓';setTimeout(()=>copy.textContent='Copiar',2000)}
    else{code.textContent=key;visible=true;reveal.textContent='Ocultar';timer=setTimeout(hide,20000)}
   }catch{hide();code.textContent='Confira a licença ou copie manualmente.'}
   finally{reveal.disabled=copy.disabled=false}
  }
  reveal.onclick=()=>act(false);copy.onclick=()=>act(true)
  add('p',info.bound?'Uma instalação vinculada. Para trocar de PC, solicite outra chave ao suporte.':'Abra o Smart Deck Mensal, cole a chave e selecione Ativar chave.')
 }catch{if(root.sdStamp===stamp)add('p','Não foi possível consultar a licença. Verifique seu acesso.')}
}
