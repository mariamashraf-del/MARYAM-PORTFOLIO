import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Footer from './components/Footer'
import Header from './components/Header'
import AgentPage from './pages/AgentPage'
import Agents from './pages/Agents'
import Contact from './pages/Contact'
import Homepage from './pages/Homepage'
import HomeDetails from './pages/HomeDetails'
import Homes from './pages/Homes'
import NotFound from './pages/NotFound'
import Office from './pages/Office'
import OfficeHome from './pages/OfficeHome'
import Saved from './pages/Saved'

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
          <Route index element={<Homepage />} />
          <Route path="homes" element={<Homes />} />
          <Route path="homes/:id" element={<HomeDetails />} />
          <Route path="agents" element={<Agents />} />
          <Route path="agents/:id" element={<AgentPage />} />
          <Route path="saved" element={<Saved />} />
          <Route path="contact" element={<Contact />} />
          <Route path="office" element={<Office />} />
          <Route path="office/new" element={<OfficeHome />} />
          <Route path="office/:id" element={<OfficeHome />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
