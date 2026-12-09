import React, { useContext, useEffect, useState } from 'react'
import { PlumberDataContext } from '../context/PlumberContext'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API, authHeaders, clearToken, getToken } from '../utils/auth'

const PlumberProtectWrapper = ({ children }) => {
    const token = getToken('plumber')
    const navigate = useNavigate()
    const { setPlumber } = useContext(PlumberDataContext)
    const [ isLoading, setIsLoading ] = useState(true)

    useEffect(() => {
        if (!token) {
            navigate('/plumber-login')
            return
        }
        axios.get(`${API}/plumbers/profile`, { headers: authHeaders('plumber') })
            .then((response) => {
                setPlumber(response.data.plumber)
                setIsLoading(false)
            })
            .catch(() => {
                clearToken('plumber')
                navigate('/plumber-login')
            })
    }, [ token ])

    if (isLoading) return <div className='p-6'>Loading...</div>
    return <>{children}</>
}

export default PlumberProtectWrapper
