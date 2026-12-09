import React, { useContext, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import LiveTracking from '../components/LiveTracking'
import Logo from '../components/Logo'
import SeverityBadge from '../components/SeverityBadge'
import Stars from '../components/Stars'
import { PlumberDataContext } from '../context/PlumberContext'
import { SocketContext } from '../context/SocketContext'
import usePlumberLocation from '../hooks/usePlumberLocation'
import useCoverage from '../hooks/useCoverage'
import { API, authHeaders, errorMessage } from '../utils/auth'
import { PAYMENT_METHODS, inr } from '../utils/format'

const Offer = ({ offer, onAccept, onIgnore, busy }) => (
    <div className='border-2 border-sky-500 rounded-xl p-3 mb-3 bg-sky-50'>
        <div className='flex items-center justify-between'>
            <h3 className='font-bold'>New job: {offer.issueTitle}</h3>
            <SeverityBadge severity={offer.severity} />
        </div>
        {offer.urgent && <p className='text-xs font-semibold text-red-700'>Urgent call-out</p>}
        <p className='text-sm text-gray-700 mt-1'><i className='ri-map-pin-line'></i> {offer.address}</p>
        {offer.description && <p className='text-sm text-gray-600 italic'>&ldquo;{offer.description}&rdquo;</p>}
        <p className='text-sm mt-1'>{offer.distanceKm} km away · about {offer.etaMin} min · {PAYMENT_METHODS[ offer.paymentMethod ]?.label}</p>
        <p className='text-lg font-bold mt-1'>You earn {inr(offer.plumberEarning)}</p>
        <div className='flex gap-2 mt-2'>
            <button disabled={busy} onClick={() => onAccept(offer)} className='flex-1 bg-sky-600 text-white font-semibold p-2 rounded-lg disabled:opacity-60'>Accept</button>
            <button onClick={() => onIgnore(offer)} className='flex-1 bg-gray-200 text-gray-800 font-semibold p-2 rounded-lg'>Ignore</button>
        </div>
    </div>
)

const PlumberHome = () => {
    const navigate = useNavigate()
    const { plumber, setPlumber } = useContext(PlumberDataContext)
    const { socket } = useContext(SocketContext)
    const position = usePlumberLocation(plumber?._id)
    const center = useCoverage('plumber')

    const [ offers, setOffers ] = useState([])
    const [ activeJob, setActiveJob ] = useState(null)
    const [ stats, setStats ] = useState(null)
    const [ error, setError ] = useState('')
    const [ busy, setBusy ] = useState(false)

    const status = plumber?.verification?.status

    useEffect(() => {
        const h = { headers: authHeaders('plumber') }
        axios.get(`${API}/jobs/active`, h).then((r) => setActiveJob(r.data.job)).catch(() => {})
        axios.get(`${API}/plumbers/stats`, h).then((r) => setStats(r.data)).catch(() => {})
    }, [])

    useEffect(() => {
        const onNew = (job) => setOffers((o) => [ job, ...o.filter((x) => x._id !== job._id) ])
        const onGone = ({ jobId }) => setOffers((o) => o.filter((x) => x._id !== jobId))
        const onVerified = (v) => setPlumber((p) => ({ ...p, verification: { ...p.verification, status: v.status, rejectionReason: v.rejectionReason } }))
        socket.on('new-job', onNew)
        socket.on('job-withdrawn', onGone)
        socket.on('verification-updated', onVerified)
        return () => {
            socket.off('new-job', onNew)
            socket.off('job-withdrawn', onGone)
            socket.off('verification-updated', onVerified)
        }
    }, [ socket, setPlumber ])

    async function accept(offer) {
        setError(''); setBusy(true)
        try {
            await axios.post(`${API}/jobs/accept`, { jobId: offer._id }, { headers: authHeaders('plumber') })
            navigate(`/plumber-job/${offer._id}`)
        } catch (err) {
            setError(errorMessage(err, 'Could not accept the job'))
            setOffers((o) => o.filter((x) => x._id !== offer._id)) // taken by someone else / cancelled
            setBusy(false)
        }
    }

    const markers = position ? [ { id: 'me', position, color: '#0284c7', label: 'You', radius: 11 } ] : []

    return (
        <div className='h-screen relative overflow-hidden'>
            <div className='absolute inset-0'><LiveTracking markers={markers} center={center} /></div>

            <div className='absolute top-0 left-0 right-0 z-[5] p-4 flex justify-between items-center pointer-events-none'>
                <span className='bg-white/90 rounded-full px-3 py-1 shadow pointer-events-auto'><Logo className='text-xl' /> <span className='text-xs text-gray-600'>for plumbers</span></span>
                <Link to='/plumber/logout' aria-label='Logout' className='pointer-events-auto h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                    <i className='text-lg ri-logout-box-r-line'></i>
                </Link>
            </div>

            <div className='absolute bottom-0 left-0 right-0 z-10 bg-white rounded-t-2xl shadow-2xl max-h-[78vh] overflow-y-auto p-4'>
                <div className='flex items-center justify-between mb-3'>
                    <div>
                        <h2 className='text-xl font-bold capitalize'>{plumber?.fullname?.firstname} {plumber?.fullname?.lastname}</h2>
                        {plumber?.rating?.count > 0 && <div className='flex items-center gap-1 text-sm text-gray-600'><Stars value={plumber.rating.avg} size='text-sm' />({plumber.rating.count})</div>}
                    </div>
                    {status === 'approved' && <span className='bg-green-100 text-green-800 text-xs font-semibold px-2 py-1 rounded-full'><i className='ri-shield-check-fill'></i> Verified · online</span>}
                </div>

                {status === 'pending' && (
                    <div className='bg-amber-50 text-amber-900 rounded-lg p-3 mb-3'>
                        <h3 className='font-semibold'>Verification pending</h3>
                        <p className='text-sm'>An admin is reviewing your documents. You will get jobs as soon as you are approved. This page updates by itself.</p>
                    </div>
                )}
                {status === 'rejected' && (
                    <div className='bg-red-50 text-red-900 rounded-lg p-3 mb-3'>
                        <h3 className='font-semibold'>Verification was not approved</h3>
                        <p className='text-sm'>Reason: {plumber.verification.rejectionReason}. Please contact LeakLens support or apply again with clearer documents.</p>
                    </div>
                )}

                {activeJob && (
                    <Link to={`/plumber-job/${activeJob._id}`} className='block bg-sky-50 border border-sky-200 rounded-lg p-3 mb-3 text-sm'>
                        <b>You have an active job:</b> {activeJob.issueTitle}. <span className='underline text-sky-700'>Continue</span>
                    </Link>
                )}

                {error && <p className='text-red-600 text-sm mb-2'>{error}</p>}
                {offers.map((o) => <Offer key={o._id} offer={o} busy={busy} onAccept={accept} onIgnore={(x) => setOffers((l) => l.filter((y) => y._id !== x._id))} />)}

                {status === 'approved' && !offers.length && !activeJob && (
                    <p className='text-sm text-gray-600 mb-3'><i className='ri-radar-line'></i> You are online. New jobs near you will pop up here.</p>
                )}

                {stats && (
                    <div className='grid grid-cols-3 gap-2 text-center'>
                        <div className='bg-slate-100 rounded-xl p-2'><div className='text-lg font-bold'>{inr(stats.todayEarnings)}</div><div className='text-xs text-gray-600'>Today</div></div>
                        <div className='bg-slate-100 rounded-xl p-2'><div className='text-lg font-bold'>{stats.completedJobs}</div><div className='text-xs text-gray-600'>Jobs done</div></div>
                        <div className='bg-slate-100 rounded-xl p-2'><div className='text-lg font-bold'>{inr(stats.totalEarnings)}</div><div className='text-xs text-gray-600'>Total earned</div></div>
                    </div>
                )}
            </div>
        </div>
    )
}

export default PlumberHome
