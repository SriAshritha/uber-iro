import React from 'react'

// shown when a booking could not be made or was cancelled
const Unavailable = ({ title = 'No plumber available', message, onRetry, onClose, busy }) => (
    <div>
        <div className='flex flex-col items-center text-center'>
            <div className='h-16 w-16 rounded-full bg-red-100 flex items-center justify-center mb-3'>
                <i className='ri-close-circle-line text-4xl text-red-600'></i>
            </div>
            <h3 className='text-2xl font-semibold mb-2'>{title}</h3>
            <p className='text-gray-700 mb-6'>{message}</p>
        </div>
        {onRetry && <button disabled={busy} onClick={onRetry} className='w-full bg-slate-900 text-white font-semibold p-2 rounded-lg disabled:opacity-60'>{busy ? 'Booking...' : 'Try again'}</button>}
        <button onClick={onClose} className='w-full mt-2 bg-gray-200 text-gray-800 font-semibold p-2 rounded-lg'>Back</button>
    </div>
)

export default Unavailable
