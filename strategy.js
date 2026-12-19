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
  let last=start,t=0,p=0,count=0
  return function update(now,pairs=[]){
    if(now<last||now-last>15000){start=now;buckets.clear();t=p=count=0;pairs=[]}
    last=now
    const second=Math.floor(now/1000)
    const first=Math.max(start,now-300000)
    for(const key of buckets.keys()){
      if(key>=second-299)break
      const old=buckets.get(key)
      t-=old[0];p-=old[1];count-=old[2]
      buckets.delete(key)
    }
    if(pairs.length){
      const b=buckets.get(second)||[0,0,0]
      for(const [trainer,pokemon] of pairs){b[0]+=trainer;b[1]+=pokemon;b[2]++;t+=trainer;p+=pokemon;count++}
      buckets.set(second,b)
    }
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

// Approximate elemental matchups for the standalone estimator, not combat damage.
const typeEdges={
 NORMAL:['','ROCK STEEL','GHOST'],
 FIRE:['GRASS ICE BUG STEEL','FIRE WATER ROCK DRAGON'],
 WATER:['FIRE GROUND ROCK','WATER GRASS DRAGON'],
 GRASS:['WATER GROUND ROCK','FIRE GRASS POISON FLYING BUG DRAGON STEEL'],
 ELECTRIC:['WATER FLYING','ELECTRIC GRASS DRAGON','GROUND'],
 ICE:['GRASS GROUND FLYING DRAGON','FIRE WATER ICE STEEL'],
 FIGHTING:['NORMAL ICE ROCK DARK STEEL','POISON FLYING PSYCHIC BUG FAIRY','GHOST'],
 POISON:['GRASS FAIRY','POISON GROUND ROCK GHOST','STEEL'],
 GROUND:['FIRE ELECTRIC POISON ROCK STEEL','GRASS BUG','FLYING'],
 FLYING:['GRASS FIGHTING BUG','ELECTRIC ROCK STEEL'],
 PSYCHIC:['FIGHTING POISON','PSYCHIC STEEL','DARK'],
 BUG:['GRASS PSYCHIC DARK','FIRE FIGHTING POISON FLYING GHOST STEEL FAIRY'],
 ROCK:['FIRE ICE FLYING BUG','FIGHTING GROUND STEEL'],
 GHOST:['PSYCHIC GHOST','DARK','NORMAL'],
 DRAGON:['DRAGON','STEEL','FAIRY'],
 DARK:['PSYCHIC GHOST','FIGHTING DARK FAIRY'],
 STEEL:['ICE ROCK FAIRY','FIRE WATER ELECTRIC STEEL'],
 FAIRY:['FIGHTING DRAGON DARK','FIRE POISON STEEL']
}
function matchup(moves,types){
  if(!moves.length||!types?.length)return 1
  return Math.max(...moves.map(move=>{
    const [strong,weak,immune='']=typeEdges[move]||['','']
    return [...new Set(types)].reduce((m,t)=>m*(immune.split(' ').includes(t)?0:
      strong.split(' ').includes(t)?2:weak.split(' ').includes(t) ? .5 : 1),1)
  }))
}
function huntTrials(rows,base,player,live,moves=[],panel=[],memory=new Map(),now=Date.now()){
  const reward=n=>n<=150?Math.floor(6*n*n/10)+8:Math.round(13500*(n/150)**1.25)
  const key=r=>[r.region,r.name.toLowerCase(),r.level].join('|')
  const counts=new Map(), forecasts=new Map()
  for(const r of rows)counts.set(key(r),(counts.get(key(r))||0)+1)
  for(const r of panel)forecasts.set(key(r),forecasts.has(key(r))?null:r)
  // The simulator's fight duration excludes time between targets.
  // Calibrate that gap against this account instead of treating it as damage time.
  const anchor=forecasts.get(key(base))
  const rate=3600/live.kills,ref=matchup(moves,base.types)||1
  const picks=[]
  for(const r of rows){
    if(!r.level||r.level>player||r.slug===base.slug||counts.get(key(r))!==1)continue
    const forecast=forecasts.get(key(r))
    if(forecasts.has(key(r))){
      if(forecast?.safe&&forecast.xp>0&&forecast.kills>0&&forecast.seconds>0)
        picks.push({...r,estimate:forecast.xp,source:'/hunt',seconds:forecast.seconds,kph:forecast.kills,observed:forecast.observed||0,perKill:Math.round(forecast.xp/forecast.kills)})
      continue
    }
    if(r.level>base.level*2||r.level<base.level*.5)continue
    const factor=matchup(moves,r.types)
    if(!factor)continue
    // Keep part of the observed cycle fixed for movement and respawns.
    const idle=anchor?.seconds>0&&anchor.seconds<rate
      ?rate-anchor.seconds
      :moves.length?Math.min(rate*.6,2.6):0
    const seconds=idle+(rate-idle)*Math.max(moves.length ? .25 : .75,r.level/base.level*ref/factor)
    const estimate=Math.round(live.perKill*reward(r.level)/reward(base.level)*3600/seconds)
    picks.push({...r,estimate,source:anchor?.seconds>0&&anchor.seconds<rate?'local + /hunt':'local',seconds,kph:Math.round(3600/seconds),perKill:Math.round(live.perKill*reward(r.level)/reward(base.level))})
  }
  // Only use measurements for candidates already approved by the map filters.
  const eligible=picks.filter(r=>{
    const sample=memory.get(JSON.stringify([r.region,r.slug,r.level,player]))
    if(!sample||sample.at>now||now-sample.at>900000||!(sample.xp>0&&sample.kills>0))return true
    if(sample.xp<=live.xp)return false
    Object.assign(r,{estimate:sample.xp,kph:sample.kills,seconds:3600/sample.kills,
      perKill:Math.round(sample.xp/sample.kills),source:'medido',observed:sample.kills})
    return true
  })
  return eligible.sort((a,b)=>Number(b.source==='medido')-Number(a.source==='medido')||Number(b.source==='/hunt')-Number(a.source==='/hunt')||
    b.estimate-a.estimate||b.kph-a.kph||a.seconds-b.seconds).slice(0,3)
}
if(typeof module!=='undefined')module.exports.huntTrials=huntTrials

function shinyForecast(den,n,catchPct,lure=false){
  shinyChance(den,n)
  if(!Number.isFinite(catchPct)||catchPct<0||catchPct>100)throw Error('Chance de captura de 0 a 100%.')
  const p=Math.min(1,(lure?2:1)/den),joint=p*catchPct/100
  const chance=x=>n===0?0:-Math.expm1(n*Math.log1p(-x))
  const goal=x=>joint===0?null:joint===1?1:Math.ceil(Math.log1p(-x)/Math.log1p(-joint))
  return {seen:chance(p),caught:chance(joint),expected:n*joint,median:goal(.5),p90:goal(.9),p99:goal(.99)}
}
function preyBudget(cost,budget){
  let rolls=0,total=0
  if(!Number.isSafeInteger(cost)||!Number.isSafeInteger(budget)||cost<1000000||
    !Number.isInteger(Math.log2(cost/1000000)))return null
  while(cost<=budget-total){total+=cost;cost*=2;rolls++}
  return {rolls,total}
}
function preyReceipt({lead,category,price,balance,after},cost){
  const coins=s=>/^([0-9]{1,3}(\.[0-9]{3})+|[0-9]+)$/.test(s)?Number(s.replaceAll('.','')):NaN
  const available=coins(balance)
  return /^b[oô]nus$/i.test(category)&&/\bb[oô]nus\b/i.test(lead)&&/\bcartela\s*(?:#|n[º°.]?)?\s*1\b/i.test(lead)&&
    coins(price)===cost&&Number.isSafeInteger(available)&&available>=cost&&available-cost===coins(after)
}
if(typeof module!=='undefined')Object.assign(module.exports,{shinyForecast,preyBudget,preyReceipt})

function farmTotals(accounts){
  const totals={online:0,measured:0,xp:0,kills:0,sessionXP:0,sessionTrainer:0,sessionKills:0}
  for(const x of accounts){
    if(!x)continue
    totals.online++
    if(x.kills>0){totals.measured++;totals.xp+=x.xp;totals.kills+=x.kills}
    for(const key of ['sessionXP','sessionTrainer','sessionKills'])totals[key]+=x[key]||0
  }
  return totals
}
if(typeof module!=='undefined')module.exports.farmTotals=farmTotals


