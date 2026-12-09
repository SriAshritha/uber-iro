import React, { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { UserDataContext } from '../context/UserContext'
import AuthLayout, { ErrorText, Field, SubmitButton } from '../components/AuthLayout'
import { API, errorMessage, setToken } from '../utils/auth'

const UserLogin = () => {
    const [ email, setEmail ] = useState('')
    const [ password, setPassword ] = useState('')
    const [ error, setError ] = useState('')
    const [ loading, setLoading ] = useState(false)
    const { setUser } = useContext(UserDataContext)
    const navigate = useNavigate()

    const submit = async (e) => {
        e.preventDefault()
        setError(''); setLoading(true)
        try {
            const r = await axios.post(`${API}/users/login`, { email, password })
            setUser(r.data.user)
            setToken('user', r.data.token)
            navigate('/home')
        } catch (err) {
            setError(errorMessage(err, 'Login failed'))
            setLoading(false)
        }
    }

    return (
        <AuthLayout title='Welcome back' subtitle='Log in to book a verified plumber.'
            footer={<>New here? <Link to='/signup' className='text-sky-700 font-medium'>Create an account</Link><br />
                Are you a plumber? <Link to='/plumber-login' className='text-sky-700 font-medium'>Plumber login</Link></>}>
            <form onSubmit={submit}>
                <Field label='Email' required type='email' placeholder='email@example.com' value={email} onChange={(e) => setEmail(e.target.value)} />
                <Field label='Password' required type='password' placeholder='password' value={password} onChange={(e) => setPassword(e.target.value)} />
                <ErrorText>{error}</ErrorText>
                <SubmitButton loading={loading} loadingText='Logging in...'>Login</SubmitButton>
            </form>
        </AuthLayout>
    )
}

export default UserLogin
