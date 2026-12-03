import React, { createContext } from 'react'
import { io } from 'socket.io-client'
import { API } from '../utils/auth'

export const SocketContext = createContext()

const socket = io(API)

socket.on('connect', () => console.log('Connected to server'))
socket.on('disconnect', () => console.log('Disconnected from server'))

const SocketProvider = ({ children }) => (
    <SocketContext.Provider value={{ socket }}>
        {children}
    </SocketContext.Provider>
)

export default SocketProvider
