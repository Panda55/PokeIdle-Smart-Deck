'use strict'
function monthly(price){
  return price?.active===true&&price.currency==='brl'&&price.recurring?.interval==='month'&&price.recurring.interval_count===1&&Number.isSafeInteger(price.unit_amount)&&price.unit_amount>0
}
function decide(subscription,account,price,live,now=Date.now()){
  if(!subscription||subscription.metadata?.deck!==account||subscription.livemode!==live)
    return {state:'inactive'}
  const rows=subscription.items?.data
  if(rows?.length!==1||rows[0].price?.id!==price||rows[0].quantity!==1)return {state:'inactive'}
  if(subscription.status==='past_due'||subscription.status==='unpaid')return {state:'past_due'}
  if(['canceled','incomplete_expired'].includes(subscription.status))return {state:'expired'}
  const invoice=subscription.latest_invoice
  if(subscription.status!=='active'||subscription.pause_collection||invoice?.status!=='paid'||!(invoice.amount_paid>0))return {state:'pending'}
  const until=1000*Math.min(rows[0].current_period_end,subscription.cancel_at||Infinity)
  if(!Number.isSafeInteger(until)||until<=now)return {state:'expired'}
  return {state:'active',until,cancels:!!(subscription.cancel_at_period_end||subscription.cancel_at)}
}
function stripe({key,price,origin,live},request=fetch){
  if(typeof live!=='boolean'||!key?.startsWith(live?'sk_live_':'sk_test_')||!/^price_[A-Za-z0-9]+$/.test(price))throw Error('Configuração Stripe inválida')
  async function api(route,body,idem){
    const res=await request('https://api.stripe.com/v1/'+route,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(7500),
      headers:{Authorization:'Bearer '+key,'Stripe-Version':'2025-03-31.basil',...(idem?{'Idempotency-Key':idem}:{})},
      body:body?new URLSearchParams(body):undefined
    })
    if(!res.ok)throw Error('Falha no provedor de cobrança')
    return res.json()
  }
  async function plan(){
    const value=await api('prices/'+price)
    if(!monthly(value)||value.livemode!==live)throw Error('Preço mensal inválido')
    return value.unit_amount
  }
  async function start(account,nonce){
    const data=await api('checkout/sessions',{
      mode:'subscription','line_items[0][price]':price,'line_items[0][quantity]':'1',
      client_reference_id:account,'subscription_data[metadata][deck]':account,
      success_url:origin+'/ok',cancel_url:origin+'/cancel'
    },'deck-'+nonce)
    if(!data.url||!data.id)throw Error('Checkout incompleto')
    return data
  }
  async function inspect(row){
    let subscription=row.subscription
    if(!subscription){
      if(!row.checkout)return {state:'inactive'}
      const c=await api('checkout/sessions/'+encodeURIComponent(row.checkout))
      if(c.client_reference_id!==row.device||c.mode!=='subscription'||c.livemode!==live)throw Error('Checkout divergente')
      if(c.status==='expired')return {state:'expired'}
      if(c.status==='open')return {state:'pending',url:c.url}
      if(c.status!=='complete'||!c.subscription)return {state:'pending'}
      subscription=c.subscription
    }
    const sub=await api('subscriptions/'+encodeURIComponent(subscription)+'?expand[]=latest_invoice')
    const status=decide(sub,row.previous_device||row.device,price,live)
    if(status.state==='inactive')throw Error('Assinatura divergente')
    return {...status,customer:sub.customer,subscription}
  }
  async function manage(customer){
    return (await api('billing_portal/sessions',{customer,return_url:origin+'/ok'})).url
  }
  return {plan,start,inspect,manage}
}
module.exports={stripe,decide,monthly}
