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

// Only numeric rewards leave the log parser. Ignore pre-existing rows on attach.
function battleRewards(text){
  const rewards=[]
  const pattern=/derrotad[oa]!\s*\+(\d{1,3}(?:\.\d{3})+|\d+)\s*XP\s+treinador,\s*\+(\d{1,3}(?:\.\d{3})+|\d+)\s*XP\s+pok[eé]mon/gi
  for(const m of text.matchAll(pattern)){
    const pair=m.slice(1).map(x=>Number(x.replaceAll('.','')))
    if(pair.every(n=>Number.isSafeInteger(n)&&n<=1e12))rewards.push(pair)
  }
  return rewards
}

function rewardDelta(before,after){
  // A complete DOM redraw can include old rewards. Treat ambiguous repeats conservatively.
  const counts=new Map()
  for(const pair of before)counts.set(String(pair),(counts.get(String(pair))||0)+1)
  return after.filter(pair=>{
    const key=String(pair),n=counts.get(key)
    if(!n)return true
    counts.set(key,n-1)
    return false
  })
}

function xpWindow(start){
  const buckets=new Map()
  let last=start
  return function update(now,pairs=[]){
    if(now<last||now-last>15000){start=now;buckets.clear();pairs=[]}
    last=now
    const second=Math.floor(now/1000)
    const first=Math.max(start,now-300000)
    for(const key of buckets.keys()){
      if(key>=second-299)break
      buckets.delete(key)
    }
    if(pairs.length){
      const b=buckets.get(second)||[0,0,0]
      for(const [trainer,pokemon] of pairs){b[0]+=trainer;b[1]+=pokemon;b[2]++}
      buckets.set(second,b)
    }
    let t=0,p=0,count=0
    for(const b of buckets.values()){t+=b[0];p+=b[1];count+=b[2]}
    const elapsed=now-first,progress={seconds:Math.floor(elapsed/1000),count}
    if(elapsed<60000||count<3)return progress
    const hourly=n=>Math.round(n*3600000/elapsed)
    return {...progress,xp:hourly(p),trainer:hourly(t),total:hourly(t+p),kills:hourly(count),perKill:Math.round(p/count)}
  }
}

// In adaptive mode compare measured routes only. Keep manual rates intact.
function observedRoutes(rows,history,now){
  return rows.flatMap(row=>{
    const sample=history.get(row.name.toLowerCase()+'@'+row.level)
    if(!sample||now<sample.at||now-sample.at>1800000)return []
    return [{...row,xp:sample.xp}]
  })
}
if(typeof module!=='undefined')Object.assign(module.exports,{battleRewards,rewardDelta,xpWindow,observedRoutes})

// Rank nearby unlocked maps for a short field trial. The live rates decide the winner.
function huntTrials(rows,base,player,live){
  const reward=n=>n<=150?Math.floor(6*n*n/10)+8:Math.round(13500*(n/150)**1.25)
  const cap=Math.min(player,base.level*2)
  const eligible=rows.filter(r=>r.level>0&&r.level<=cap&&r.level>=base.level*.5&&
    r.slug!==base.slug&&rows.filter(x=>x.level===r.level&&x.name===r.name).length===1)
  const picks=[]
  for(const ratio of [1.25,.8,1.7]){
    const target=Math.min(cap,base.level*ratio)
    const r=eligible.filter(x=>!picks.some(y=>y.slug===x.slug)).sort((a,b)=>Math.abs(a.level-target)-Math.abs(b.level-target))[0]
    if(!r)continue
    const seconds=3600/live.kills*Math.max(.75,r.level/base.level)
    const estimate=Math.round(live.perKill*reward(r.level)/reward(base.level)*3600/seconds)
    picks.push({...r,estimate})
  }
  return picks.sort((a,b)=>b.estimate-a.estimate)
}
if(typeof module!=='undefined')module.exports.huntTrials=huntTrials
