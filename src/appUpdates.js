const APP_PAGE = /^\/(?:index\.html|app-[a-zA-Z0-9-]+\.html)?$/
const UPDATE_TAG = 'app-release'

export function appReleaseUrl(release, href) {
  const url = new URL(href)
  const entry = `/app-${release}.html`
  if (!APP_PAGE.test(url.pathname) || url.pathname === entry) return null
  url.pathname = entry
  return url.href
}

export function startAppUpdates() {
  if (!('serviceWorker' in navigator)) return
  const url = appReleaseUrl(__APP_RELEASE__, location.href)
  // Keep this revision's lazy-loaded code available while the tab is still open.
  if (url) history.replaceState(history.state, '', url)

  let registration
  let checking = false
  async function check() {
    if (!registration || checking || !navigator.onLine) return
    checking = true
    try { await registration.update() } catch { /* Retry on the next check. */ }
    finally { checking = false }
  }

  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  window.addEventListener('pageshow', check)

  async function register() {
    try {
      registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      if (registration.active) void check()
      setInterval(check, 30000)
      const active = await navigator.serviceWorker.ready
      if (active.periodicSync && (await navigator.permissions.query({ name: 'periodic-background-sync' })).state === 'granted') {
        await active.periodicSync.register(UPDATE_TAG, { minInterval: 6 * 60 * 60 * 1000 })
      }
    } catch { /* The game also works on platforms where background sync is unavailable. */ }
  }

  if (document.readyState === 'complete') void register()
  else window.addEventListener('load', register, { once: true })
}
