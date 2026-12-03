import React, { useContext, useEffect, useState } from 'react'
import { UserDataContext } from '../context/UserContext'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API, authHeaders, clearToken, getToken } from '../utils/auth'

const UserProtectWrapper = ({ children }) => {
    const token = getToken('user')
    const navigate = useNavigate()
    const { setUser } = useContext(UserDataContext)
    const [ isLoading, setIsLoading ] = useState(true)

    useEffect(() => {
        if (!token) {
            navigate('/login')
            return
        }

        axios.get(`${API}/users/profile`, { headers: authHeaders('user') })
            .then((response) => {
                setUser(response.data)
                setIsLoading(false)
            })
            .catch((err) => {
                console.log(err)
                clearToken('user')
                navigate('/login')
            })
    }, [ token ])

    if (isLoading) {
        return <div className='p-6'>Loading...</div>
    }

    return <>{children}</>
}

export default UserProtectWrapper
