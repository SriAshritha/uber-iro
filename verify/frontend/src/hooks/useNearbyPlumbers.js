import { useEffect, useState } from 'react'
import axios from 'axios'
import { API, authHeaders } from '../utils/auth'

// verified, online and free plumbers around an address (all of the covered area when no address): count, ETA, positions
export default function useNearbyPlumbers(address, { enabled = true, intervalMs = 15000 } = {}) {
    const [ data, setData ] = useState(null)

    useEffect(() => {
        if (!enabled) return undefined
        let cancelled = false
        const load = () => axios.get(`${API}/plumbers/nearby`, { params: address ? { address } : {}, headers: authHeaders('user') })
            .then((r) => { if (!cancelled) setData(r.data) })
            .catch(() => { if (!cancelled) setData(null) })
        load()
        const t = setInterval(load, intervalMs)
        return () => { cancelled = true; clearInterval(t) }
    }, [ address, enabled, intervalMs ])

    return data
}
