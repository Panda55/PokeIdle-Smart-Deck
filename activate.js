const el=id=>document.getElementById(id)
const messages={inactive:'Após o pagamento, volte aqui e verifique a assinatura.',pending:'Aguardando a confirmação do pagamento.',expired:'A assinatura terminou.',past_due:'Pagamento pendente. Atualize a cobrança no portal.',active:'Acesso liberado.'}
async function run(action){
  if(run.busy)return
  run.busy=true
  const buttons=[...document.querySelectorAll('button')]
  buttons.forEach(b=>b.disabled=true)
  try{
    const data=await window.activation.run(action,action==='redeem'?el('key').value.trim():undefined)
    if(!data)throw Error()
    el('license').hidden=!data.keys
    el('checkoutInfo').hidden=!!data.keys
    el('policies').hidden=!!data.keys
    if(data.keys){
      if(action==='redeem')el('key').value=''
      el('price').textContent=(data.live?'':'TESTE · ')+'Ativação online'
      el('seller').textContent=data.store+' · Suporte '+data.serviceEmail
      el('result').textContent=data.invalid?'Chave inválida, vencida ou vinculada a outra instalação.':data.state==='inactive'?'Cole a chave disponível no site após a confirmação do pagamento.':messages[data.state]
      el('supportCode').value=data.supportCode
      el('start').hidden=true
      el('manage').hidden=false
      el('manage').textContent='Minha assinatura no site'
      return
    }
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
  }finally{run.busy=false;buttons.forEach(b=>b.disabled=false)}
}
for(const action of ['status','start','manage','redeem'])el(action).onclick=()=>run(action)
run('status')
