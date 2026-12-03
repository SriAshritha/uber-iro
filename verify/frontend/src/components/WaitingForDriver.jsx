import React from 'react'
import VehicleIcon from './VehicleIcon'
import RideSummary from './RideSummary'

const WaitingForDriver = (props) => {
  const captain = props.ride?.captain

  return (
    <div>
      <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
        props.setWaitingForDriver(false)
      }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>

      <div className='flex items-center justify-between'>
        <VehicleIcon type={props.ride?.vehicleType} className='text-5xl' />
        <div className='text-right'>
          <h2 className='text-lg font-medium capitalize'>{captain?.fullname?.firstname}</h2>
          <h4 className='text-xl font-semibold -mt-1 -mb-1'>{captain?.vehicle?.plate}</h4>
          <p className='text-sm text-gray-600 capitalize'>{captain?.vehicle?.color} {captain?.vehicle?.vehicleType}</p>
          <p className='text-xs text-gray-600 mt-1'>Share this OTP with your captain</p>
          <h1 className='text-2xl font-semibold tracking-widest'>{props.ride?.otp}</h1>
        </div>
      </div>

      <div className='flex gap-2 justify-between flex-col items-center'>
        <RideSummary pickup={props.ride?.pickup} destination={props.ride?.destination} fare={props.ride?.fare} />
        <button onClick={props.cancelRide}
          className='w-full mt-2 bg-red-600 text-white font-semibold p-2 rounded-lg'>Cancel ride</button>
      </div>
    </div>
  )
}

export default WaitingForDriver
