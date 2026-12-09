import { useCallback, useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { SocketContext } from '../context/SocketContext'
import { API, authHeaders, errorMessage } from '../utils/auth'

const EVENTS = [ 'job-accepted', 'plumber-arrived', 'job-started', 'job-completed', 'job-cancelled', 'job-unavailable' ]

// loads a job and reloads it whenever the server says something happened (works after a page reload too)
export default function useJob(jobId, role) {
    const { socket } = useContext(SocketContext)
    const [ job, setJob ] = useState(null)
    const [ error, setError ] = useState('')

    const reload = useCallback(async () => {
        try {
            const r = await axios.get(`${API}/jobs/${jobId}`, { headers: authHeaders(role) })
            setJob(r.data)
            setError('')
        } catch (err) {
            setError(errorMessage(err, 'Could not load the job'))
        }
    }, [ jobId, role ])

    useEffect(() => { reload() }, [ reload ])

    useEffect(() => {
        EVENTS.forEach((e) => socket.on(e, reload))
        const onReconnect = () => reload()
        socket.on('connect', onReconnect)
        return () => { EVENTS.forEach((e) => socket.off(e, reload)); socket.off('connect', onReconnect) }
    }, [ socket, reload ])

    return { job, error, reload }
}
