'use strict';
const planner=require('./smart-planner');
class FarmController {
 constructor({minGain=10,cooldownMs=300000,minSamples=3}={}){
 if(!Number.isFinite(minGain)||minGain<0||!Number.isFinite(cooldownMs)||cooldownMs<0||!Number.isInteger(minSamples)||minSamples<1)throw Error('Invalid configuration');
 this.minGain=minGain;this.cooldownMs=cooldownMs;this.minSamples=minSamples;this.lastSwitch=null;
 }
 evaluate({mode,current,rows,drops=[],now=Date.now()}){
 if(!['XP','RMT','Shiny'].includes(mode))return {action:'hold',reason:'Unsupported mode'};
 const eligible=rows.filter(r=>r.unlocked===true&&Number.isFinite(r.samples)&&r.samples>=this.minSamples);
 const ranked=mode==='XP'?planner.rankHunts(eligible):mode==='RMT'?planner.rankOutlands(eligible,drops):eligible.map(r=>({...r,shinyHour:planner.shinyPlan(r).perHour})).sort((a,b)=>b.shinyHour-a.shinyHour);
 const metric=mode==='XP'?'xpHour':mode==='RMT'?'netHour':'shinyHour';
 const best=ranked[0],active=ranked.find(r=>r.id===current);
 if(!best||!active)return {action:'hold',reason:'Insufficient measured data',ranked};
 if(best.id===current)return {action:'hold',reason:'Already optimal',ranked};
 if(this.lastSwitch!==null&&now-this.lastSwitch<this.cooldownMs)return {action:'hold',reason:'Cooldown',ranked};
 const gain=best[metric]-active[metric];
 if(gain<=0||best[metric]<=0||gain<Math.abs(active[metric])*this.minGain/100)return {action:'hold',reason:'Insufficient gain',ranked};
 return {action:'recommend',target:best.id,gain,metric,ranked};
 }
 confirmSwitch(now=Date.now()){this.lastSwitch=now}
}
module.exports={FarmController};
