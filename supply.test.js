const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const source=require('node:fs').readFileSync('bot.js','utf8')
const code=source.slice(source.indexOf('let supply=null'),source.indexOf('host.strategy='))
const {supplyQty,shopNumber}=vm.runInNewContext(code+';({supplyQty,shopNumber})')
test('four profiles, item ceilings and Coin safeguards',()=>{
  for(const target of [9000,20000])for(const stock of [0,10,target-1,target,target+1])for(const [balance,reserve,left] of [[100,101,500],[900,200,200],[500,90,900],[1000000,0,1000000]]){
    const qty=supplyQty(stock,target,10,balance,reserve,left)
    assert.ok(qty>=0&&qty<=9999&&qty*10<=left&&qty*10<=Math.max(0,balance-reserve))
    assert.ok(stock+qty<=Math.max(stock,target))
  }
  assert.equal(supplyQty(19700,20000,2,1000,600,1000),200)
  assert.equal(supplyQty(0,20000,1,30000,0,30000),9999)
  assert.equal(supplyQty(0,9000,0,500,0,500),0)
  assert.equal(shopNumber('1.234.567'),1234567)
  for(const v of ['1,50','2k','-1','',null])assert.throws(()=>shopNumber(v))
})
test('no repeated order without a stock increase, price change blocks and budget is isolated',()=>{
  for(let i=0;i<4;i++){
    let now=100000,orders=0
    const input={max:'9999',get valueAsNumber(){return Number(this.value)},dispatchEvent(){}}
    const gold={textContent:'200',querySelector:()=>true,querySelectorAll:()=>[1]}
    const button={isConnected:true,querySelector:()=>gold,click(){orders++}}
    const ball={id:'b1',name:'Ultra Ball',price:2,stock:19900,card:{querySelector:()=>({dataset:{tem:'19900'}})}}
    const potion={id:'i2',name:'Potion',price:10,stock:9000}
    const api=vm.runInNewContext(code+`
      npcShop=fn=>fn(cat=>cat==='bolas'?[ball]:[potion],()=>300)
      ;({supplyAction,supplyTick})`,{Date:class extends Date{static now(){return now}},ball,potion,paused:false,busy:false,armed:false,norm:s=>s.toLowerCase(),find:(s,c)=>c?(s.includes('input')?input:button):null,Event:class{},log:()=>{}})
    const q=api.supplyAction('supplyRead')
    assert.equal(orders,0)
    api.supplyAction('supplyOn',{quoteAt:q.at,item:'i2',limit:300,reserve:100})
    if(i===0)ball.price++
    if(i===1)api.supplyAction('supplyOff')
    if(i===2)now+=43200001
    api.supplyTick()
    now+=60001
    api.supplyTick()
    assert.equal(orders,i===3?1:0)
    assert.equal(api.supplyAction('supplyStatus').on,false)
  }
})
