import React, { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { PlumberDataContext } from '../context/PlumberContext'
import AuthLayout, { ErrorText, Field, SubmitButton } from '../components/AuthLayout'
import { API, errorMessage, setToken } from '../utils/auth'

const FileField = ({ label, hint, onChange, file }) => (
    <label className='block mb-3'>
        <span className='block text-sm font-medium mb-1'>{label}</span>
        <input type='file' accept='image/jpeg,image/png,image/webp,application/pdf' aria-label={label}
            onChange={(e) => onChange(e.target.files?.[ 0 ] || null)}
            className='block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-sky-100 file:px-3 file:py-2 file:text-sky-800' />
        <span className='text-xs text-gray-500'>{file ? file.name : hint}</span>
    </label>
)

const PlumberSignup = () => {
    const [ f, setF ] = useState({ firstname: '', lastname: '', email: '', phone: '', password: '', idNumber: '', licenseNumber: '', experienceYears: '' })
    const [ idDocument, setIdDocument ] = useState(null)
    const [ tradeProof, setTradeProof ] = useState(null)
    const [ error, setError ] = useState('')
    const [ loading, setLoading ] = useState(false)
    const { setPlumber } = useContext(PlumberDataContext)
    const navigate = useNavigate()
    const set = (k) => (e) => setF({ ...f, [ k ]: e.target.value })

    const submit = async (e) => {
        e.preventDefault()
        setError('')
        if (!idDocument || !tradeProof) { setError('Upload both your ID document and your trade proof'); return }
        setLoading(true)
        try {
            const form = new FormData()
            Object.entries(f).forEach(([ k, v ]) => form.append(k, v))
            form.append('idDocument', idDocument)
            form.append('tradeProof', tradeProof)
            const r = await axios.post(`${API}/plumbers/register`, form)
            setPlumber(r.data.plumber)
            setToken('plumber', r.data.token)
            navigate('/plumber-home')
        } catch (err) {
            setError(errorMessage(err, 'Sign up failed'))
            setLoading(false)
        }
    }

    return (
        <AuthLayout title='Join as a plumber' subtitle='We verify every plumber before they can take jobs. An admin reviews your documents after you apply.'
            footer={<>Already approved? <Link to='/plumber-login' className='text-sky-700 font-medium'>Login</Link></>}>
            <form onSubmit={submit}>
                <div className='flex gap-3'>
                    <Field label='First name' required placeholder='First name' value={f.firstname} onChange={set('firstname')} />
                    <Field label='Last name' required placeholder='Last name' value={f.lastname} onChange={set('lastname')} />
                </div>
                <Field label='Email' required type='email' placeholder='email@example.com' value={f.email} onChange={set('email')} />
                <Field label='Mobile number' required placeholder='10-digit mobile' inputMode='numeric' value={f.phone}
                    onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} />
                <Field label='Password' required type='password' placeholder='password' value={f.password} onChange={set('password')} />
                <Field label='ID number (Aadhaar / driving licence)' required placeholder='ID number' value={f.idNumber} onChange={set('idNumber')} />
                <Field label='Trade certificate / registration no. (optional)' placeholder='e.g. ITI certificate number' value={f.licenseNumber} onChange={set('licenseNumber')} />
                <Field label='Years of experience' required type='number' min='0' max='60' placeholder='Years of experience' value={f.experienceYears} onChange={set('experienceYears')} />
                <FileField label='ID document' hint='Photo or PDF of your ID, max 5 MB' file={idDocument} onChange={setIdDocument} />
                <FileField label='Trade proof' hint='Certificate, ITI card or a photo of past work, max 5 MB' file={tradeProof} onChange={setTradeProof} />
                <ErrorText>{error}</ErrorText>
                <SubmitButton loading={loading} loadingText='Submitting...'>Submit for verification</SubmitButton>
            </form>
        </AuthLayout>
    )
}

export default PlumberSignup
