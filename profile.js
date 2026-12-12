'use strict'

// Flush only Electron-managed storage. Never inspect or extend login data.
async function flushProfiles(sessions) {
  const results = await Promise.allSettled([...new Set(sessions)].map(async session => {
    session.flushStorageData()
    await session.cookies.flushStore()
  }))
  if (results.some(r => r.status === 'rejected')) throw Error('Falha ao salvar o perfil')
}

function shutdownOnce(save, finish, onError) {
  let pending
  return () => {
    if (!pending) pending = Promise.resolve().then(save).then(finish).catch(error => {
      pending = null
      onError(error)
    })
    return pending
  }
}

module.exports = {flushProfiles, shutdownOnce}
