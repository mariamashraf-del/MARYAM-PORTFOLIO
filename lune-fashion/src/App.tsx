import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Header from './components/Header'
import Footer from './components/Footer'
import Home from './pages/Home'
import Collections from './pages/Collections'
import CollectionPage from './pages/CollectionPage'
import Pieces from './pages/Pieces'
import PiecePage from './pages/PiecePage'
import Story from './pages/Story'
import Editorial from './pages/Editorial'
import Contact from './pages/Contact'
import NotFound from './pages/NotFound'

export default function App() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)

  // On navigation: go to the top and hand focus to the new page for keyboard and screen-reader users.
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
          <Route path="collections" element={<Collections />} />
          <Route path="collections/:slug" element={<CollectionPage />} />
          <Route path="pieces" element={<Pieces />} />
          <Route path="pieces/:slug" element={<PiecePage />} />
          <Route path="story" element={<Story />} />
          <Route path="editorial" element={<Editorial />} />
          <Route path="contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
