import React from 'react'
import RideSummary from './RideSummary'

const RidePopUp = (props) => {
    const user = props.ride?.user?.fullname

    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setRidePopupPanel(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <h3 className='text-2xl font-semibold mb-5'>New Ride Available!</h3>
            <div className='flex items-center justify-between p-3 bg-yellow-400 rounded-lg mt-4'>
                <div className='flex items-center gap-3 '>
                    <i className='ri-user-3-fill text-3xl'></i>
                    <h2 className='text-lg font-medium capitalize'>{[ user?.firstname, user?.lastname ].filter(Boolean).join(' ')}</h2>
                </div>
                <h5 className='text-lg font-semibold'>{props.ride?.distance ? `${(props.ride.distance / 1000).toFixed(1)} KM` : ''}</h5>
            </div>
            <div className='flex gap-2 justify-between flex-col items-center'>
                <RideSummary pickup={props.ride?.pickup} destination={props.ride?.destination} fare={props.ride?.fare} payment={props.ride?.paymentMethod} />
                <div className='mt-5 w-full '>
                    <button onClick={() => {
                        props.confirmRide()
                    }} className=' bg-green-600 w-full text-white font-semibold p-2 px-10 rounded-lg'>Accept</button>

                    <button onClick={() => {
                        props.setRidePopupPanel(false)
                    }} className='mt-2 w-full bg-gray-300 text-gray-700 font-semibold p-2 px-10 rounded-lg'>Ignore</button>
                </div>
            </div>
        </div>
    )
}

export default RidePopUp
