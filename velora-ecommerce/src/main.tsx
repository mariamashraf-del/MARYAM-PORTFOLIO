import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router'
import '@fontsource/hedvig-letters-serif/400.css'
import '@fontsource-variable/figtree/wght.css'
import './global.css'
import App from './App'

const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Without this, URL updates run as low-priority transitions and the filter fields lag behind typing. */}
    <Router useTransitions={false}>
      <App />
    </Router>
  </StrictMode>,
)
