import React, { useContext, useEffect, useRef, useState } from 'react'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import 'remixicon/fonts/remixicon.css'
import LocationSearchPanel from '../components/LocationSearchPanel'
import VehiclePanel from '../components/VehiclePanel'
import ConfirmRide from '../components/ConfirmRide'
import LookingForDriver from '../components/LookingForDriver'
import WaitingForDriver from '../components/WaitingForDriver'
import LiveTracking from '../components/LiveTracking'
import Logo from '../components/Logo'
import { SocketContext } from '../context/SocketContext'
import { UserDataContext } from '../context/UserContext'
import useJoin from '../hooks/useJoin'
import { API, authHeaders, errorMessage } from '../utils/auth'

const Home = () => {
    const [ pickup, setPickup ] = useState('')
    const [ destination, setDestination ] = useState('')
    const [ panelOpen, setPanelOpen ] = useState(false)
    const vehiclePanelRef = useRef(null)
    const confirmRidePanelRef = useRef(null)
    const vehicleFoundRef = useRef(null)
    const waitingForDriverRef = useRef(null)
    const panelRef = useRef(null)
    const panelCloseRef = useRef(null)
    const [ vehiclePanel, setVehiclePanel ] = useState(false)
    const [ confirmRidePanel, setConfirmRidePanel ] = useState(false)
    const [ vehicleFound, setVehicleFound ] = useState(false)
    const [ waitingForDriver, setWaitingForDriver ] = useState(false)
    const [ pickupSuggestions, setPickupSuggestions ] = useState([])
    const [ destinationSuggestions, setDestinationSuggestions ] = useState([])
    const [ activeField, setActiveField ] = useState(null)
    const [ fare, setFare ] = useState({})
    const [ route, setRoute ] = useState(null)
    const [ vehicleType, setVehicleType ] = useState(null)
    const [ ride, setRide ] = useState(null)
    const [ error, setError ] = useState('')
    const [ panelError, setPanelError ] = useState('')

    const navigate = useNavigate()
    const { socket } = useContext(SocketContext)
    const { user } = useContext(UserDataContext)

    useJoin('user', user?._id)

    // ---- realtime events from the captain / server
    useEffect(() => {
        const onConfirmed = (confirmed) => {
            setVehicleFound(false)
            setWaitingForDriver(true)
            setRide(confirmed)
        }
        const onStarted = (started) => {
            setWaitingForDriver(false)
            navigate('/riding', { state: { ride: started } })
        }
        const onUnavailable = (data) => {
            setVehicleFound(false)
            setRide(null)
            setError(data?.message || 'No drivers are available nearby right now')
        }
        socket.on('ride-confirmed', onConfirmed)
        socket.on('ride-started', onStarted)
        socket.on('ride-unavailable', onUnavailable)
        return () => {
            socket.off('ride-confirmed', onConfirmed)
            socket.off('ride-started', onStarted)
            socket.off('ride-unavailable', onUnavailable)
        }
    }, [ socket, navigate ])

    // ---- place suggestions (debounced, ignores out-of-date responses)
    const timers = useRef({})
    const latest = useRef({})
    const suggest = (field, value, setter) => {
        clearTimeout(timers.current[ field ])
        if (value.trim().length < 3) {
            setter([])
            return
        }
        timers.current[ field ] = setTimeout(async () => {
            const id = (latest.current[ field ] || 0) + 1
            latest.current[ field ] = id
            try {
                const response = await axios.get(`${API}/maps/get-suggestions`, {
                    params: { input: value },
                    headers: authHeaders('user')
                })
                if (latest.current[ field ] === id) setter(response.data)
            } catch (e) {
                if (latest.current[ field ] === id) setter([])
            }
        }, 400)
    }
    useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])

    const handlePickupChange = (e) => {
        setPickup(e.target.value)
        suggest('pickup', e.target.value, setPickupSuggestions)
    }

    const handleDestinationChange = (e) => {
        setDestination(e.target.value)
        suggest('destination', e.target.value, setDestinationSuggestions)
    }

    const submitHandler = (e) => {
        e.preventDefault()
        findTrip()
    }

    // ---- animations
    useGSAP(function () {
        if (panelOpen) {
            gsap.to(panelRef.current, { height: '70%', padding: 24 })
            gsap.to(panelCloseRef.current, { opacity: 1 })
        } else {
            gsap.to(panelRef.current, { height: '0%', padding: 0 })
            gsap.to(panelCloseRef.current, { opacity: 0 })
        }
    }, [ panelOpen ])

    const slide = (ref, open) => gsap.to(ref.current, { transform: open ? 'translateY(0)' : 'translateY(100%)' })
    useGSAP(() => { slide(vehiclePanelRef, vehiclePanel) }, [ vehiclePanel ])
    useGSAP(() => { slide(confirmRidePanelRef, confirmRidePanel) }, [ confirmRidePanel ])
    useGSAP(() => { slide(vehicleFoundRef, vehicleFound) }, [ vehicleFound ])
    useGSAP(() => { slide(waitingForDriverRef, waitingForDriver) }, [ waitingForDriver ])

    // ---- actions
    async function findTrip() {
        setError('')
        setPanelError('')
        if (pickup.trim().length < 3 || destination.trim().length < 3) {
            setError('Enter a pick-up and a destination')
            return
        }

        setFare({})
        setRoute(null)
        setVehiclePanel(true)
        setPanelOpen(false)

        try {
            const response = await axios.get(`${API}/rides/get-fare`, {
                params: { pickup, destination },
                headers: authHeaders('user')
            })
            setFare(response.data)
        } catch (err) {
            setPanelError(errorMessage(err, 'Could not calculate the fare'))
            return
        }

        // IRO route for the map (non-blocking: the fare is already shown)
        try {
            const r = await axios.get(`${API}/maps/get-route`, {
                params: { origin: pickup, destination },
                headers: authHeaders('user')
            })
            setRoute(r.data)
        } catch (e) {
            console.error('route', e)
        }
    }

    function resetRide() {
        setRide(null)
        setVehicleFound(false)
        setWaitingForDriver(false)
        setConfirmRidePanel(false)
    }

    async function createRide() {
        setError('')
        try {
            const response = await axios.post(`${API}/rides/create`, { pickup, destination, vehicleType }, {
                headers: authHeaders('user')
            })
            setRide(response.data)
        } catch (err) {
            resetRide()
            setError(errorMessage(err, 'Could not create the ride'))
        }
    }

    async function cancelRide() {
        const id = ride?._id
        resetRide()
        if (!id) return
        try {
            await axios.post(`${API}/rides/cancel`, { rideId: id }, { headers: authHeaders('user') })
        } catch (err) {
            setError(errorMessage(err, 'Could not cancel the ride'))
        }
    }

    return (
        <div className='h-screen relative overflow-hidden'>
            <Logo className='absolute left-5 top-5 z-[5] text-3xl' />
            <Link to='/user/logout' className='absolute right-5 top-5 z-[5] h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                <i className="text-lg font-medium ri-logout-box-r-line"></i>
            </Link>
            <div className='h-screen w-screen'>
                <LiveTracking route={route} />
            </div>
            <div className=' flex flex-col justify-end h-screen absolute top-0 w-full pointer-events-none'>
                <div className='h-[30%] p-6 bg-white relative pointer-events-auto'>
                    <h5 ref={panelCloseRef} onClick={() => {
                        setPanelOpen(false)
                    }} className='absolute opacity-0 right-6 top-6 text-2xl'>
                        <i className="ri-arrow-down-wide-line"></i>
                    </h5>
                    <h4 className='text-2xl font-semibold'>Find a trip</h4>
                    <form className='relative py-3' onSubmit={submitHandler}>
                        <div className="line absolute h-16 w-1 top-[50%] -translate-y-1/2 left-5 bg-gray-700 rounded-full"></div>
                        <input
                            onClick={() => {
                                setPanelOpen(true)
                                setActiveField('pickup')
                            }}
                            value={pickup}
                            onChange={handlePickupChange}
                            className='bg-[#eee] px-12 py-2 text-lg rounded-lg w-full'
                            type="text"
                            placeholder='Add a pick-up location'
                        />
                        <input
                            onClick={() => {
                                setPanelOpen(true)
                                setActiveField('destination')
                            }}
                            value={destination}
                            onChange={handleDestinationChange}
                            className='bg-[#eee] px-12 py-2 text-lg rounded-lg w-full  mt-3'
                            type="text"
                            placeholder='Enter your destination' />
                    </form>
                    {error && <p className='text-red-600 text-sm'>{error}</p>}
                    <button
                        onClick={findTrip}
                        className='bg-black text-white px-4 py-2 rounded-lg mt-3 w-full'>
                        Find Trip
                    </button>
                </div>
                <div ref={panelRef} className='bg-white h-0 overflow-y-auto pointer-events-auto'>
                    <LocationSearchPanel
                        suggestions={activeField === 'pickup' ? pickupSuggestions : destinationSuggestions}
                        setPickup={setPickup}
                        setDestination={setDestination}
                        activeField={activeField}
                        onPick={() => {
                            // after choosing a suggestion move on to the other field, or close once both are filled
                            if (activeField === 'pickup' && !destination) setActiveField('destination')
                            else setPanelOpen(false)
                        }}
                    />
                </div>
            </div>
            <div ref={vehiclePanelRef} className='fixed w-full z-10 bottom-0 translate-y-full bg-white px-3 py-10 pt-12'>
                <VehiclePanel
                    selectVehicle={setVehicleType}
                    fare={fare}
                    route={route}
                    error={panelError}
                    setConfirmRidePanel={setConfirmRidePanel}
                    setVehiclePanel={setVehiclePanel} />
            </div>
            <div ref={confirmRidePanelRef} className='fixed w-full z-10 bottom-0 translate-y-full bg-white px-3 py-6 pt-12'>
                <ConfirmRide
                    createRide={createRide}
                    pickup={pickup}
                    destination={destination}
                    fare={fare}
                    vehicleType={vehicleType}
                    setConfirmRidePanel={setConfirmRidePanel}
                    setVehicleFound={setVehicleFound} />
            </div>
            <div ref={vehicleFoundRef} className='fixed w-full z-10 bottom-0 translate-y-full bg-white px-3 py-6 pt-12'>
                <LookingForDriver
                    cancelRide={cancelRide}
                    pickup={pickup}
                    destination={destination}
                    fare={fare}
                    vehicleType={vehicleType}
                    setVehicleFound={setVehicleFound} />
            </div>
            <div ref={waitingForDriverRef} className='fixed w-full z-10 bottom-0 translate-y-full bg-white px-3 py-6 pt-12'>
                <WaitingForDriver
                    ride={ride}
                    cancelRide={cancelRide}
                    setWaitingForDriver={setWaitingForDriver} />
            </div>
        </div>
    )
}

export default Home
