import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import DashboardSectionBoundary from './DashboardSectionBoundary'
import './styles.css'
import './immersive.css'
import './visual-atmosphere.css'
import './three-dimensional.css'
import './premium-motion.css'
import { installRivantoqMotion } from './motion-director'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`, {
      scope: import.meta.env.BASE_URL,
    }).catch(error => {
      console.warn('Rivantoq offline shell could not be registered.', error)
    })
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><DashboardSectionBoundary title="Rivantoq application"><App /></DashboardSectionBoundary></React.StrictMode>,
)

if (typeof window !== 'undefined') {
  window.addEventListener('load', () => installRivantoqMotion(), { once: true })
}
