import React from 'react'
import VehicleIcon from './VehicleIcon'
import RideSummary, { PAYMENT_METHODS } from './RideSummary'

const ConfirmRide = (props) => {
    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setConfirmRidePanel(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <h3 className='text-2xl font-semibold mb-5'>Confirm your Ride</h3>

            <div className='flex gap-2 justify-between flex-col items-center'>
                <VehicleIcon type={props.vehicleType} className='text-6xl' />
                <RideSummary pickup={props.pickup} destination={props.destination} fare={props.fare?.[ props.vehicleType ]} payment={props.paymentMethod} />

                <div className='w-full'>
                    <h4 className='font-medium mb-2'>Payment method</h4>
                    <div className='grid grid-cols-4 gap-2'>
                        {Object.entries(PAYMENT_METHODS).map(([ key, m ]) => (
                            <button type='button' key={key} onClick={() => props.setPaymentMethod(key)}
                                className={`flex flex-col items-center gap-1 rounded-lg border-2 py-2 text-sm ${props.paymentMethod === key ? 'border-black bg-gray-100 font-semibold' : 'border-gray-200'}`}>
                                <i className={`${m.icon} text-xl`}></i>{m.label}
                            </button>
                        ))}
                    </div>
                    <p className='text-xs text-gray-600 mt-2'>{PAYMENT_METHODS[ props.paymentMethod ]?.hint}</p>
                </div>

                <button onClick={() => {
                    props.setConfirmRidePanel(false)
                    props.setVehiclePanel(false)
                    props.setVehicleFound(true)
                    props.createRide()
                }} className='w-full mt-5 bg-green-600 text-white font-semibold p-2 rounded-lg'>Confirm</button>
            </div>
        </div>
    )
}

export default ConfirmRide
