import React from 'react'

export const STEPS = [ 'Searching', 'Booked', 'On the way', 'In ride', 'Done' ]

// progress of a ride; `current` is the index of the active step, everything before it is done
const StatusSteps = ({ current = 0 }) => (
    <div className='flex items-start justify-between mb-5'>
        {STEPS.map((label, i) => {
            const done = i < current || current === STEPS.length - 1
            const active = i === current && !done
            return (
                <div key={label} className='flex-1 flex flex-col items-center relative'>
                    {i > 0 && <div className={`absolute top-3 right-1/2 w-full h-0.5 ${i <= current ? 'bg-green-600' : 'bg-gray-200'}`}></div>}
                    <div className={`relative z-[1] h-6 w-6 rounded-full flex items-center justify-center text-xs text-white
                        ${done ? 'bg-green-600' : active ? 'bg-black animate-pulse' : 'bg-gray-300'}`}>
                        {done ? <i className='ri-check-line'></i> : i + 1}
                    </div>
                    <span className={`text-[11px] mt-1 text-center ${active || done ? 'font-semibold' : 'text-gray-500'}`}>{label}</span>
                </div>
            )
        })}
    </div>
)

export default StatusSteps
