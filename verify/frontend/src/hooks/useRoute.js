import { useEffect, useState } from 'react'
import axios from 'axios'
import { API, authHeaders } from '../utils/auth'

// IRO route (path + congestion per segment) between two places; each is an address or "lat,lng"
export default function useRoute(origin, destination, role) {
    const [ route, setRoute ] = useState(null)

    useEffect(() => {
        if (!origin || !destination) { setRoute(null); return undefined }
        let cancelled = false
        axios.get(`${API}/maps/get-route`, { params: { origin, destination }, headers: authHeaders(role) })
            .then((r) => { if (!cancelled) setRoute(r.data) })
            .catch((e) => console.error('route', e?.response?.data?.message || e.message))
        return () => { cancelled = true }
    }, [ origin, destination, role ])

    return route
}
