const ICONS = { car: 'ri-car-fill', moto: 'ri-motorbike-fill', auto: 'ri-taxi-fill' }

const VehicleIcon = ({ type = 'car', className = 'text-4xl' }) => (
    <i className={`${ICONS[ type ] || ICONS.car} ${className}`}></i>
)

export default VehicleIcon
