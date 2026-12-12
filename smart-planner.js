'use strict';
const positive=(v)=>{if(!Number.isFinite(v)||v<0)throw new RangeError('Invalid input');return v};
const probability=v=>{positive(v);if(v>1)throw new RangeError('Invalid probability');return v};
function preyPlan({budget,previous=0,minStars=4,baseCost=1000000}){positive(budget);positive(baseCost);if(!baseCost||!Number.isInteger(previous)||previous<0||previous>52||![1,2,3,4,5].includes(minStars))throw new RangeError('Invalid prey settings');const p=[1,.45,.15,.05,.005][minStars-1];let spent=0,rolls=0;while(rolls<53-previous){const cost=baseCost*2**(previous+rolls);if(spent+cost>budget)break;spent+=cost;rolls++}return {rolls,maxCost:spent,chance:1-(1-p)**rolls}}
function shinyPlan({throwsPerHour,captureChance,hours=24,lure=false,kick=false}){const n=Math.floor(positive(throwsPerHour)*positive(hours)),p=probability(captureChance)*(lure?2:1)*(kick?1.15:1)/24000;return {expected:n*p,chance:-Math.expm1(n*Math.log1p(-p)),perHour:throwsPerHour*p}}
function rankHunts(rows){return rows.map(r=>({...r,xpHour:positive(r.killsPerHour)*positive(r.xpPerKill)})).sort((a,b)=>b.xpHour-a.xpHour)}
function rankOutlands(rows,drops,lootMultiplier=1){positive(lootMultiplier);return rows.filter(r=>r.unlocked===true).map(r=>{const gross=drops.reduce((s,d)=>s+positive(r.killsPerHour)*Math.min(1,probability(d.chance)*positive(r.multiplier)*lootMultiplier)*Math.max(0,positive(d.price)-Math.ceil(d.price*.15)),0);return {...r,netHour:gross-positive(r.costGemsHour??0)}}).sort((a,b)=>b.netHour-a.netHour)}
function marketQuote(price){if(!Number.isSafeInteger(price)||price<0)throw new RangeError('Invalid price');const fee=Math.ceil(price*.15);return {price,fee,net:price-fee}}
module.exports={preyPlan,shinyPlan,rankHunts,rankOutlands,marketQuote};
