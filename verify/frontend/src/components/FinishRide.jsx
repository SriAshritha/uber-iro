import React, { useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import RideSummary, { PAYMENT_METHODS } from './RideSummary'
import { API, authHeaders, errorMessage } from '../utils/auth'

const FinishRide = (props) => {
    const navigate = useNavigate()
    const [ error, setError ] = useState('')

    async function endRide() {
        setError('')
        try {
            await axios.post(`${API}/rides/end-ride`, { rideId: props.ride._id }, { headers: authHeaders('captain') })
            navigate('/captain-home')
        } catch (err) {
            setError(errorMessage(err, 'Could not finish the ride'))
        }
    }

    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setFinishRidePanel(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <h3 className='text-2xl font-semibold mb-5'>Finish this Ride</h3>
            <div className='flex items-center justify-between p-4 border-2 border-yellow-400 rounded-lg mt-4'>
                <div className='flex items-center gap-3 '>
                    <i className='ri-user-3-fill text-3xl'></i>
                    <h2 className='text-lg font-medium capitalize'>{props.ride?.user?.fullname?.firstname}</h2>
                </div>
                <h5 className='text-lg font-semibold'>{props.ride?.distance ? `${(props.ride.distance / 1000).toFixed(1)} KM` : ''}</h5>
            </div>
            <div className='flex gap-2 justify-between flex-col items-center'>
                <RideSummary pickup={props.ride?.pickup} destination={props.ride?.destination} fare={props.ride?.fare} payment={props.ride?.paymentMethod} />

                <div className='mt-10 w-full'>
                    <p className='text-sm text-gray-600 mb-2'>Collect ₹{props.ride?.fare} ({PAYMENT_METHODS[ props.ride?.paymentMethod ]?.label || 'Cash'}) from the passenger.</p>
                    {error && <p className='text-red-600 text-sm'>{error}</p>}
                    <button
                        onClick={endRide}
                        className='w-full mt-5 flex  text-lg justify-center bg-green-600 text-white font-semibold p-3 rounded-lg'>Finish Ride</button>
                </div>
            </div>
        </div>
    )
}

export default FinishRide
