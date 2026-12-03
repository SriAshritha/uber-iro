import React from 'react'

// pickup / destination / fare rows shared by the confirm, searching, waiting and riding panels
const RideSummary = ({ pickup, destination, fare, showPickup = true }) => (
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
            <i className="ri-currency-line"></i>
            <div>
                <h3 className='text-lg font-medium'>₹{fare}</h3>
                <p className='text-sm -mt-1 text-gray-600'>Cash</p>
            </div>
        </div>
    </div>
)

export default RideSummary
