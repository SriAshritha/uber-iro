import React, { useEffect } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { API, authHeaders, clearToken } from '../utils/auth'

export const CaptainLogout = () => {
    const navigate = useNavigate()

    useEffect(() => {
        axios.get(`${API}/captains/logout`, { headers: authHeaders('captain') })
            .catch(() => { /* token already invalid: log out locally anyway */ })
            .finally(() => {
                clearToken('captain')
                navigate('/captain-login')
            })
    }, [])

    return <div className='p-6'>Logging out...</div>
}

export default CaptainLogout
