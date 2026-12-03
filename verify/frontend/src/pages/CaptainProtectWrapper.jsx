import React, { useContext, useEffect, useState } from 'react'
import { CaptainDataContext } from '../context/CapatainContext'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API, authHeaders, clearToken, getToken } from '../utils/auth'

const CaptainProtectWrapper = ({ children }) => {
    const token = getToken('captain')
    const navigate = useNavigate()
    const { setCaptain } = useContext(CaptainDataContext)
    const [ isLoading, setIsLoading ] = useState(true)

    useEffect(() => {
        if (!token) {
            navigate('/captain-login')
            return
        }

        axios.get(`${API}/captains/profile`, { headers: authHeaders('captain') })
            .then((response) => {
                setCaptain(response.data.captain)
                setIsLoading(false)
            })
            .catch((err) => {
                console.log(err)
                clearToken('captain')
                navigate('/captain-login')
            })
    }, [ token ])

    if (isLoading) {
        return <div className='p-6'>Loading...</div>
    }

    return <>{children}</>
}

export default CaptainProtectWrapper
