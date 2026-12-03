import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import axios from 'axios'
import CaptainDetails from '../components/CaptainDetails'
import RidePopUp from '../components/RidePopUp'
import ConfirmRidePopUp from '../components/ConfirmRidePopUp'
import LiveTracking from '../components/LiveTracking'
import Logo from '../components/Logo'
import { SocketContext } from '../context/SocketContext'
import { CaptainDataContext } from '../context/CapatainContext'
import useJoin from '../hooks/useJoin'
import { API, authHeaders, errorMessage } from '../utils/auth'

const CaptainHome = () => {

    const [ ridePopupPanel, setRidePopupPanel ] = useState(false)
    const [ confirmRidePopupPanel, setConfirmRidePopupPanel ] = useState(false)
    const [ ride, setRide ] = useState(null)
    const [ notice, setNotice ] = useState('')

    const ridePopupPanelRef = useRef(null)
    const confirmRidePopupPanelRef = useRef(null)

    const { socket } = useContext(SocketContext)
    const { captain } = useContext(CaptainDataContext)

    useJoin('captain', captain?._id)

    // report the captain's position every 10 s (the server falls back to the service-area centre when
    // there is no GPS or the captain is outside the area IRO covers)
    useEffect(() => {
        if (!captain?._id) return undefined
        const updateLocation = () => {
            const send = (location) => socket.emit('update-location-captain', { userId: captain._id, location })
            if (!navigator.geolocation) return send(null)
            navigator.geolocation.getCurrentPosition(
                (position) => send({ ltd: position.coords.latitude, lng: position.coords.longitude }),
                () => send(null),
                { timeout: 8000 }
            )
        }
        updateLocation()
        const interval = setInterval(updateLocation, 10000)
        return () => clearInterval(interval)
    }, [ socket, captain?._id ])

    // ---- realtime events
    useEffect(() => {
        const onNewRide = (data) => {
            setNotice('')
            setRide(data)
            setRidePopupPanel(true)
        }
        const onCancelled = () => {
            setRidePopupPanel(false)
            setConfirmRidePopupPanel(false)
            setRide(null)
            setNotice('The passenger cancelled the ride')
        }
        socket.on('new-ride', onNewRide)
        socket.on('ride-cancelled', onCancelled)
        return () => {
            socket.off('new-ride', onNewRide)
            socket.off('ride-cancelled', onCancelled)
        }
    }, [ socket ])

    async function confirmRide() {
        try {
            const response = await axios.post(`${API}/rides/confirm`, { rideId: ride._id }, {
                headers: authHeaders('captain')
            })
            setRide(response.data)
            setRidePopupPanel(false)
            setConfirmRidePopupPanel(true)
        } catch (err) {
            // e.g. another captain was faster
            setRidePopupPanel(false)
            setRide(null)
            setNotice(errorMessage(err, 'Could not accept the ride'))
        }
    }

    useGSAP(function () {
        gsap.to(ridePopupPanelRef.current, { transform: ridePopupPanel ? 'translateY(0)' : 'translateY(100%)' })
    }, [ ridePopupPanel ])

    useGSAP(function () {
        gsap.to(confirmRidePopupPanelRef.current, { transform: confirmRidePopupPanel ? 'translateY(0)' : 'translateY(100%)' })
    }, [ confirmRidePopupPanel ])

    return (
        <div className='h-screen'>
            <div className='fixed p-6 top-0 flex items-center justify-between w-screen z-[5]'>
                <Logo className='text-3xl' />
                <Link to='/captain/logout' className=' h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                    <i className="text-lg font-medium ri-logout-box-r-line"></i>
                </Link>
            </div>
            <div className='h-3/5'>
                <LiveTracking />
            </div>
            <div className='h-2/5 p-6'>
                {notice && <p className='text-sm text-red-600 mb-3'>{notice}</p>}
                <CaptainDetails />
            </div>
            <div ref={ridePopupPanelRef} className='fixed w-full z-10 bottom-0 translate-y-full bg-white px-3 py-10 pt-12'>
                <RidePopUp
                    ride={ride}
                    setRidePopupPanel={setRidePopupPanel}
                    confirmRide={confirmRide}
                />
            </div>
            <div ref={confirmRidePopupPanelRef} className='fixed w-full h-screen z-10 bottom-0 translate-y-full bg-white px-3 py-10 pt-12'>
                <ConfirmRidePopUp
                    ride={ride}
                    setConfirmRidePopupPanel={setConfirmRidePopupPanel}
                    setRidePopupPanel={setRidePopupPanel} />
            </div>
        </div>
    )
}

export default CaptainHome
