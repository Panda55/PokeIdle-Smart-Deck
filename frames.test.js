const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const source=fs.readFileSync('bot.js','utf8')
const start=source.indexOf('function installDeckFrames(')
const end=source.indexOf('\ninstallDeckFrames(host)',start)
function account(){
  let time=0,id=0,count=0,requests=0
  const timers=new Map()
  const callbacks=new Map(),events={},host={dataset:{}}
  const window={
    addEventListener:(key,fn)=>events[key]=fn,
    requestAnimationFrame(fn){requests++;callbacks.set(++id,fn);return id},
    cancelAnimationFrame(key){callbacks.delete(key)}
  }
  const nativeCancel=window.cancelAnimationFrame
  vm.runInNewContext(source.slice(start,end)+'\ninstallDeckFrames(host)',{window,host,
    setTimeout(fn,ms){timers.set(++id,{fn,at:time+ms});return id},
    clearTimeout(key){timers.delete(key)},performance:{now:()=>time}})
  function advance(ms,hz=60){
    const before=count,origin=time
    for(let frame=1;frame<=Math.round(ms*hz/1000);frame++){
      time=origin+frame*1000/hz
      for(const [key,t] of timers)if(t.at<=time){timers.delete(key);t.fn()}
      for(const [key,fn] of [...callbacks])if(callbacks.delete(key))fn(time)
    }
    return count-before
  }
  function animate(){count++;window.requestAnimationFrame(animate)}
  window.requestAnimationFrame(animate)
  return {requests:()=>requests,window,nativeCancel,advance,events,rate:host.setDeckRate,sleep:()=>{time+=60000}}
}
test('grid pacing stays near target on 60, 75 and 144 Hz displays',()=>{
  for(const hz of [60,75,144])for(const fps of [30,20,15,10,5]){
    const a=account()
    a.rate(fps)
    const actual=a.advance(4000,hz)
    assert.ok(Math.abs(actual-fps*4)<=2,JSON.stringify({hz,fps,actual}))
  }
})
test('four accounts switch focus, resume and cancel queued work independently',()=>{
  const group=Array.from({length:4},account)
  for(let cycle=0;cycle<20;cycle++){
    group.forEach((a,i)=>{
      a.rate(30)
      a.advance(1000)
      a.events.pointermove?.()
      a.rate(i===cycle%4?0:15)
      const frames=a.advance(1000)
      assert.ok(Math.abs(frames-(i===cycle%4?60:15))<=1,String(frames))
      a.sleep()
      a.rate(20)
      assert.ok(Math.abs(a.advance(1000)-20)<=1)
      let ran=false
      const key=a.window.requestAnimationFrame(()=>{ran=true})
      a.rate(0)
      a.window.cancelAnimationFrame(key)
      a.advance(100)
      assert.equal(ran,false)
      assert.equal(a.window.cancelAnimationFrame,a.nativeCancel)
    })
  }
})
test('night mode limits hidden accounts despite pointer activity and resumes without backlog',()=>{
  const a=account()
  a.rate(10)
  a.advance(1000)
  a.events.pointermove?.()
  a.rate(5)
  a.events.pointermove?.()
  assert.equal(a.advance(2000),10)
  a.sleep()
  assert.equal(a.advance(2000),10)
  a.rate(30)
  assert.equal(a.advance(1000),30)
})
test('reattach a detached controller without starting a second timer',()=>{
  class HTMLElement {}
  const host=new HTMLElement()
  const document={getElementById:()=>null,documentElement:{append(el){assert.equal(el,host);el.isConnected=true}}}
  host.ownerDocument=document
  const window={[Symbol.for('smartdeck.controller.v1')]:host}
  vm.runInNewContext(source,{window,document,HTMLElement})
  assert.equal(host.isConnected,true)
})

test('four minimized views avoid polling each refresh and restore immediately',()=>{
  for(let i=0;i<4;i++){
    const a=account()
    a.rate(5)
    a.advance(1000)
    assert.equal(a.advance(60000),300)
    assert.ok(a.requests()<950)
    a.rate(0)
    assert.equal(a.advance(100),6)
  }
})

test('ultra background uses two FPS and releases queued frames on focus',()=>{
  for(let i=0;i<4;i++){
    const a=account()
    a.rate(2)
    a.advance(1000)
    a.events.pointermove?.()
    assert.equal(a.advance(60000),120)
    a.rate(20)
    assert.equal(a.advance(1000),20)
  }
})
test('account metrics exclude shared renderers and retain GPU process totals',()=>{
  const s=fs.readFileSync('main.js','utf8')
  const read=vm.runInNewContext(s.slice(s.indexOf('function readUsage('),s.indexOf('const usageHistory'))+'\nreadUsage')
  const data=read([1,2,3].map(pid=>({pid,type:pid===3?'GPU':'Tab',cpu:{percentCPUUsage:2},memory:{workingSetSize:2048}})),[1,2,2,0])
  assert.equal(data.total.ram,6)
  assert.equal(data.graphics.cpu,2)
  assert.equal(data.accounts[0].ram,2)
  assert.equal(data.accounts.filter(Boolean).length,1)
})


