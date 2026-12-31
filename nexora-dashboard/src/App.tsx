import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Header from './components/Header'
import Notice from './components/Notice'
import Analytics from './pages/Analytics'
import Customers from './pages/Customers'
import NotFound from './pages/NotFound'
import Notifications from './pages/Notifications'
import Overview from './pages/Overview'
import Projects from './pages/Projects'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Team from './pages/Team'

export default function App() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <>
      <button className="skip" onClick={() => main.current?.focus()}>Skip to content</button>
      <Header />
      <main ref={main} tabIndex={-1}>
        <Routes>
          <Route index element={<Overview />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="reports" element={<Reports />} />
          <Route path="customers" element={<Customers />} />
          <Route path="projects" element={<Projects />} />
          <Route path="team" element={<Team />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="foot">Nexora is a concept project by MARYAM. Every company, person and figure is invented, and your changes stay in this browser.</footer>
      <Notice />
    </>
  )
}
