// Pure functions shared by Electron, the game view and offline tests.
function shinyChance(denominator, encounters) {
  if (!Number.isSafeInteger(denominator) || denominator < 1 ||
      !Number.isSafeInteger(encounters) || encounters < 0) throw Error('Confira a taxa e os encontros')
  return encounters ? -Math.expm1(encounters * Math.log1p(-1 / denominator)) : 0
}

function routes(text) {
  const seen = new Set()
  return text.trim().split(/\r?\n/).filter(s=>s.trim()).map((line,i)=>{
    const fields = line.split(';').map(s=>s.trim())
    const [region,name,...values] = fields
    const [level,xp,shiny,rmt] = values.map(s=>Number(s.replace(',','.')))
    const key = name?.toLowerCase()+'@'+level
    if (fields.length!==6 || !fields.every(Boolean) || !/^[a-z]+$/i.test(region) ||
        !Number.isSafeInteger(level) || level<1 || seen.has(key) ||
        ![xp,shiny,rmt].every(n=>Number.isFinite(n)&&n>=0)) throw Error('Rota inválida ou duplicada na linha '+(i+1))
    seen.add(key)
    return {region:region.toLowerCase(),name,level,xp,shiny,rmt}
  })
}

function rank(rows,mode,currentMatch) {
  const candidates=rows.filter(x=>mode!=='outland'||x.region==='outland')
  const keys=mode==='hybrid'?['xp','shiny','rmt']:[mode==='outland'?'rmt':mode]
  const max=keys.map(k=>Math.max(0,...candidates.map(x=>x[k])))
  if(!max.some(n=>n>0))throw Error('Sem rendimento para este modo')
  const score=x=>keys.reduce((sum,k,i)=>sum+(max[i]?x[k]/max[i]:0),0)
  const best=candidates.reduce((a,b)=>score(b)>score(a)?b:a)
  const cur=rows.find(currentMatch)
  const base=cur && (mode!=='outland'||cur.region==='outland') ? score(cur):0
  return {best,gain:!cur?null:base?(score(best)/base-1)*100:Infinity}
}

function preyCost(title,left) {
  const m=/^Roletar só Bônus de novo: (\d{1,3}(?:\.\d{3})+|\d+) Coins$/i.exec(title)
  const n=m?Number(m[1].replaceAll('.','')):0
  return Number.isSafeInteger(n)&&n>0&&n<=left?n:0
}

// Only act on a single, fully labelled, one-unit order in the game's own dialog.
function inspectOrder(rule,action,lines) {
  const blocked=text=>({ok:false,text})
  const buy=rule.kind==='buy'
  if(!rule.item||(!buy&&rule.kind!=='sell')||!Number.isSafeInteger(rule.limit)||rule.limit<1)
    return blocked('Confira o item e o limite em gemas.')
  if(buy?action!=='Comprar':!['Vender','Anunciar'].includes(action))
    return blocked('O botão não corresponde ao tipo de operação escolhido.')
  const entries=lines.split('\n').map(s=>s.trim()).filter(Boolean)
  const field=key=>entries.filter(s=>s.toLowerCase().startsWith(key+':'))
  const item=field('item'),qty=field('quantidade'),total=field('total')
  const missing=['item','quantidade','total'].filter(k=>field(k).length!==1)
  if(missing.length)return blocked('Campos ausentes ou repetidos na confirmação — '+missing.join(', ')+'.')
  if(item[0]!=='Item: '+rule.item)return blocked('O nome do item não coincide exatamente com o da regra.')
  if(qty[0]!=='Quantidade: 1')return blocked('A quantidade precisa ser exatamente 1.')
  const price=Number(/^Total:\s*(\d+)\s+Gemas?$/i.exec(total[0])?.[1])
  if(!Number.isSafeInteger(price)||price<1)return blocked('Total em gemas não reconhecido.')
  if(buy?price>rule.limit:price<rule.limit)
    return blocked('Total de '+price+' gemas '+(buy?'acima do máximo':'abaixo do mínimo')+' de '+rule.limit+'.')
  return {ok:true,text:action+' · '+rule.item+' × 1 · '+price+' gemas. Dentro do limite.'}
}
function orderAllowed(rule,action,lines){return inspectOrder(rule,action,lines).ok}
if(typeof module!=='undefined')module.exports={routes,rank,shinyChance,preyCost,orderAllowed,inspectOrder}
