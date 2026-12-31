import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Footer from './components/Footer'
import Header from './components/Header'
import MobileBar from './components/MobileBar'
import About from './pages/About'
import Gallery from './pages/Gallery'
import Home from './pages/Home'
import Menu from './pages/Menu'
import NotFound from './pages/NotFound'
import Reserve from './pages/Reserve'
import Visit from './pages/Visit'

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
          <Route index element={<Home />} />
          <Route path="menu" element={<Menu />} />
          <Route path="about" element={<About />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="reserve" element={<Reserve />} />
          <Route path="visit" element={<Visit />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {pathname !== '/reserve' && <MobileBar />}
    </>
  )
}
