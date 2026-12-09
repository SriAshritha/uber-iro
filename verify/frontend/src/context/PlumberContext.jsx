import React, { createContext, useState } from 'react'

export const PlumberDataContext = createContext()

const PlumberContext = ({ children }) => {
    const [ plumber, setPlumber ] = useState(null)
    return (
        <PlumberDataContext.Provider value={{ plumber, setPlumber }}>
            {children}
        </PlumberDataContext.Provider>
    )
}

export default PlumberContext
