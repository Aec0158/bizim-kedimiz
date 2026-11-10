import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import './mobile-ui.css'
import './cozy-game.css'

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      const check = () => { if (document.visibilityState === 'visible' && !document.querySelector('.game-fullscreen,.editing-house')) registration.update().catch(() => {}) }
      document.addEventListener('visibilitychange', check)
      const timer=setInterval(check,30000)
      window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
      await registration.update()
    } catch (error) { console.error('Service worker kaydedilemedi:', error) }
  })
}
