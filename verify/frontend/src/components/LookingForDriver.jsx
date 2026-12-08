import React from 'react'
import VehicleIcon from './VehicleIcon'
import RideSummary from './RideSummary'
import StatusSteps from './StatusSteps'

const LookingForDriver = (props) => {
    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setVehicleFound(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <StatusSteps current={0} />
            <h3 className='text-2xl font-semibold mb-1'>Looking for a Driver</h3>
            <p className='text-sm text-gray-600 mb-3'>Searching for nearby drivers...</p>

            <div className='flex gap-2 justify-between flex-col items-center'>
                <VehicleIcon type={props.vehicleType} className='text-6xl animate-pulse' />
                <RideSummary pickup={props.pickup} destination={props.destination} fare={props.fare?.[ props.vehicleType ]} payment={props.paymentMethod} />
                <button onClick={props.cancelRide}
                    className='w-full mt-2 bg-red-600 text-white font-semibold p-2 rounded-lg'>Cancel ride</button>
            </div>
        </div>
    )
}

export default LookingForDriver
