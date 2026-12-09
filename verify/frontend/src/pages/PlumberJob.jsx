import React, { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import LiveTracking from '../components/LiveTracking'
import SeverityBadge from '../components/SeverityBadge'
import Unavailable from '../components/Unavailable'
import { PlumberDataContext } from '../context/PlumberContext'
import useJob from '../hooks/useJob'
import usePlumberLocation from '../hooks/usePlumberLocation'
import useCoverage from '../hooks/useCoverage'
import useRoute from '../hooks/useRoute'
import { API, authHeaders, errorMessage } from '../utils/auth'
import { PAYMENT_METHODS, inr } from '../utils/format'

const JobView = ({ id }) => {
    const navigate = useNavigate()
    const { plumber } = useContext(PlumberDataContext)
    const position = usePlumberLocation(plumber?._id)
    const center = useCoverage('plumber')
    const { job, error, reload } = useJob(id, 'plumber')

    const [ otp, setOtp ] = useState('')
    const [ busy, setBusy ] = useState(false)
    const [ actionError, setActionError ] = useState('')
    const [ routeOrigin, setRouteOrigin ] = useState(null)

    // route from where the plumber started to the customer
    useEffect(() => {
        if (!routeOrigin && position && job?.status === 'accepted') setRouteOrigin(`${position[ 0 ].toFixed(5)},${position[ 1 ].toFixed(5)}`)
    }, [ position, job?.status, routeOrigin ])
    const route = useRoute(job?.status === 'accepted' ? routeOrigin : null, job?.address, 'plumber')

    if (error && !job) return <div className='p-6'><p className='text-red-600 mb-3'>{error}</p><Link to='/plumber-home' className='underline'>Back</Link></div>
    if (!job) return <div className='p-6'>Loading...</div>

    const addressPos = job.coordinates?.ltd != null ? [ job.coordinates.ltd, job.coordinates.lng ] : null
    const markers = []
    if (addressPos) markers.push({ id: 'address', position: addressPos, color: '#dc2626', label: 'Customer', radius: 10 })
    if (position && job.status !== 'completed') markers.push({ id: 'me', position, color: '#0284c7', label: 'You', radius: 11 })

    const act = async (fn) => {
        setActionError(''); setBusy(true)
        try { await fn(); await reload() } catch (err) { setActionError(errorMessage(err)) } finally { setBusy(false) }
    }
    const h = { headers: authHeaders('plumber') }
    const arrived = () => act(() => axios.post(`${API}/jobs/arrived`, { jobId: job._id }, h))
    const start = () => act(() => axios.get(`${API}/jobs/start`, { params: { jobId: job._id, otp }, ...h }))
    const complete = () => act(() => axios.post(`${API}/jobs/complete`, { jobId: job._id }, h))

    const customer = job.user
    const method = PAYMENT_METHODS[ job.paymentMethod ]

    return (
        <div className='h-screen flex flex-col'>
            <div className='relative h-[40vh] shrink-0'>
                <LiveTracking route={route} markers={markers} center={center} />
                <Link to='/plumber-home' aria-label='Home' className='absolute right-3 top-3 z-[5] h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                    <i className='text-lg ri-home-5-line'></i>
                </Link>
            </div>

            <div className='flex-1 overflow-y-auto p-4 bg-white rounded-t-2xl -mt-4 relative z-10 shadow-2xl'>
                {job.status === 'cancelled' ? (
                    <Unavailable title='Job cancelled' message={job.cancelReason || 'The customer cancelled this job.'} onClose={() => navigate('/plumber-home')} />
                ) : (
                    <>
                        <div className='flex items-center justify-between mb-1'>
                            <h2 className='text-xl font-bold'>{job.issueTitle}</h2><SeverityBadge severity={job.severity} />
                        </div>
                        <div className='flex items-center justify-between rounded-xl border p-3 my-2'>
                            <div>
                                <p className='font-semibold capitalize'>{customer?.fullname?.firstname} {customer?.fullname?.lastname}</p>
                                <p className='text-sm text-gray-600'><i className='ri-map-pin-line'></i> {job.address}</p>
                            </div>
                            {customer?.phone && <a href={`tel:${customer.phone}`} className='bg-sky-600 text-white rounded-full px-4 py-2 text-sm'><i className='ri-phone-fill'></i> Call</a>}
                        </div>

                        {job.description && <p className='text-sm text-gray-700 italic mb-2'>&ldquo;{job.description}&rdquo;</p>}

                        {job.status === 'accepted' && (
                            <>
                                <div className='bg-sky-50 text-sky-900 rounded-lg p-3 mb-3'>
                                    <h3 className='font-semibold'>Head to the customer</h3>
                                    <p className='text-sm'>About {job.plumberEtaMin} min · {job.plumberDistanceKm} km. The customer can see you on the map.</p>
                                </div>
                                <button disabled={busy} onClick={arrived} className='w-full bg-sky-600 text-white font-semibold p-3 rounded-lg disabled:opacity-60'>I&apos;ve arrived</button>
                            </>
                        )}

                        {job.status === 'arrived' && (
                            <>
                                <p className='text-sm mb-2'>Ask the customer for the 6-digit OTP to start the job.</p>
                                <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode='numeric' placeholder='Enter OTP from the customer'
                                    className='bg-slate-100 rounded-lg px-4 py-3 w-full font-mono text-lg' />
                                <button disabled={busy || otp.length !== 6} onClick={start} className='w-full mt-3 bg-sky-600 text-white font-semibold p-3 rounded-lg disabled:opacity-50'>Start job</button>
                            </>
                        )}

                        {job.status === 'in_progress' && (
                            <>
                                <div className='bg-amber-50 text-amber-900 rounded-lg p-3 mb-3'>
                                    <h3 className='font-semibold'>Job in progress</h3>
                                    <p className='text-sm'>Collect {inr(job.total)} from the customer ({method?.label}) when you finish.</p>
                                </div>
                                <button disabled={busy} onClick={complete} className='w-full bg-green-600 text-white font-semibold p-3 rounded-lg disabled:opacity-60'>
                                    Complete job &amp; collected {inr(job.total)}
                                </button>
                            </>
                        )}

                        {job.status === 'completed' && (
                            <div className='bg-green-50 text-green-900 rounded-lg p-4 text-center'>
                                <h3 className='text-xl font-semibold'>Job complete</h3>
                                <p className='text-sm'>You earned {inr(job.plumberEarning)}</p>
                                {job.rating?.stars && <p className='text-sm mt-1'>Customer rated you {job.rating.stars}/5</p>}
                                <button onClick={() => navigate('/plumber-home')} className='mt-3 w-full bg-slate-900 text-white font-semibold p-2 rounded-lg'>Back to home</button>
                            </div>
                        )}

                        <div className='rounded-xl border p-3 mt-3 text-sm'>
                            <div className='flex justify-between'><span>Base price</span><span>{inr(job.basePrice)}</span></div>
                            <div className='flex justify-between text-gray-600'><span>LeakLens commission ({job.report?.pricing?.plumberCommissionPct ?? 10}%)</span><span>- {inr(job.plumberCommission)}</span></div>
                            <div className='flex justify-between font-bold border-t mt-1 pt-1'><span>You earn</span><span>{inr(job.plumberEarning)}</span></div>
                        </div>

                        {job.report && (
                            <details className='mt-3 text-sm'>
                                <summary className='font-medium cursor-pointer'>Diagnosis &amp; what to do</summary>
                                <p className='mt-1 text-gray-700'><b>Cause:</b> {job.report.cause}</p>
                                <ol className='list-decimal ml-5 text-gray-700'>{job.report.fixSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                                <p className='text-gray-500 mt-1'>Parts: {job.report.parts.map((p) => p.name).join(', ')}</p>
                            </details>
                        )}
                        {actionError && <p className='text-red-600 text-sm mt-2'>{actionError}</p>}
                    </>
                )}
            </div>
        </div>
    )
}

const PlumberJob = () => {
    const { id } = useParams()
    return <JobView key={id} id={id} />
}

export default PlumberJob
