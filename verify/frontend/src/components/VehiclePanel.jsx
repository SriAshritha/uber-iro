import React from 'react'
import VehicleIcon from './VehicleIcon'

const OPTIONS = [
    { type: 'car', name: 'UberGo', seats: 4, eta: '2 mins away', text: 'Affordable, compact rides' },
    { type: 'moto', name: 'Moto', seats: 1, eta: '3 mins away', text: 'Affordable motorcycle rides' },
    { type: 'auto', name: 'UberAuto', seats: 3, eta: '3 mins away', text: 'Affordable Auto rides' },
]

const VehiclePanel = (props) => {
    const ready = props.fare && Object.keys(props.fare).length > 0

    return (
        <div>
            <h5 className='p-1 text-center w-[93%] absolute top-0' onClick={() => {
                props.setVehiclePanel(false)
            }}><i className="text-3xl text-gray-200 ri-arrow-down-wide-line"></i></h5>
            <h3 className='text-2xl font-semibold mb-5'>Choose a Vehicle</h3>
            {props.error && <p className='text-red-600 text-sm mb-3'>{props.error}</p>}
            {!ready && !props.error && <p className='text-gray-600 mb-3'>Calculating fares...</p>}
            {OPTIONS.map((o) => (
                <div key={o.type} onClick={() => {
                    if (!ready) return
                    props.selectVehicle(o.type)
                    props.setConfirmRidePanel(true)
                }} className={`flex border-2 active:border-black mb-2 rounded-xl w-full p-3 items-center justify-between ${ready ? '' : 'opacity-50'}`}>
                    <div className='w-14 flex justify-center'><VehicleIcon type={o.type} /></div>
                    <div className='ml-2 w-1/2'>
                        <h4 className='font-medium text-base'>{o.name} <span><i className="ri-user-3-fill"></i>{o.seats}</span></h4>
                        <h5 className='font-medium text-sm'>{o.eta}</h5>
                        <p className='font-normal text-xs text-gray-600'>{o.text}</p>
                    </div>
                    <h2 className='text-lg font-semibold'>{ready ? `₹${props.fare[ o.type ]}` : '—'}</h2>
                </div>
            ))}
            {props.route?.eta_min && (
                <p className='text-xs text-gray-600 mt-2'>
                    {props.route.distance_km.toFixed(1)} km · about {Math.round(props.route.eta_min.mean_min)} min
                    (up to {Math.round(props.route.eta_min.p95_min)} min in heavy traffic) · {Math.round(props.route.reliability * 100)}% reliable
                </p>
            )}
        </div>
    )
}

export default VehiclePanel
