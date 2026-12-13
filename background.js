'use strict'
function createBackgroundMode(power, contents) {
  let id
  const held=()=>id!==undefined && power.isStarted(id)
  function release(){
    if(held())power.stop(id)
    id=undefined
  }
  function apply(enabled){
    for(const wc of contents()){
      if(!wc.isDestroyed())wc.setBackgroundThrottling(!enabled)
    }
    if(!enabled)release()
    else if(!held())id=power.start('prevent-app-suspension')
    return {enabled,held:held()}
  }
  return {apply,release,held}
}
module.exports={createBackgroundMode}
