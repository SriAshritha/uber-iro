import { useEffect, useState } from 'react'
import axios from 'axios'
import { API, authHeaders } from '../utils/auth'

let cached = null

// centre of the area the routing model covers: maps open there instead of on the browser's real GPS
export default function useCoverage(role) {
    const [ center, setCenter ] = useState(cached)
    useEffect(() => {
        if (cached) return
        axios.get(`${API}/maps/coverage`, { headers: authHeaders(role) })
            .then((r) => { cached = [ r.data.center.ltd, r.data.center.lng ]; setCenter(cached) })
            .catch(() => {})
    }, [ role ])
    return center
}
