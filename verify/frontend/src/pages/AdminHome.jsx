import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import Logo from '../components/Logo'
import Stars from '../components/Stars'
import { API, authHeaders, clearToken, errorMessage, getToken } from '../utils/auth'
import { inr } from '../utils/format'

const TABS = [ 'pending', 'approved', 'rejected' ]

const Stat = ({ label, value }) => (
    <div className='bg-white rounded-xl border p-3 text-center'>
        <div className='text-xl font-bold'>{value}</div>
        <div className='text-xs text-gray-600'>{label}</div>
    </div>
)

const PlumberCard = ({ p, onReview }) => {
    const [ reason, setReason ] = useState('')
    const [ rejecting, setRejecting ] = useState(false)
    const v = p.verification

    // documents are private: fetch with the admin token and open the blob
    const openDoc = async (kind) => {
        try {
            const r = await axios.get(`${API}/admin/plumbers/${p._id}/document/${kind}`, { headers: authHeaders('admin'), responseType: 'blob' })
            window.open(URL.createObjectURL(r.data), '_blank')
        } catch (err) { onReview(errorMessage(err, 'Could not open the document')) }
    }

    return (
        <div className='bg-white rounded-xl border p-4 mb-3'>
            <div className='flex justify-between items-start'>
                <div>
                    <h3 className='font-semibold text-lg capitalize'>{p.fullname.firstname} {p.fullname.lastname}</h3>
                    <p className='text-sm text-gray-600'>{p.email} · {p.phone}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${p.online ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{p.online ? 'online' : 'offline'}</span>
            </div>
            <dl className='text-sm mt-2 grid grid-cols-2 gap-x-3'>
                <dt className='text-gray-500'>ID number</dt><dd>{v.idNumber}</dd>
                <dt className='text-gray-500'>Trade / licence no.</dt><dd>{v.licenseNumber || '-'}</dd>
                <dt className='text-gray-500'>Experience</dt><dd>{v.experienceYears} years</dd>
                <dt className='text-gray-500'>Applied</dt><dd>{new Date(v.submittedAt).toLocaleDateString()}</dd>
                {p.rating?.count > 0 && <><dt className='text-gray-500'>Rating</dt><dd><Stars value={p.rating.avg} size='text-sm' /> ({p.rating.count})</dd></>}
            </dl>
            <div className='flex gap-2 mt-3'>
                <button onClick={() => openDoc('idDocument')} className='text-sm border rounded-lg px-3 py-1'><i className='ri-id-card-line'></i> View ID</button>
                <button onClick={() => openDoc('tradeProof')} className='text-sm border rounded-lg px-3 py-1'><i className='ri-file-text-line'></i> View trade proof</button>
            </div>
            {v.status === 'rejected' && <p className='text-sm text-red-700 mt-2'>Rejected: {v.rejectionReason}</p>}
            {v.status !== 'approved' && (
                <div className='mt-3'>
                    {rejecting ? (
                        <div>
                            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Reason for rejection'
                                className='bg-slate-100 rounded-lg px-3 py-2 w-full text-sm mb-2' />
                            <button onClick={() => onReview(null, p._id, 'reject', reason)} className='bg-red-600 text-white rounded-lg px-3 py-1 text-sm mr-2'>Confirm reject</button>
                            <button onClick={() => setRejecting(false)} className='text-sm'>Cancel</button>
                        </div>
                    ) : (
                        <div className='flex gap-2'>
                            <button onClick={() => onReview(null, p._id, 'approve')} className='bg-sky-600 text-white rounded-lg px-4 py-1.5 text-sm font-semibold'>Approve</button>
                            {v.status === 'pending' && <button onClick={() => setRejecting(true)} className='border border-red-300 text-red-700 rounded-lg px-4 py-1.5 text-sm'>Reject</button>}
                        </div>
                    )}
                </div>
            )}
            {v.status === 'approved' && <button onClick={() => onReview(null, p._id, 'reject', 'Revoked by admin')} className='mt-3 text-xs text-red-700 underline'>Revoke approval</button>}
        </div>
    )
}

const AdminHome = () => {
    const navigate = useNavigate()
    const [ tab, setTab ] = useState('pending')
    const [ list, setList ] = useState([])
    const [ stats, setStats ] = useState(null)
    const [ error, setError ] = useState('')

    const load = useCallback(async () => {
        try {
            const [ l, s ] = await Promise.all([
                axios.get(`${API}/admin/plumbers`, { params: { status: tab }, headers: authHeaders('admin') }),
                axios.get(`${API}/admin/stats`, { headers: authHeaders('admin') }),
            ])
            setList(l.data); setStats(s.data); setError('')
        } catch (err) {
            if (err.response?.status === 401) { clearToken('admin'); navigate('/admin-login') }
            else setError(errorMessage(err))
        }
    }, [ tab, navigate ])

    useEffect(() => {
        if (!getToken('admin')) { navigate('/admin-login'); return }
        load()
    }, [ load, navigate ])

    const review = async (err, id, action, reason) => {
        if (err) { setError(err); return }
        try {
            await axios.post(`${API}/admin/plumbers/${id}/${action}`, { reason }, { headers: authHeaders('admin') })
            load()
        } catch (e) { setError(errorMessage(e)) }
    }

    return (
        <div className='min-h-screen bg-slate-50 p-4 max-w-2xl mx-auto'>
            <div className='flex justify-between items-center mb-4'>
                <Logo className='text-2xl' /><span className='text-sm text-gray-600'>admin</span>
                <button onClick={() => { clearToken('admin'); navigate('/admin-login') }} className='text-sm underline'>Logout</button>
            </div>
            {stats && (
                <div className='grid grid-cols-3 gap-2 mb-4'>
                    <Stat label='Customers' value={stats.customers} />
                    <Stat label='Verified plumbers' value={stats.plumbers.approved} />
                    <Stat label='Awaiting review' value={stats.plumbers.pending} />
                    <Stat label='Jobs completed' value={`${stats.jobs.completed}/${stats.jobs.total}`} />
                    <Stat label='Gross value' value={inr(stats.revenue.gross)} />
                    <Stat label='Our commission' value={inr(stats.revenue.customerFees + stats.revenue.plumberCommission)} />
                </div>
            )}
            <div className='flex gap-2 mb-3'>
                {TABS.map((t) => (
                    <button key={t} onClick={() => setTab(t)} className={`px-3 py-1 rounded-full text-sm capitalize ${tab === t ? 'bg-slate-900 text-white' : 'bg-white border'}`}>{t}</button>
                ))}
            </div>
            {error && <p className='text-red-600 text-sm mb-2'>{error}</p>}
            {list.length === 0 && <p className='text-gray-600 text-sm'>No {tab} plumbers.</p>}
            {list.map((p) => <PlumberCard key={p._id} p={p} onReview={review} />)}
        </div>
    )
}

export default AdminHome
