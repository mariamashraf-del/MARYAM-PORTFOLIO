import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router'
import '@fontsource-variable/instrument-sans/wght.css'
import './global.css'
import App from './App'

const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Filters live in the URL, so URL updates must not lag behind the fields. */}
    <Router useTransitions={false}><App /></Router>
  </StrictMode>,
)
