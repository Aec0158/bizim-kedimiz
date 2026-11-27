import ErrorBoundary from './ErrorBoundary.jsx'
import {applyTheme,readTheme} from './themes.js'
import {startAppUpdates} from './appUpdates.js'
import {keepTypingFocus} from './typingFocus.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import StartupLoader from './StartupLoader.jsx'
import { IconContext } from '@phosphor-icons/react'
import './viewport.css'
import './chat.css'
import './live-games.css'
import './styles.css'
import './mobile-ui.css'
import './cozy-game.css'
import './themes.css'
import './home-ui.css'
import './app-ui.css'
import './home-minimal.css'
import './room-editor.css'

// Expo's SafeAreaView already excludes the system status/navigation bars.
if(navigator.userAgent.includes('BizimKedimizExpo'))document.documentElement.dataset.nativeInsets='true'
applyTheme(readTheme())
keepTypingFocus()

createRoot(document.getElementById('root')).render(<React.StrictMode><IconContext.Provider value={{weight: "regular"}}><ErrorBoundary><StartupLoader><App /></StartupLoader></ErrorBoundary></IconContext.Provider></React.StrictMode>)

if(import.meta.env.PROD)startAppUpdates()
