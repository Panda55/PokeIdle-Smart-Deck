const el=id=>document.getElementById(id)
const messages={inactive:'Após o pagamento, volte aqui e verifique a assinatura.',pending:'Aguardando a confirmação do pagamento.',expired:'A assinatura terminou.',past_due:'Pagamento pendente. Atualize a cobrança no portal.',active:'Acesso liberado.'}
async function run(action){
  const buttons=[...document.querySelectorAll('button')]
  buttons.forEach(b=>b.disabled=true)
  try{
    const data=await window.activation.run(action)
    if(!data)throw Error()
    const value=(data.priceCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
    el('price').textContent=(data.live?'':'TESTE · ')+value+' por mês'
    el('seller').textContent=data.store+' · Suporte e cancelamento pelo e-mail '+data.serviceEmail
    const detail=data.detail||{}
    el('policyText').textContent=[detail.registration,detail.address,detail.terms,detail.privacy,detail.returns].filter(Boolean).join('\n\n')
    el('result').textContent=messages[data.state]
    el('manage').hidden=!data.manageable
    el('supportCode').value=data.supportCode
    if(data.revoked)el('result').textContent='A assinatura foi transferida para outra instalação. Contate o suporte.'
    el('start').hidden=data.revoked||!['inactive','expired','pending'].includes(data.state)||data.manageable&&data.state==='pending'
    el('start').textContent=data.state==='pending'?'Retomar pagamento':'Assinar por '+value+'/mês'
  }catch{
    el('result').textContent='Serviço indisponível. Confira a conexão e clique em Verificar assinatura. Não repita um pagamento já realizado.'
    el('start').hidden=true
  }finally{buttons.forEach(b=>b.disabled=false)}
}
for(const action of ['status','start','manage'])el(action).onclick=()=>run(action)
run('status')
