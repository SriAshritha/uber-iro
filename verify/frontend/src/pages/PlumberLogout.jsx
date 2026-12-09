import React, { useEffect } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { API, authHeaders, clearToken } from '../utils/auth'

const PlumberLogout = () => {
    const navigate = useNavigate()

    useEffect(() => {
        axios.get(`${API}/plumbers/logout`, { headers: authHeaders('plumber') })
            .catch(() => { /* token already invalid: log out locally anyway */ })
            .finally(() => {
                clearToken('plumber')
                navigate('/plumber-login')
            })
    }, [])

    return <div className='p-6'>Logging out...</div>
}

export default PlumberLogout
