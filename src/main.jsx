import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register(`/sw.js?build=${__APP_RELEASE__}`, { updateViaCache: 'none' })
      const check = () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}) }
      document.addEventListener('visibilitychange', check)
      await registration.update()
    } catch (error) { console.error('Service worker kaydedilemedi:', error) }
  })
}
