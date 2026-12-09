import React, { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { PlumberDataContext } from '../context/PlumberContext'
import AuthLayout, { ErrorText, Field, SubmitButton } from '../components/AuthLayout'
import { API, errorMessage, setToken } from '../utils/auth'

const PlumberLogin = () => {
    const [ email, setEmail ] = useState('')
    const [ password, setPassword ] = useState('')
    const [ error, setError ] = useState('')
    const [ loading, setLoading ] = useState(false)
    const { setPlumber } = useContext(PlumberDataContext)
    const navigate = useNavigate()

    const submit = async (e) => {
        e.preventDefault()
        setError(''); setLoading(true)
        try {
            const r = await axios.post(`${API}/plumbers/login`, { email, password })
            setPlumber(r.data.plumber)
            setToken('plumber', r.data.token)
            navigate('/plumber-home')
        } catch (err) {
            setError(errorMessage(err, 'Login failed'))
            setLoading(false)
        }
    }

    return (
        <AuthLayout title='Plumber login' subtitle='Get jobs near you and keep a fair share of every one.'
            footer={<>New plumber? <Link to='/plumber-signup' className='text-sky-700 font-medium'>Apply to join</Link><br />
                Need a plumber instead? <Link to='/login' className='text-sky-700 font-medium'>Customer login</Link></>}>
            <form onSubmit={submit}>
                <Field label='Email' required type='email' placeholder='email@example.com' value={email} onChange={(e) => setEmail(e.target.value)} />
                <Field label='Password' required type='password' placeholder='password' value={password} onChange={(e) => setPassword(e.target.value)} />
                <ErrorText>{error}</ErrorText>
                <SubmitButton loading={loading} loadingText='Logging in...'>Login</SubmitButton>
            </form>
        </AuthLayout>
    )
}

export default PlumberLogin
