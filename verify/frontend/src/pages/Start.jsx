import React from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

const Start = () => (
    <div className='min-h-screen bg-gradient-to-b from-sky-900 via-slate-900 to-black text-white flex flex-col justify-between p-6 max-w-md mx-auto'>
        <Logo dark className='text-4xl' />
        <div>
            <h1 className='text-4xl font-extrabold leading-tight mb-3'>Leaks fixed.<br />Prices fair.</h1>
            <ul className='space-y-3 text-sky-100 mb-8'>
                <li><i className='ri-file-list-3-line mr-2'></i>Describe the problem, get the likely cause and a clear base price</li>
                <li><i className='ri-shield-check-line mr-2'></i>Only ID-verified plumbers, nearby and tracked live</li>
                <li><i className='ri-price-tag-3-line mr-2'></i>The price you see is the price you pay</li>
            </ul>
            <Link to='/login' className='flex items-center justify-center w-full bg-sky-500 text-white py-3 rounded-lg font-semibold text-lg'>Get a plumber</Link>
            <Link to='/plumber-login' className='flex items-center justify-center w-full mt-3 border border-sky-400 text-sky-100 py-3 rounded-lg font-semibold'>I am a plumber</Link>
        </div>
        <p className='text-xs text-sky-300 text-center pt-6'>LeakLens - fix it fair</p>
    </div>
)

export default Start
