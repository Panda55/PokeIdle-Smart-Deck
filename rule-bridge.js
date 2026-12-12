'use strict'
// Return plain data across the renderer boundary, including expected game errors.
async function invokeRule(wc,action,data){
  const unavailable='Jogo indisponível. Aguarde o carregamento e confira a conta.'
  try {
    const result=await wc.executeJavaScript(`(()=>{
      const panel=document.getElementById('psb08')
      if(typeof panel?.strategy!=='function')return null
      try{
        const value=panel.strategy(${JSON.stringify(action)},${JSON.stringify(data)})
        return {ok:true,value:value??null}
      }catch(e){
        return {ok:false,message:String(e.message||'Falha na regra').slice(0,200)}
      }
    })()`)
    return result||{ok:false,message:unavailable}
  }catch{
    return {ok:false,message:'A tela mudou. Verifique o estado da regra antes de tentar novamente.'}
  }
}
module.exports={invokeRule}
