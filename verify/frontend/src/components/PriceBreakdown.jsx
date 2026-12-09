import React from 'react'
import { inr } from '../utils/format'

// transparent price: base price + platform fee = what the customer pays
const PriceBreakdown = ({ lineItems, basePrice, customerFee, customerFeePct, total, rangeMin, rangeMax, paidWith }) => (
    <div className='rounded-xl border p-3'>
        {lineItems && lineItems.map((l) => (
            <div key={l.label} className='flex justify-between text-sm text-gray-700 py-0.5'><span>{l.label}</span><span>{inr(l.amount)}</span></div>
        ))}
        <div className={`flex justify-between font-semibold py-1 ${lineItems ? 'border-t mt-1 pt-2' : ''}`}><span>Base price</span><span>{inr(basePrice)}</span></div>
        <div className='flex justify-between text-sm text-gray-700 py-0.5'><span>Platform fee{customerFeePct ? ` (${customerFeePct}%)` : ''}</span><span>{inr(customerFee)}</span></div>
        <div className='flex justify-between text-lg font-bold border-t mt-1 pt-2'><span>{paidWith ? 'Total paid' : 'You pay'}</span><span>{inr(total)}</span></div>
        {rangeMin != null && <p className='text-xs text-gray-500 mt-1'>Typical range for this problem: {inr(rangeMin)} - {inr(rangeMax)}</p>}
        {paidWith && <p className='text-xs text-gray-500'>Paid via {paidWith}</p>}
    </div>
)

export default PriceBreakdown
