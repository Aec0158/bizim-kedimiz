import {startAppUpdates} from './appUpdates.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import './mobile-ui.css'
import './cozy-game.css'

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)

if(import.meta.env.PROD)startAppUpdates()
