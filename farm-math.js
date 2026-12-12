'use strict';
// Pure calculators: inputs must be supplied from verified game data or user measurements.
function finite(n,label,min=0,max=Infinity){if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw new RangeError(label);return n}
function shiny({probability,attemptsPerHour,hours,captureGivenShiny=1}){const p=finite(probability,'Chance',0,1)*finite(captureGivenShiny,'Captura',0,1),n=Math.floor(finite(attemptsPerHour,'Tentativas')*finite(hours,'Horas'));return {attempts:n,probability:n===0?0:p===1?1:-Math.expm1(n*Math.log1p(-p)),expected:n*p,meanHours:p*attemptsPerHour>0?1/(p*attemptsPerHour):null}}
function outland({killsPerHour,multiplier,drops,fee=0,costPerHour=0}){finite(killsPerHour,'Abates');finite(multiplier,'Multiplicador');finite(fee,'Comissão',0,1);finite(costPerHour,'Custo');const items=drops.map(d=>{const probability=Math.min(1,finite(d.baseProbability,'Drop',0,1)*multiplier),quantity=killsPerHour*probability;return {name:d.name,quantity,value:quantity*finite(d.price,'Preço')}});const gross=items.reduce((a,b)=>a+b.value,0);return {items,gross,net:gross*(1-fee)-costPerHour}}
function hunt({killsPerHour,xpPerKill}){return finite(killsPerHour,'Abates')*finite(xpPerKill,'XP')}
if(typeof module!=='undefined')module.exports={shiny,outland,hunt};
