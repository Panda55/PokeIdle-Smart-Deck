const el=id=>document.getElementById(id)
window.activation.identity().then(id=>el('identity').value=id)
el('copy').onclick=async()=>{
  el('identity').select()
  try{await navigator.clipboard.writeText(el('identity').value);el('result').textContent='Código copiado.'}
  catch{el('result').textContent='Pressione Ctrl + C para copiar.'}
}
el('activate').onclick=async()=>{
  el('activate').disabled=true
  try{
    const ok=await window.activation.enter(el('token').value)
    el('result').textContent=ok?'Licença validada.':'Confira a licença e o código da instalação.'
  }catch{el('result').textContent='Não foi possível salvar a licença. Verifique o acesso à pasta do aplicativo.'}
  finally{el('activate').disabled=false}
}
