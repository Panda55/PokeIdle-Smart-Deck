// Run only on the billing host, with a verified support ticket.
'use strict'
const {DatabaseSync}=require('node:sqlite')
function transfer(db,subscription,newId){
  if(!/^sub_[a-zA-Z0-9]+$/.test(subscription)||!/^[a-f0-9]{64}$/.test(newId))throw Error('Identificadores inválidos')
  db.exec('BEGIN IMMEDIATE')
  try{
    const row=db.prepare('SELECT device FROM accounts WHERE subscription=?').get(subscription)
    if(!row||row.device===newId||db.prepare('SELECT device FROM accounts WHERE device=?').get(newId))throw Error('Origem não encontrada ou instalação já usada')
    db.prepare('UPDATE accounts SET device=?,previous_device=COALESCE(previous_device,?) WHERE subscription=?').run(newId,row.device,subscription)
    db.prepare('INSERT OR IGNORE INTO revoked(device) VALUES(?)').run(row.device)
    db.prepare('DELETE FROM revoked WHERE device=?').run(newId)
    db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
}
if(require.main===module){
  if(!process.env.DB_PATH)throw Error('Defina DB_PATH')
  const db=new DatabaseSync(process.env.DB_PATH,{readOnly:false})
  try{transfer(db,process.argv[2],process.argv[3]);console.log('Assinatura transferida.')}finally{db.close()}
}
module.exports={transfer}
