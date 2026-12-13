'use strict'
function config(e){
  const live=e.BILLING_MODE==='live'
  const origin=e.BILLING_ORIGIN
  if(!['live','test'].includes(e.BILLING_MODE)||!origin?.startsWith('https://')||new URL(origin).origin!==origin||
    !e.STORE_NAME?.trim()||!/^\S+@\S+\.\S+$/.test(e.SUPPORT_EMAIL)||!e.DB_PATH)throw Error('Configuração da loja incompleta')
  if(live&&(!e.SELLER_REGISTRATION||!e.SELLER_ADDRESS||!e.STORE_TERMS||!e.STORE_PRIVACY||!e.STORE_RETURNS))
    throw Error('Cadastre os dados do fornecedor e os textos de venda antes de ativar cobranças.')
  const detail={
    seller:e.STORE_NAME,registration:e.SELLER_REGISTRATION||'Teste',address:e.SELLER_ADDRESS||'Teste',
    terms:e.STORE_TERMS||'Ambiente de testes. Nenhuma cobrança real.',
    privacy:e.STORE_PRIVACY||'Dados de teste.',
    returns:e.STORE_RETURNS||'Cancelamento simulado.'
  }
  return {live,origin,detail}
}
module.exports={config}
