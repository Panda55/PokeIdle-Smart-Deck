const {createServer}=require('./server.cjs')
const provider={
  plan:async()=>1000,
  start:async()=>({id:'mock',url:'https://checkout.stripe.com/synthetic'}),
  inspect:async()=>({state:'active',until:Date.now()+10000})
}
const service=createServer({file:'/data/fixture.db',provider,live:false,priceCents:1000})
service.listen(0,'127.0.0.1',async()=>{
  try{
    const req=async action=>(await fetch('http://127.0.0.1:'+service.address().port+'/api/'+action,{
      method:'POST',headers:{Authorization:'Bearer '+'c'.repeat(64),'X-Deck-Amount':'1000'}
    })).json()
    const assert=require('node:assert/strict')
    assert.equal((await req('status')).state,'inactive')
    assert.equal((await req('start')).state,'pending')
    assert.equal((await req('status')).state,'active')
  }finally{service.close()}
})
