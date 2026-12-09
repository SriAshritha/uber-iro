import { useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// IRO's predicted congestion per road segment
const COLORS = { low: '#16a34a', medium: '#f59e0b', high: '#dc2626' }
const FALLBACK_CENTER = [ 13.0827, 80.2707 ]

function Fit({ route, markers, center }) {
    const map = useMap()
    const fitted = useRef('')

    // fit to the route (or the markers) when they first appear / when the route changes, never on every marker move
    const routeKey = route?.path?.length ? `${route.path[ 0 ]}|${route.path[ route.path.length - 1 ]}` : ''
    useEffect(() => {
        const key = routeKey || (markers.length ? 'markers' : 'center')
        if (fitted.current === key) return
        const points = routeKey ? route.path : markers.map((m) => m.position)
        if (points.length > 1) map.fitBounds(points, { padding: [ 40, 40 ], maxZoom: 16 })
        else if (points.length === 1) map.setView(points[ 0 ], 15)
        else if (center) map.setView(center, 14)
        fitted.current = key
    }, [ routeKey, markers.length, center ]) // eslint-disable-line react-hooks/exhaustive-deps

    // the map may be created while its container is still resizing
    useEffect(() => {
        const t = setTimeout(() => map.invalidateSize(), 300)
        return () => clearTimeout(t)
    }, [ map ])

    return null
}

/**
 * markers: [{ id, position: [lat, lng], color, label, radius }]
 * route:   IRO route object, drawn coloured by predicted congestion
 */
const LiveTracking = ({ route = null, markers = [], center = null }) => (
    // zIndex 0 keeps Leaflet's internal panes (z-index up to 1000) below the app's panels
    <MapContainer center={center || FALLBACK_CENTER} zoom={14} style={{ width: '100%', height: '100%', minHeight: 240, zIndex: 0 }}>
        <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <Fit route={route} markers={markers} center={center} />
        {route?.segments?.map((s, i) => (
            <Polyline key={i} positions={s.path} pathOptions={{ color: COLORS[ s.state ], weight: 6, opacity: 0.9 }} />
        ))}
        {markers.map((m) => (
            <CircleMarker key={m.id} center={m.position} radius={m.radius || 9}
                pathOptions={{ color: '#fff', fillColor: m.color || '#0284c7', fillOpacity: 1, weight: 3 }}>
                {m.label && <Tooltip>{m.label}</Tooltip>}
            </CircleMarker>
        ))}
    </MapContainer>
)

export default LiveTracking