test('continuous input respects focus and hidden budgets on four accounts',()=>{
  const main=fs.readFileSync('main.js','utf8')
  for(const hz of [60,75,120,144,165,240,360]){
    for(const [mode,focused,hidden] of [['balanced',30,10],['eco',20,5],['night',30,5],['ultra',20,2],['low2',10,2],['original',hz,hz]]){
      const ctx={page:'game',focus:2,win:{isMinimized:()=>false,isVisible:()=>true},prefs:{visual:{performance:mode}},trusted:()=>true}
      vm.runInNewContext(main.slice(main.indexOf('const rateCache='),main.indexOf('let resizeTask')),ctx)
      for(let i=0;i<4;i++){
        const a=account()
        const wc={isDestroyed:()=>false,getURL:()=>'',isLoadingMainFrame:()=>false,executeJavaScript:async code=>vm.runInNewContext(code,{document:{getElementById:()=>({setDeckRate:a.rate})}})}
        ctx.syncRate({webContents:wc},i)
        a.advance(1000,hz)
        let count=0
        for(let s=0;s<6;s++){
          for(const key of ['pointermove','pointerdown','wheel','keydown'])a.events[key]?.()
          count+=a.advance(1000,hz)
        }
        assert.ok(Math.abs(count-6*(i===2?focused:hidden))<=1,JSON.stringify({mode,hz,i,count}))
      }
    }
  }
})

test('four accounts only parse changed log rows, without repeating XP',()=>{
  const {battleRewards,rewardDelta,xpWindow}=require('./strategy')
  for(let i=0;i<4;i++){
    let reads=0,notify
    const node={childNodes:[]}
    for(let n=0;n<200;n++)node.childNodes.push({parentNode:node,textContent:'—'})
    const context={document:{getElementById:()=>node},current:()=>String(i),playerInfo:()=>({name:'demo'}),
      MutationObserver:class{constructor(fn){notify=fn}observe(){}},xpWindow,rewardDelta,
      battleRewards:text=>{reads++;return battleRewards(text)}}
    const totals=vm.runInNewContext(source.slice(source.indexOf('let meter,observer'),source.indexOf('function sample()'))+'\nmeasure();sessionTotals',context)
    const row=node.childNodes[42]
    row.textContent='Alvo derrotado! +100 XP treinador, +120 XP Pokémon'
    for(let j=0;j<50;j++)notify([{target:{parentNode:row},addedNodes:[],removedNodes:[]}])
    assert.equal(reads,250)
    assert.equal(totals.sessionKills,1)
    assert.equal(totals.sessionXP,120)
  }
})
test('minimum grid sustains two frames per second during continuous input',()=>{
  for(const hz of [60,75,120,144,165,240,360]){
    for(const rate of [2,5]){
      const a=account()
      a.rate(rate)
      a.advance(1000,hz)
      const before=a.requests()
      assert.ok(Math.abs(a.advance(10000,hz)-10*rate)<=1)
      assert.ok(a.requests()-before<=rate*24)
    }
  }
})

test('adaptive grid rejects spikes, preserves focus and ignores minimized pressure',()=>{
 const main=fs.readFileSync('main.js','utf8')
 const fn=main.slice(main.indexOf('function makeGovernor()'),main.indexOf('const usageHistory'))
 const code=main.slice(main.indexOf('const rateCache='),main.indexOf('let resizeTask'))
 const ctx={page:'game',focus:-1,win:{isMinimized:()=>false,isVisible:()=>true},prefs:{visual:{performance:'adaptive'}},trusted:()=>true}
 vm.runInNewContext(fn+code+';this.control=governor',ctx)
 const g=ctx.control
 function rates(){
   const rates=[]
   for(let i=0;i<4;i++){
     const wc={isDestroyed:()=>false,getURL:()=>'',isLoadingMainFrame:()=>false,executeJavaScript:async code=>vm.runInNewContext(code,{document:{getElementById:()=>({setDeckRate:n=>rates.push(n)})}})}
     ctx.syncRate({webContents:wc},i)
   }
   return rates
 }
 assert.deepEqual(rates(),[5,5,5,5])
 for(const n of [30,10,25])assert.equal(g.sample(n),false)
 g.reset()
 assert.equal(g.sample(25),false)
 assert.equal(g.sample(25),true)
 assert.deepEqual(rates(),[2,2,2,2])
 for(let i=0;i<12;i++)g.sample(5)
 assert.deepEqual(rates(),[20,20,20,20])
 ctx.focus=1
 assert.deepEqual(rates(),[2,30,2,2])
 ctx.win.isMinimized=()=>true
 assert.deepEqual(rates(),[2,2,2,2])
 ctx.win.isMinimized=()=>false
 ctx.prefs.visual.performance='ultra'
 assert.deepEqual(rates(),[2,20,2,2])
})
test('rotating logs keep identical rewards, ignore duplicate redraws and skip unchanged siblings',()=>{
 const {battleRewards,rewardDelta,xpWindow}=require('./strategy')
 let reads=0,notify
 const node={childNodes:[]}
 const row=()=>({parentNode:node,textContent:'Alvo derrotado! +100 XP treinador, +120 XP Pokémon'})
 node.childNodes=Array.from({length:200},row)
 const context={document:{getElementById:()=>node},current:()=>'map',playerInfo:()=>({name:'demo'}),
   MutationObserver:class{constructor(fn){notify=fn}observe(){}},xpWindow,rewardDelta,
   battleRewards:text=>{reads++;return battleRewards(text)}}
 const totals=vm.runInNewContext(source.slice(source.indexOf('let meter,observer'),source.indexOf('function sample()'))+'\nmeasure();sessionTotals',context)
 for(let i=0;i<1000;i++){
   const old=node.childNodes.pop();old.parentNode=null
   const added=row();node.childNodes.unshift(added)
   notify([{target:node,removedNodes:[old],addedNodes:[],previousSibling:node.childNodes.at(-1)},
     {target:node,removedNodes:[],addedNodes:[added],nextSibling:node.childNodes[1]}])
 }
 assert.equal(reads,1200)
 const old=node.childNodes
 for(const n of old)n.parentNode=null
 node.childNodes=Array.from({length:200},row)
 notify([{target:node,removedNodes:old,addedNodes:node.childNodes}])
 assert.equal(totals.sessionKills,1000)
 assert.equal(totals.sessionXP,120000)
})
