function deckExpiry(until,now=Date.now()){
  const left=until-now
  if(!Number.isSafeInteger(until)||left<=0||left>72*3600000)return null
  const unit=left<=3600000?60000:left<=86400000?3600000:86400000
  const n=Math.ceil(left/unit)
  const short=n+(unit===60000?' min':unit===3600000?' h':' d')
  const date=new Date(until).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
  return {short,text:'Período pago até '+date+' (restam até '+short+'). Confira a renovação para manter o acesso.'}
}
