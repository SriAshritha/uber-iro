import React from 'react'
import { SEVERITY } from '../utils/format'

const SeverityBadge = ({ severity }) => {
    const s = SEVERITY[ severity ] || SEVERITY.low
    return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
}

export default SeverityBadge
