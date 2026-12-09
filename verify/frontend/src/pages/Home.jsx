import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import LiveTracking from '../components/LiveTracking'
import Logo from '../components/Logo'
import ReportCard from '../components/ReportCard'
import PaymentSelector from '../components/PaymentSelector'
import { UserDataContext } from '../context/UserContext'
import useJoin from '../hooks/useJoin'
import useCoverage from '../hooks/useCoverage'
import useNearbyPlumbers from '../hooks/useNearbyPlumbers'
import { API, authHeaders, errorMessage } from '../utils/auth'
import { inr } from '../utils/format'

const Home = () => {
    const navigate = useNavigate()
    const { user } = useContext(UserDataContext)
    useJoin('user', user?._id)

    const [ description, setDescription ] = useState('')
    const [ issueKey, setIssueKey ] = useState('')          // chosen from the list of common problems
    const [ address, setAddress ] = useState('')
    const [ nearbyAddress, setNearbyAddress ] = useState('') // address confirmed by picking a suggestion
    const [ suggestions, setSuggestions ] = useState([])
    const [ noMatch, setNoMatch ] = useState(false)
    const [ samples, setSamples ] = useState([])
    const [ issues, setIssues ] = useState([])
    const [ report, setReport ] = useState(null)
    const [ chosenKey, setChosenKey ] = useState('')
    const [ paymentMethod, setPaymentMethod ] = useState('cash')
    const [ loading, setLoading ] = useState(false)
    const [ booking, setBooking ] = useState(false)
    const [ error, setError ] = useState('')
    const [ activeJob, setActiveJob ] = useState(null)

    const center = useCoverage('user')
    const nearby = useNearbyPlumbers(nearbyAddress)

    // examples, list of common problems, and an unfinished job (so a reload does not lose it)
    useEffect(() => {
        const h = { headers: authHeaders('user') }
        axios.get(`${API}/diagnosis/samples`, h).then((r) => setSamples(r.data)).catch(() => {})
        axios.get(`${API}/diagnosis/issues`, h).then((r) => setIssues(r.data)).catch(() => {})
        axios.get(`${API}/jobs/active`, h).then((r) => setActiveJob(r.data.job)).catch(() => {})
    }, [])

    // address suggestions (debounced, ignores out-of-date answers)
    const timer = useRef(null)
    const latest = useRef(0)
    const onAddressChange = (value) => {
        setAddress(value)
        setNearbyAddress('')
        setNoMatch(false)
        clearTimeout(timer.current)
        if (value.trim().length < 3) { setSuggestions([]); return }
        timer.current = setTimeout(async () => {
            const id = ++latest.current
            try {
                const r = await axios.get(`${API}/maps/get-suggestions`, { params: { input: value }, headers: authHeaders('user') })
                if (latest.current === id) { setSuggestions(r.data); setNoMatch(r.data.length === 0) }
            } catch (e) { if (latest.current === id) { setSuggestions([]); setNoMatch(false) } }
        }, 400)
    }
    useEffect(() => () => clearTimeout(timer.current), [])

    const pickSuggestion = (s) => { setAddress(s); setNearbyAddress(s); setSuggestions([]); setNoMatch(false) }

    // a location that is guaranteed to be inside the covered area (handy for testing)
    const fillDemoAddress = () => {
        if (!center) return
        const v = `${center[ 0 ].toFixed(4)},${center[ 1 ].toFixed(4)}`
        setAddress(v); setNearbyAddress(v); setSuggestions([]); setNoMatch(false)
    }

    const canEstimate = (description.trim().length >= 5 || issueKey) && address.trim().length >= 3

    async function getEstimate(key = issueKey) {
        setError(''); setLoading(true)
        try {
            // check the address first so a typo is reported here and not after the price is shown
            await axios.get(`${API}/maps/get-coordinates`, { params: { address }, headers: authHeaders('user') })
            setNearbyAddress(address)
            const r = await axios.post(`${API}/diagnosis`, { description, issueKey: key || undefined }, { headers: authHeaders('user') })
            setReport(r.data)
            setChosenKey(key || '')
        } catch (err) {
            setError(errorMessage(err, 'Could not prepare the estimate'))
        } finally {
            setLoading(false)
        }
    }

    async function book() {
        setError(''); setBooking(true)
        try {
            const r = await axios.post(`${API}/jobs/create`, { address, description, issueKey: chosenKey || undefined, paymentMethod }, { headers: authHeaders('user') })
            navigate(`/job/${r.data._id}`)
        } catch (err) {
            setError(errorMessage(err, 'Could not book the plumber'))
            setBooking(false)
        }
    }

    const markers = (nearby?.plumbers || []).map((p) => ({ id: p.id, position: [ p.ltd, p.lng ], color: '#0284c7', label: `Plumber - about ${p.etaMin} min away` }))

    return (
        <div className='h-screen relative overflow-hidden'>
            <div className='absolute inset-0'><LiveTracking markers={markers} center={center} /></div>

            <div className='absolute top-0 left-0 right-0 z-[5] p-4 flex justify-between items-center pointer-events-none'>
                <span className='bg-white/90 rounded-full px-3 py-1 shadow pointer-events-auto'><Logo className='text-xl' /></span>
                <Link to='/user/logout' aria-label='Logout' className='pointer-events-auto h-10 w-10 bg-white shadow flex items-center justify-center rounded-full'>
                    <i className='text-lg ri-logout-box-r-line'></i>
                </Link>
            </div>

            <div className='absolute bottom-0 left-0 right-0 z-10 bg-white rounded-t-2xl shadow-2xl max-h-[80vh] overflow-y-auto p-4'>
                {activeJob && (
                    <Link to={`/job/${activeJob._id}`} className='block bg-sky-50 border border-sky-200 rounded-lg p-3 mb-3 text-sm'>
                        <b>You have an active job:</b> {activeJob.issueTitle}. <span className='underline text-sky-700'>View it</span>
                    </Link>
                )}

                {!report ? (
                    <div>
                        <h2 className='text-2xl font-bold mb-1'>What&apos;s the problem?</h2>
                        <p className='text-sm text-gray-600 mb-3'>Describe it in a few words. You get the likely cause and a clear price before you book.</p>

                        <textarea value={description} rows={3} placeholder='e.g. Water is dripping from the ceiling and there is a brown stain'
                            onChange={(e) => { setDescription(e.target.value); setIssueKey('') }}
                            className='bg-slate-100 rounded-lg px-3 py-2 w-full text-base' />

                        {samples.length > 0 && (
                            <div className='mt-2'>
                                <span className='text-xs text-gray-500'>Try an example:</span>
                                <div className='flex gap-2 overflow-x-auto pb-1'>
                                    {samples.slice(0, 6).map((s) => (
                                        <button key={s} onClick={() => { setDescription(s); setIssueKey('') }}
                                            className='shrink-0 text-xs border rounded-full px-3 py-1 bg-white'>{s.length > 38 ? `${s.slice(0, 36)}...` : s}</button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <select value={issueKey} aria-label='Choose a common problem' onChange={(e) => {
                            const key = e.target.value
                            setIssueKey(key)
                            const found = issues.find((i) => i.key === key)
                            if (found && description.trim().length < 5) setDescription(found.title)
                        }} className='bg-slate-100 rounded-lg px-3 py-2 w-full text-sm mt-2'>
                            <option value=''>...or choose a common problem</option>
                            {issues.map((i) => <option key={i.key} value={i.key}>{i.title}</option>)}
                        </select>
                        <p className='text-xs text-gray-400 mt-1'><i className='ri-camera-line'></i> Scan with your camera: coming soon</p>

                        <div className='relative mt-3'>
                            <input value={address} onChange={(e) => onAddressChange(e.target.value)} placeholder='Where is the problem? (address)'
                                className='bg-slate-100 rounded-lg px-3 py-2 w-full text-base' />
                            {suggestions.length > 0 && (
                                <div className='absolute bottom-full mb-1 left-0 right-0 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto z-20'>
                                    {suggestions.map((s) => (
                                        <button key={s} onClick={() => pickSuggestion(s)} className='block w-full text-left px-3 py-2 text-sm border-b last:border-0'>
                                            <i className='ri-map-pin-fill mr-2 text-sky-600'></i>{s}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {noMatch && suggestions.length === 0 && (
                            <p className='text-xs text-amber-700 mt-1'>No matching place in the service area. Try fewer words (e.g. &quot;Egmore&quot;).</p>
                        )}
                        {center && (
                            <button type='button' onClick={fillDemoAddress} className='text-xs underline text-sky-700 mt-1'>Use a demo location inside the service area</button>
                        )}

                        {nearby && (
                            <p className={`text-sm mt-2 ${nearby.count ? 'text-sky-800' : 'text-amber-700'}`}>
                                <i className='ri-tools-fill mr-1'></i>
                                {nearby.count
                                    ? `${nearby.count} verified plumber${nearby.count > 1 ? 's' : ''} available nearby - nearest about ${nearby.nearest.etaMin} min away`
                                    : 'No plumbers available nearby right now'}
                            </p>
                        )}
                        {error && <p className='text-red-600 text-sm mt-2'>{error}</p>}
                        <button disabled={!canEstimate || loading} onClick={() => getEstimate()}
                            className='w-full mt-3 bg-sky-600 text-white font-semibold p-3 rounded-lg disabled:opacity-50'>
                            {loading ? 'Preparing your report...' : 'Get estimate'}
                        </button>
                    </div>
                ) : (
                    <div>
                        <button onClick={() => { setReport(null); setError('') }} className='text-sm text-sky-700 mb-2'><i className='ri-arrow-left-line'></i> Change details</button>
                        <ReportCard report={report} onPickAlternative={(key) => getEstimate(key)} />
                        <p className='text-xs text-gray-600 mt-3'><i className='ri-map-pin-line'></i> {address}</p>
                        {nearby && <p className='text-sm text-sky-800 mt-1'>{nearby.count ? `${nearby.count} plumber${nearby.count > 1 ? 's' : ''} nearby, nearest about ${nearby.nearest.etaMin} min away` : 'No plumbers available nearby right now'}</p>}
                        <div className='mt-4'><PaymentSelector value={paymentMethod} onChange={setPaymentMethod} /></div>
                        {error && <p className='text-red-600 text-sm mt-2'>{error}</p>}
                        <button disabled={booking} onClick={book} className='w-full mt-4 bg-sky-600 text-white font-semibold p-3 rounded-lg disabled:opacity-60'>
                            {booking ? 'Booking...' : `Book a plumber - ${inr(report.pricing.total)}`}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

export default Home
