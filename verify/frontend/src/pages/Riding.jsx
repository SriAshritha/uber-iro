import React, { useContext, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { SocketContext } from '../context/SocketContext'
import LiveTracking from '../components/LiveTracking'
import VehicleIcon from '../components/VehicleIcon'
import RideSummary from '../components/RideSummary'
import { PAYMENT_METHODS } from '../components/RideSummary'
import StatusSteps from '../components/StatusSteps'
import useRoute from '../hooks/useRoute'

const Riding = () => {
    const location = useLocation()
    const { ride } = location.state || {}
    const { socket } = useContext(SocketContext)
    const navigate = useNavigate()
    const route = useRoute(ride?.pickup, ride?.destination, 'user')
    const [ completed, setCompleted ] = useState(false)

    useEffect(() => {
        const onEnded = () => setCompleted(true)
        socket.on('ride-ended', onEnded)
        return () => socket.off('ride-ended', onEnded)
    }, [ socket, navigate ])

    if (!ride) return <Navigate to='/home' replace />

    return (
        <div className='h-screen'>
            <Link to='/home' className='fixed right-2 top-2 z-[5] h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                <i className="text-lg font-medium ri-home-5-line"></i>
            </Link>
            <div className='h-1/2'>
                <LiveTracking route={route} />
            </div>
            <div className='h-1/2 p-4 overflow-y-auto'>
                <StatusSteps current={completed ? 4 : 3} />
                {completed ? (
                    <div className='bg-green-100 text-green-800 rounded-lg p-4 mb-4 text-center'>
                        <h3 className='text-xl font-semibold'>Ride completed</h3>
                        <p className='text-sm'>Pay ₹{ride.fare} to the captain ({PAYMENT_METHODS[ ride.paymentMethod ]?.label || 'Cash'}).</p>
                        <button onClick={() => navigate('/home')} className='mt-3 w-full bg-black text-white font-semibold p-2 rounded-lg'>Back to home</button>
                    </div>
                ) : (
                    <p className='bg-blue-50 text-blue-800 rounded-lg p-2 mb-3 text-center text-sm font-medium'>Ride in progress - on the way to your destination</p>
                )}
                <div className='flex items-center justify-between'>
                    <VehicleIcon type={ride.vehicleType} className='text-5xl' />
                    <div className='text-right'>
                        <h2 className='text-lg font-medium capitalize'>{ride.captain?.fullname?.firstname}</h2>
                        <h4 className='text-xl font-semibold -mt-1 -mb-1'>{ride.captain?.vehicle?.plate}</h4>
                        <p className='text-sm text-gray-600 capitalize'>{ride.captain?.vehicle?.color} {ride.captain?.vehicle?.vehicleType}</p>
                    </div>
                </div>

                <div className='flex gap-2 justify-between flex-col items-center'>
                    <RideSummary destination={ride.destination} fare={ride.fare} payment={ride.paymentMethod} showPickup={false} />
                </div>
                <p className='text-center text-sm text-gray-600 mt-3'>{PAYMENT_METHODS[ ride.paymentMethod ]?.hint || PAYMENT_METHODS.cash.hint}.</p>
            </div>
        </div>
    )
}

export default Riding
