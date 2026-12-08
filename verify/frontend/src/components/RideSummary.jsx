import React from 'react'

// pickup / destination / fare rows shared by the confirm, searching, waiting and riding panels
export const PAYMENT_METHODS = {
    cash: { label: 'Cash', icon: 'ri-money-rupee-circle-line', hint: 'Pay the captain at the end of the ride' },
    upi: { label: 'UPI', icon: 'ri-qr-code-line', hint: 'Pay the captain by UPI at the end of the ride' },
    card: { label: 'Card', icon: 'ri-bank-card-line', hint: 'Pay the captain by card at the end of the ride' },
    wallet: { label: 'Wallet', icon: 'ri-wallet-3-line', hint: 'Pay the captain from your wallet at the end of the ride' },
}

const RideSummary = ({ pickup, destination, fare, payment = 'cash', showPickup = true }) => (
    <div className='w-full mt-5'>
        {showPickup && (
            <div className='flex items-center gap-5 p-3 border-b-2'>
                <i className="ri-map-pin-user-fill"></i>
                <div>
                    <h3 className='text-lg font-medium'>Pickup</h3>
                    <p className='text-sm -mt-1 text-gray-600'>{pickup}</p>
                </div>
            </div>
        )}
        <div className='flex items-center gap-5 p-3 border-b-2'>
            <i className="text-lg ri-map-pin-2-fill"></i>
            <div>
                <h3 className='text-lg font-medium'>Destination</h3>
                <p className='text-sm -mt-1 text-gray-600'>{destination}</p>
            </div>
        </div>
        <div className='flex items-center gap-5 p-3'>
            <i className={PAYMENT_METHODS[ payment ]?.icon || 'ri-currency-line'}></i>
            <div>
                <h3 className='text-lg font-medium'>₹{fare}</h3>
                <p className='text-sm -mt-1 text-gray-600'>{PAYMENT_METHODS[ payment ]?.label || 'Cash'}</p>
            </div>
        </div>
    </div>
)

export default RideSummary
