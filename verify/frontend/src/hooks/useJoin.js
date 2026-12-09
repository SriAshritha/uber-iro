import { useContext, useEffect } from 'react'
import { SocketContext } from '../context/SocketContext'

// registers this browser tab's socket for the logged-in customer/plumber, and again after every reconnect
export default function useJoin(userType, userId) {
    const { socket } = useContext(SocketContext)

    useEffect(() => {
        if (!userId) return undefined
        const join = () => socket.emit('join', { userType, userId })
        if (socket.connected) join()
        socket.on('connect', join)
        return () => socket.off('connect', join)
    }, [ socket, userType, userId ])
}
