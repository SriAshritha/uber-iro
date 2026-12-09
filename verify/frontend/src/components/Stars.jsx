import React from 'react'

// read-only (value) or interactive (onChange) 1-5 stars
const Stars = ({ value = 0, onChange, size = 'text-xl' }) => (
    <span className={`inline-flex ${size}`}>
        {[ 1, 2, 3, 4, 5 ].map((n) => (
            <button type='button' key={n} aria-label={`${n} star${n > 1 ? 's' : ''}`} disabled={!onChange}
                onClick={() => onChange && onChange(n)}
                className={n <= Math.round(value) ? 'text-amber-400' : 'text-gray-300'}>
                <i className='ri-star-fill'></i>
            </button>
        ))}
    </span>
)

export default Stars
