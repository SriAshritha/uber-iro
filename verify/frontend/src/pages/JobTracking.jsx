import React, { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import LiveTracking from '../components/LiveTracking'
import StatusSteps from '../components/StatusSteps'
import PriceBreakdown from '../components/PriceBreakdown'
import SeverityBadge from '../components/SeverityBadge'
import Stars from '../components/Stars'
import Unavailable from '../components/Unavailable'
import { SocketContext } from '../context/SocketContext'
import { UserDataContext } from '../context/UserContext'
import useJob from '../hooks/useJob'
import useJoin from '../hooks/useJoin'
import useCoverage from '../hooks/useCoverage'
import useNearbyPlumbers from '../hooks/useNearbyPlumbers'
import useRoute from '../hooks/useRoute'
import { API, authHeaders, errorMessage } from '../utils/auth'
import { PAYMENT_METHODS, inr } from '../utils/format'

const STEP = { pending: 0, accepted: 1, arrived: 2, in_progress: 3, completed: 4 }

const Summary = ({ job }) => (
    <div className='rounded-xl border p-3 text-sm mb-3'>
        <div className='flex items-center justify-between'>
            <b>{job.issueTitle}</b><SeverityBadge severity={job.severity} />
        </div>
        <p className='text-gray-600 mt-1'><i className='ri-map-pin-line'></i> {job.address}</p>
        <p className='text-gray-600'><i className={PAYMENT_METHODS[ job.paymentMethod ]?.icon}></i> {PAYMENT_METHODS[ job.paymentMethod ]?.label} · {inr(job.total)}</p>
    </div>
)

const OtpCard = ({ otp }) => (
    <div className='bg-slate-900 text-white rounded-xl p-3 text-center mb-3'>
        <p className='text-xs text-slate-300'>Give this OTP to the plumber when he arrives</p>
        <p className='text-3xl font-bold tracking-[0.4em]'>{otp}</p>
    </div>
)

const JobView = ({ id }) => {
    const navigate = useNavigate()
    const { socket } = useContext(SocketContext)
    const { user } = useContext(UserDataContext)
    useJoin('user', user?._id)

    const { job, error, reload } = useJob(id, 'user')
    const center = useCoverage('user')
    const [ livePos, setLivePos ] = useState(null)
    const [ routeOrigin, setRouteOrigin ] = useState(null)
    const [ busy, setBusy ] = useState(false)
    const [ actionError, setActionError ] = useState('')
    const [ stars, setStars ] = useState(0)
    const [ comment, setComment ] = useState('')

    // live plumber position pushed by the server
    useEffect(() => {
        const onLocation = (d) => { if (String(d.jobId) === String(id)) setLivePos([ d.ltd, d.lng ]) }
        socket.on('plumber-location', onLocation)
        return () => socket.off('plumber-location', onLocation)
    }, [ socket, id ])

    const plumberLoc = job?.plumber?.location
    const pos = livePos || (plumberLoc?.ltd != null ? [ plumberLoc.ltd, plumberLoc.lng ] : null)

    // route plumber -> customer, drawn from where the plumber started
    useEffect(() => {
        if (!routeOrigin && pos && job?.status === 'accepted') setRouteOrigin(`${pos[ 0 ].toFixed(5)},${pos[ 1 ].toFixed(5)}`)
    }, [ pos, job?.status, routeOrigin ])
    const route = useRoute(job?.status === 'accepted' ? routeOrigin : null, job?.address, 'user')

    const searching = job?.status === 'pending'
    const nearby = useNearbyPlumbers(job?.address, { enabled: !!searching, intervalMs: 8000 })

    if (error && !job) {
        return <div className='p-6'><p className='text-red-600 mb-3'>{error}</p><Link to='/home' className='underline'>Back to home</Link></div>
    }
    if (!job) return <div className='p-6'>Loading...</div>

    const addressPos = job.coordinates?.ltd != null ? [ job.coordinates.ltd, job.coordinates.lng ] : null
    const markers = []
    if (addressPos) markers.push({ id: 'address', position: addressPos, color: '#dc2626', label: 'Your location', radius: 10 })
    if ([ 'accepted', 'arrived' ].includes(job.status) && pos) markers.push({ id: 'plumber', position: pos, color: '#0284c7', label: 'Your plumber', radius: 11 })
    if (searching) (nearby?.plumbers || []).forEach((p) => markers.push({ id: p.id, position: [ p.ltd, p.lng ], color: '#0284c7', label: `Plumber - ${p.etaMin} min` }))

    const act = async (fn) => {
        setActionError(''); setBusy(true)
        try { await fn(); await reload() } catch (err) { setActionError(errorMessage(err)) } finally { setBusy(false) }
    }
    const cancel = () => act(() => axios.post(`${API}/jobs/cancel`, { jobId: job._id }, { headers: authHeaders('user') }))
    const rate = () => act(() => axios.post(`${API}/jobs/rate`, { jobId: job._id, stars, comment }, { headers: authHeaders('user') }))
    const retry = () => act(async () => {
        const r = await axios.post(`${API}/jobs/create`, { address: job.address, description: job.description, issueKey: job.issueKey, paymentMethod: job.paymentMethod }, { headers: authHeaders('user') })
        navigate(`/job/${r.data._id}`)
    })

    const plumber = job.plumber

    return (
        <div className='h-screen flex flex-col'>
            <div className='relative h-[42vh] shrink-0'>
                <LiveTracking route={route} markers={markers} center={center} />
                <Link to='/home' aria-label='Home' className='absolute right-3 top-3 z-[5] h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                    <i className='text-lg ri-home-5-line'></i>
                </Link>
            </div>

            <div className='flex-1 overflow-y-auto p-4 bg-white rounded-t-2xl -mt-4 relative z-10 shadow-2xl'>
                {job.status === 'cancelled' ? (
                    <Unavailable
                        title={job.cancelledBy === 'user' ? 'Job cancelled' : 'No plumber available'}
                        message={job.cancelReason}
                        busy={busy}
                        onRetry={job.cancelledBy === 'system' ? retry : null}
                        onClose={() => navigate('/home')} />
                ) : (
                    <>
                        <StatusSteps current={STEP[ job.status ]} />

                        {job.status === 'pending' && (
                            <>
                                <h3 className='text-xl font-semibold'>Finding a verified plumber...</h3>
                                <p className='text-sm text-gray-600 mb-3'>
                                    {nearby?.count ? `${nearby.count} plumber${nearby.count > 1 ? 's' : ''} nearby have been notified. The first to accept is booked.` : 'Notifying plumbers near you...'}
                                </p>
                                <Summary job={job} />
                                <button disabled={busy} onClick={cancel} className='w-full bg-red-600 text-white font-semibold p-2 rounded-lg disabled:opacity-60'>Cancel</button>
                            </>
                        )}

                        {[ 'accepted', 'arrived' ].includes(job.status) && (
                            <>
                                <div className='bg-sky-50 text-sky-900 rounded-lg p-3 mb-3'>
                                    {job.status === 'accepted' ? (
                                        <>
                                            <h3 className='font-semibold'>Booked! {plumber?.fullname?.firstname} is on the way</h3>
                                            <p className='text-sm'>About {job.plumberEtaMin} min · {job.plumberDistanceKm} km away. Watch the live position on the map.</p>
                                        </>
                                    ) : <h3 className='font-semibold'>Your plumber has arrived</h3>}
                                </div>
                                <div className='flex items-center justify-between rounded-xl border p-3 mb-3'>
                                    <div>
                                        <p className='font-semibold capitalize'>{plumber?.fullname?.firstname} {plumber?.fullname?.lastname}</p>
                                        <div className='flex items-center gap-1 text-sm text-gray-600'>
                                            <i className='ri-shield-check-fill text-sky-600'></i> Verified
                                            {plumber?.rating?.count > 0 && <><Stars value={plumber.rating.avg} size='text-sm' />({plumber.rating.count})</>}
                                        </div>
                                    </div>
                                    {plumber?.phone && <a href={`tel:${plumber.phone}`} className='bg-sky-600 text-white rounded-full px-4 py-2 text-sm'><i className='ri-phone-fill'></i> Call</a>}
                                </div>
                                <OtpCard otp={job.otp} />
                                <Summary job={job} />
                                <button disabled={busy} onClick={cancel} className='w-full bg-red-600 text-white font-semibold p-2 rounded-lg disabled:opacity-60'>Cancel job</button>
                            </>
                        )}

                        {job.status === 'in_progress' && (
                            <>
                                <div className='bg-amber-50 text-amber-900 rounded-lg p-3 mb-3'>
                                    <h3 className='font-semibold'>Work in progress</h3>
                                    <p className='text-sm'>{plumber?.fullname?.firstname} is fixing: {job.issueTitle}.</p>
                                </div>
                                <Summary job={job} />
                                <p className='text-xs text-gray-600'>Pay {inr(job.total)} to the plumber ({PAYMENT_METHODS[ job.paymentMethod ]?.label}) when the work is done.</p>
                            </>
                        )}

                        {job.status === 'completed' && (
                            <>
                                <div className='bg-green-50 text-green-900 rounded-lg p-3 mb-3 text-center'>
                                    <h3 className='text-xl font-semibold'>Job completed</h3>
                                    <p className='text-sm'>{job.issueTitle} was fixed by {plumber?.fullname?.firstname}.</p>
                                </div>
                                <PriceBreakdown basePrice={job.basePrice} customerFee={job.customerFee} total={job.total} paidWith={PAYMENT_METHODS[ job.paymentMethod ]?.label} />
                                {job.rating?.stars ? (
                                    <p className='text-center mt-4 text-sm'>Thanks for rating <Stars value={job.rating.stars} size='text-base' /></p>
                                ) : (
                                    <div className='mt-4'>
                                        <h4 className='font-medium text-center'>How was {plumber?.fullname?.firstname}?</h4>
                                        <div className='flex justify-center my-1'><Stars value={stars} onChange={setStars} size='text-3xl' /></div>
                                        <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder='Add a comment (optional)' className='bg-slate-100 rounded-lg px-3 py-2 w-full text-sm' />
                                        <button disabled={!stars || busy} onClick={rate} className='w-full mt-2 bg-sky-600 text-white font-semibold p-2 rounded-lg disabled:opacity-50'>Submit rating</button>
                                    </div>
                                )}
                                <button onClick={() => navigate('/home')} className='w-full mt-3 bg-slate-900 text-white font-semibold p-2 rounded-lg'>Back to home</button>
                            </>
                        )}
                        {actionError && <p className='text-red-600 text-sm mt-2'>{actionError}</p>}
                    </>
                )}
            </div>
        </div>
    )
}

const JobTracking = () => {
    const { id } = useParams()
    return <JobView key={id} id={id} />
}

export default JobTracking
