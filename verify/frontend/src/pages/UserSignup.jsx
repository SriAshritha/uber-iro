import React, { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { UserDataContext } from '../context/UserContext'
import AuthLayout, { ErrorText, Field, SubmitButton } from '../components/AuthLayout'
import { API, errorMessage, setToken } from '../utils/auth'

const UserSignup = () => {
    const [ firstName, setFirstName ] = useState('')
    const [ lastName, setLastName ] = useState('')
    const [ email, setEmail ] = useState('')
    const [ phone, setPhone ] = useState('')
    const [ password, setPassword ] = useState('')
    const [ error, setError ] = useState('')
    const [ loading, setLoading ] = useState(false)
    const { setUser } = useContext(UserDataContext)
    const navigate = useNavigate()

    const submit = async (e) => {
        e.preventDefault()
        setError(''); setLoading(true)
        try {
            const r = await axios.post(`${API}/users/register`, {
                fullname: { firstname: firstName, lastname: lastName }, email, phone: phone || undefined, password,
            })
            setUser(r.data.user)
            setToken('user', r.data.token)
            navigate('/home')
        } catch (err) {
            setError(errorMessage(err, 'Sign up failed'))
            setLoading(false)
        }
    }

    return (
        <AuthLayout title='Create your account' subtitle='Get a clear price and a verified plumber in minutes.'
            footer={<>Already have an account? <Link to='/login' className='text-sky-700 font-medium'>Login</Link></>}>
            <form onSubmit={submit}>
                <div className='flex gap-3'>
                    <Field label='First name' required placeholder='First name' value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                    <Field label='Last name' required placeholder='Last name' value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <Field label='Email' required type='email' placeholder='email@example.com' value={email} onChange={(e) => setEmail(e.target.value)} />
                <Field label='Mobile (so the plumber can call you)' placeholder='10-digit mobile' inputMode='numeric' value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
                <Field label='Password' required type='password' placeholder='password' value={password} onChange={(e) => setPassword(e.target.value)} />
                <ErrorText>{error}</ErrorText>
                <SubmitButton loading={loading} loadingText='Creating account...'>Create account</SubmitButton>
            </form>
        </AuthLayout>
    )
}

export default UserSignup
