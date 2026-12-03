import { useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// IRO's predicted congestion per road segment
const COLORS = { low: '#16a34a', medium: '#f59e0b', high: '#dc2626' }
const FALLBACK_CENTER = [ 13.0827, 80.2707 ]

function Fit({ route, position }) {
    const map = useMap()
    const centered = useRef(false)

    // zoom to the route whenever a new one arrives
    useEffect(() => {
        if (route?.path?.length) map.fitBounds(route.path, { padding: [ 30, 30 ] })
    }, [ route, map ])

    // otherwise centre on the user once (do not fight the user's panning afterwards)
    useEffect(() => {
        if (position && !centered.current && !route?.path?.length) {
            map.setView(position, 15)
            centered.current = true
        }
    }, [ position, route, map ])

    // the map may be created while its container is still animating/resizing
    useEffect(() => {
        const t = setTimeout(() => map.invalidateSize(), 300)
        return () => clearTimeout(t)
    }, [ map ])

    return null
}

/**
 * <LiveTracking />                 -> live position only
 * <LiveTracking route={route} />   -> also draws the IRO route coloured by predicted congestion,
 *                                     with markers at its start (green) and end (black)
 */
const LiveTracking = ({ route = null }) => {
    const [ position, setPosition ] = useState(null)

    useEffect(() => {
        if (!navigator.geolocation) return undefined
        const watchId = navigator.geolocation.watchPosition(
            (p) => setPosition([ p.coords.latitude, p.coords.longitude ]),
            (e) => console.warn('geolocation', e.message),
            { enableHighAccuracy: true }
        )
        return () => navigator.geolocation.clearWatch(watchId)
    }, [])

    const start = route?.path?.[ 0 ]
    const end = route?.path?.[ route.path.length - 1 ]

    return (
        // zIndex 0 keeps Leaflet's internal panes (z-index up to 1000) below the app's sliding panels
        <MapContainer center={position || FALLBACK_CENTER} zoom={14}
            style={{ width: '100%', height: '100%', minHeight: 240, zIndex: 0 }}>
            <TileLayer
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            <Fit route={route} position={position} />
            {route?.segments?.map((s, i) => (
                <Polyline key={i} positions={s.path} pathOptions={{ color: COLORS[ s.state ], weight: 6, opacity: 0.9 }} />
            ))}
            {start && (
                <CircleMarker center={start} radius={8} pathOptions={{ color: '#fff', fillColor: '#16a34a', fillOpacity: 1, weight: 3 }}>
                    <Tooltip>Pick-up</Tooltip>
                </CircleMarker>
            )}
            {end && (
                <CircleMarker center={end} radius={8} pathOptions={{ color: '#fff', fillColor: '#111', fillOpacity: 1, weight: 3 }}>
                    <Tooltip>Destination</Tooltip>
                </CircleMarker>
            )}
            {position && (
                <CircleMarker center={position} radius={9}
                    pathOptions={{ color: '#fff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}>
                    <Tooltip>You are here</Tooltip>
                </CircleMarker>
            )}
        </MapContainer>
    )
}

export default LiveTracking
