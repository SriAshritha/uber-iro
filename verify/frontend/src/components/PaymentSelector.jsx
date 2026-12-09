import React from 'react'
import { PAYMENT_METHODS } from '../utils/format'

const PaymentSelector = ({ value, onChange }) => (
    <div>
        <h4 className='font-medium mb-2'>Payment method</h4>
        <div className='grid grid-cols-4 gap-2'>
            {Object.entries(PAYMENT_METHODS).map(([ key, m ]) => (
                <button type='button' key={key} onClick={() => onChange(key)}
                    className={`flex flex-col items-center gap-1 rounded-lg border-2 py-2 text-sm ${value === key ? 'border-sky-600 bg-sky-50 font-semibold' : 'border-gray-200'}`}>
                    <i className={`${m.icon} text-xl`}></i>{m.label}
                </button>
            ))}
        </div>
        <p className='text-xs text-gray-600 mt-2'>{PAYMENT_METHODS[ value ]?.hint}</p>
    </div>
)

export default PaymentSelector
