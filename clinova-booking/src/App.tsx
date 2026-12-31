import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import Footer from './components/Footer'
import Header from './components/Header'
import Admin from './pages/Admin'
import Appointment from './pages/Appointment'
import Appointments from './pages/Appointments'
import ChooseTime from './pages/ChooseTime'
import Details from './pages/Details'
import DoctorProfile from './pages/DoctorProfile'
import Doctors from './pages/Doctors'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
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
          <Route path="doctors" element={<Doctors />} />
          <Route path="doctors/:slug" element={<DoctorProfile />} />
          <Route path="book/:slug" element={<ChooseTime />} />
          <Route path="book/:slug/details" element={<Details />} />
          <Route path="appointments" element={<Appointments />} />
          <Route path="appointments/:id" element={<Appointment />} />
          <Route path="visit" element={<Visit />} />
          <Route path="admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
