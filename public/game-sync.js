async function syncGame() {
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
  if (registration.active) await registration.update()
  const worker = registration.installing || registration.waiting || registration.active
  if (!worker) throw new Error('Missing game worker')

  if (worker.state !== 'activated') {
    await new Promise((resolve, reject) => {
      function stateChanged() {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return
        worker.removeEventListener('statechange', stateChanged)
        if (worker.state === 'activated') resolve()
        else reject(new Error('Game update failed'))
      }
      worker.addEventListener('statechange', stateChanged)
      stateChanged()
    })
  }

  const channel = new MessageChannel()
  const ready = new Promise(resolve => { channel.port1.onmessage = event => resolve(event.data?.ready === true) })
  worker.postMessage({ type: 'CACHE_GAME_FILES' }, [channel.port2])
  document.documentElement.dataset.gameSync = (await ready) ? 'ready' : 'failed'
  channel.port1.close()
}

syncGame().catch(() => { document.documentElement.dataset.gameSync = 'failed' })
