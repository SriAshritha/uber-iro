
import React, { useContext } from 'react'
import { CaptainDataContext } from '../context/CapatainContext'

const CaptainDetails = () => {

    const { captain } = useContext(CaptainDataContext)

    return (
        <div>
            <div className='flex items-center justify-between'>
                <div className='flex items-center justify-start gap-3'>
                    <i className='ri-user-3-fill text-3xl'></i>
                    <h4 className='text-lg font-medium capitalize'>{[ captain?.fullname?.firstname, captain?.fullname?.lastname ].filter(Boolean).join(' ')}</h4>
                </div>
                <div>
                    <h4 className='text-xl font-semibold'>₹295.20</h4>
                    <p className='text-sm text-gray-600'>Earned</p>
                </div>
            </div>
            <div className='flex p-3 mt-8 bg-gray-100 rounded-xl justify-center gap-5 items-start'>
                <div className='text-center'>
                    <i className="text-3xl mb-2 font-thin ri-timer-2-line"></i>
                    <h5 className='text-lg font-medium'>10.2</h5>
                    <p className='text-sm text-gray-600'>Hours Online</p>
                </div>
                <div className='text-center'>
                    <i className="text-3xl mb-2 font-thin ri-speed-up-line"></i>
                    <h5 className='text-lg font-medium'>{captain?.vehicle?.plate}</h5>
                    <p className='text-sm text-gray-600'>Vehicle</p>
                </div>
                <div className='text-center'>
                    <i className="text-3xl mb-2 font-thin ri-booklet-line"></i>
                    <h5 className='text-lg font-medium capitalize'>{captain?.vehicle?.vehicleType}</h5>
                    <p className='text-sm text-gray-600'>Type</p>
                </div>

            </div>
        </div>
    )
}

export default CaptainDetails