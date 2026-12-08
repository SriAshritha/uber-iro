import React, { useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import RideSummary from './RideSummary'
import { API, authHeaders, errorMessage } from '../utils/auth'

const ConfirmRidePopUp = (props) => {
    const [ otp, setOtp ] = useState('')
    const [ error, setError ] = useState('')
    const navigate = useNavigate()

    const submitHander = async (e) => {
        e.preventDefault()
        setError('')

        try {
            const response = await axios.get(`${API}/rides/start-ride`, {
                params: { rideId: props.ride._id, otp },
                headers: authHeaders('captain')
            })
            props.setConfirmRidePopupPanel(false)
            props.setRidePopupPanel(false)
            navigate('/captain-riding', { state: { ride: response.data } })
        } catch (err) {
            setError(errorMessage(err, 'Could not start the ride'))
        }
    }

    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setConfirmRidePopupPanel(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <h3 className='text-2xl font-semibold mb-5'>Confirm this ride to Start</h3>
            <div className='flex items-center justify-between p-3 border-2 border-yellow-400 rounded-lg mt-4'>
                <div className='flex items-center gap-3 '>
                    <i className='ri-user-3-fill text-3xl'></i>
                    <h2 className='text-lg font-medium capitalize'>{props.ride?.user?.fullname?.firstname}</h2>
                </div>
                <h5 className='text-lg font-semibold'>{props.ride?.distance ? `${(props.ride.distance / 1000).toFixed(1)} KM` : ''}</h5>
            </div>
            <div className='flex gap-2 justify-between flex-col items-center'>
                <RideSummary pickup={props.ride?.pickup} destination={props.ride?.destination} fare={props.ride?.fare} payment={props.ride?.paymentMethod} />

                <div className='mt-6 w-full'>
                    <form onSubmit={submitHander}>
                        <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            type="text" inputMode='numeric' required minLength={6} maxLength={6}
                            className='bg-[#eee] px-6 py-4 font-mono text-lg rounded-lg w-full mt-3' placeholder='Enter OTP from the passenger' />
                        {error && <p className='text-red-600 text-sm mt-2'>{error}</p>}

                        <button type='submit' className='w-full mt-5 text-lg flex justify-center bg-green-600 text-white font-semibold p-3 rounded-lg'>Confirm</button>
                        <button type='button' onClick={() => {
                            props.setConfirmRidePopupPanel(false)
                            props.setRidePopupPanel(false)
                        }} className='w-full mt-2 bg-red-600 text-lg text-white font-semibold p-3 rounded-lg'>Close</button>
                    </form>
                </div>
            </div>
        </div>
    )
}

export default ConfirmRidePopUp
