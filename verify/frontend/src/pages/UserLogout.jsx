import React, { useEffect } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { API, authHeaders, clearToken } from '../utils/auth'

export const UserLogout = () => {
    const navigate = useNavigate()

    useEffect(() => {
        axios.get(`${API}/users/logout`, { headers: authHeaders('user') })
            .catch(() => { /* token already invalid: log out locally anyway */ })
            .finally(() => {
                clearToken('user')
                navigate('/login')
            })
    }, [])

    return <div className='p-6'>Logging out...</div>
}

export default UserLogout
