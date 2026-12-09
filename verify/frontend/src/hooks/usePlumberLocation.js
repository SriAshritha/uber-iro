import { useContext, useEffect, useState } from 'react'
import { SocketContext } from '../context/SocketContext'
import useJoin from './useJoin'

// joins as this plumber, reports his position every 8 s and returns the position the SERVER holds
// (the server places plumbers inside the covered area when the real GPS is outside it, and moves them while tracking)
export default function usePlumberLocation(plumberId) {
    const { socket } = useContext(SocketContext)
    const [ position, setPosition ] = useState(null)

    useJoin('plumber', plumberId)

    useEffect(() => {
        if (!plumberId) return undefined
        const onUpdated = (p) => setPosition([ p.ltd, p.lng ])
        socket.on('location-updated', onUpdated)

        const report = () => {
            const send = (location) => socket.emit('update-location-plumber', { userId: plumberId, location })
            if (!navigator.geolocation) return send(null)
            navigator.geolocation.getCurrentPosition(
                (p) => send({ ltd: p.coords.latitude, lng: p.coords.longitude }),
                () => send(null),
                { timeout: 8000 }
            )
        }
        report()
        const t = setInterval(report, 8000)
        return () => { socket.off('location-updated', onUpdated); clearInterval(t) }
    }, [ socket, plumberId ])

    return position
}
