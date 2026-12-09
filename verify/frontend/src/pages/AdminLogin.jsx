import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthLayout, { ErrorText, Field, SubmitButton } from '../components/AuthLayout'
import { API, errorMessage, setToken } from '../utils/auth'

const AdminLogin = () => {
    const [ email, setEmail ] = useState('')
    const [ password, setPassword ] = useState('')
    const [ error, setError ] = useState('')
    const [ loading, setLoading ] = useState(false)
    const navigate = useNavigate()

    const submit = async (e) => {
        e.preventDefault()
        setError(''); setLoading(true)
        try {
            const r = await axios.post(`${API}/admin/login`, { email, password })
            setToken('admin', r.data.token)
            navigate('/admin')
        } catch (err) {
            setError(errorMessage(err, 'Login failed'))
            setLoading(false)
        }
    }

    return (
        <AuthLayout title='LeakLens admin' subtitle='Verify plumbers and watch the marketplace.'
            footer={<Link to='/' className='text-sky-700 font-medium'>Back to the app</Link>}>
            <form onSubmit={submit}>
                <Field label='Admin email' required type='email' placeholder='admin email' value={email} onChange={(e) => setEmail(e.target.value)} />
                <Field label='Password' required type='password' placeholder='admin password' value={password} onChange={(e) => setPassword(e.target.value)} />
                <ErrorText>{error}</ErrorText>
                <SubmitButton loading={loading} loadingText='Logging in...'>Login</SubmitButton>
            </form>
        </AuthLayout>
    )
}

export default AdminLogin
