import React from 'react'
import Logo from './Logo'

export const Field = ({ label, ...props }) => (
    <label className='block mb-3'>
        <span className='block text-sm font-medium mb-1'>{label}</span>
        <input {...props} className='bg-slate-100 rounded-lg px-4 py-2 w-full text-base border border-transparent focus:border-sky-500 outline-none' />
    </label>
)

export const ErrorText = ({ children }) => (children ? <p className='text-red-600 text-sm mb-3'>{children}</p> : null)

export const SubmitButton = ({ loading, children, loadingText }) => (
    <button disabled={loading} className='bg-sky-600 text-white font-semibold mb-3 rounded-lg px-4 py-2 w-full text-lg disabled:opacity-60'>
        {loading ? loadingText : children}
    </button>
)

const AuthLayout = ({ title, subtitle, children, footer }) => (
    <div className='min-h-screen flex flex-col justify-between bg-white p-6 max-w-md mx-auto'>
        <div>
            <Logo className='text-3xl mb-6' />
            <h1 className='text-2xl font-bold'>{title}</h1>
            {subtitle && <p className='text-sm text-gray-600 mb-5'>{subtitle}</p>}
            {children}
        </div>
        <div className='text-sm text-gray-700 pt-6'>{footer}</div>
    </div>
)

export default AuthLayout
