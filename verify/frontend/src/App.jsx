import React from 'react'
import { Route, Routes } from 'react-router-dom'
import Start from './pages/Start'
import UserLogin from './pages/UserLogin'
import UserSignup from './pages/UserSignup'
import UserProtectWrapper from './pages/UserProtectWrapper'
import UserLogout from './pages/UserLogout'
import Home from './pages/Home'
import JobTracking from './pages/JobTracking'
import PlumberLogin from './pages/PlumberLogin'
import PlumberSignup from './pages/PlumberSignup'
import PlumberProtectWrapper from './pages/PlumberProtectWrapper'
import PlumberLogout from './pages/PlumberLogout'
import PlumberHome from './pages/PlumberHome'
import PlumberJob from './pages/PlumberJob'
import AdminLogin from './pages/AdminLogin'
import AdminHome from './pages/AdminHome'

const App = () => (
  <Routes>
    <Route path='/' element={<Start />} />
    <Route path='/login' element={<UserLogin />} />
    <Route path='/signup' element={<UserSignup />} />
    <Route path='/home' element={<UserProtectWrapper><Home /></UserProtectWrapper>} />
    <Route path='/job/:id' element={<UserProtectWrapper><JobTracking /></UserProtectWrapper>} />
    <Route path='/user/logout' element={<UserProtectWrapper><UserLogout /></UserProtectWrapper>} />

    <Route path='/plumber-login' element={<PlumberLogin />} />
    <Route path='/plumber-signup' element={<PlumberSignup />} />
    <Route path='/plumber-home' element={<PlumberProtectWrapper><PlumberHome /></PlumberProtectWrapper>} />
    <Route path='/plumber-job/:id' element={<PlumberProtectWrapper><PlumberJob /></PlumberProtectWrapper>} />
    <Route path='/plumber/logout' element={<PlumberProtectWrapper><PlumberLogout /></PlumberProtectWrapper>} />

    <Route path='/admin-login' element={<AdminLogin />} />
    <Route path='/admin' element={<AdminHome />} />
  </Routes>
)

export default App
