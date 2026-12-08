import React from 'react'

// shown when a ride could not be booked (nobody available, or the request failed)
const RideUnavailable = ({ title = 'No drivers available', message, onRetry, onClose }) => (
    <div>
        <div className='flex flex-col items-center text-center'>
            <div className='h-16 w-16 rounded-full bg-red-100 flex items-center justify-center mb-3'>
                <i className='ri-close-circle-line text-4xl text-red-600'></i>
            </div>
            <h3 className='text-2xl font-semibold mb-2'>{title}</h3>
            <p className='text-gray-700 mb-6'>{message}</p>
        </div>
        <button onClick={onRetry} className='w-full bg-black text-white font-semibold p-2 rounded-lg'>Try again</button>
        <button onClick={onClose} className='w-full mt-2 bg-gray-200 text-gray-800 font-semibold p-2 rounded-lg'>Back</button>
    </div>
)

export default RideUnavailable
