/* UI tests: render the real LeakLens screens against a running backend (see ../dev-tools/run-ui-test.sh). */
import React from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import { io } from 'socket.io-client'
import App from '../src/App'
import UserContext from '../src/context/UserContext'
import PlumberContext from '../src/context/PlumberContext'
import SocketProvider from '../src/context/SocketContext'

const API = 'http://localhost:3000'
const uniq = Date.now().toString(36)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const bearer = (t) => ({ headers: { Authorization: `Bearer ${t}` } })
const ADDRESS = 'Egmore railway station'

function renderApp(path) {
  return render(
    <PlumberContext><UserContext><SocketProvider>
      <MemoryRouter initialEntries={[ path ]}><App /></MemoryRouter>
    </SocketProvider></UserContext></PlumberContext>
  )
}

let admin
async function adminToken() {
  if (!admin) admin = (await axios.post(`${API}/admin/login`, { email: 'admin@leaklens.in', password: 'admin123' })).data.token
  return admin
}
async function makeCustomer(name) {
  const r = await axios.post(`${API}/users/register`, { fullname: { firstname: name, lastname: 'Test' }, email: `${name.toLowerCase()}${uniq}@test.com`, phone: '9876543210', password: 'secret123' })
  return { token: r.data.token, id: r.data.user._id }
}
function plumberForm(name, n) {
  const f = new FormData()
  Object.entries({ firstname: name, lastname: 'Kumar', email: `${name.toLowerCase()}${uniq}@test.com`, password: 'secret123', phone: `98765432${10 + n}`, idNumber: `AADH${n}000`, experienceYears: '5' }).forEach(([ k, v ]) => f.append(k, v))
  f.append('idDocument', new Blob([ 'id' ], { type: 'image/png' }), 'id.png')
  f.append('tradeProof', new Blob([ 'cert' ], { type: 'application/pdf' }), 'cert.pdf')
  return f
}
async function makePlumber(name, n, approve = true) {
  const r = await axios.post(`${API}/plumbers/register`, plumberForm(name, n))
  const p = { token: r.data.token, id: r.data.plumber._id }
  if (approve) await axios.post(`${API}/admin/plumbers/${p.id}/approve`, {}, bearer(await adminToken()))
  return p
}
// an online plumber without a UI: a socket that joined and reported a (far away) GPS position
async function onlineSocket(plumber) {
  const s = io(API)
  await new Promise((res) => s.on('connect', res))
  s.emit('join', { userType: 'plumber', userId: plumber.id })
  s.emit('update-location-plumber', { userId: plumber.id, location: { ltd: 15.8281, lng: 78.0373 } })
  await sleep(2500)
  return s
}

beforeEach(() => { cleanup(); localStorage.clear() })

describe('customer', () => {
  it('shows an error for wrong credentials', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.type(screen.getByPlaceholderText('email@example.com'), 'nobody@test.com')
    await user.type(screen.getByPlaceholderText('password'), 'wrongpass')
    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(await screen.findByText('Invalid email or password')).toBeTruthy()
  })

  it('signs up, gets a report with a transparent price, books, and is told when no plumber is online', async () => {
    const user = userEvent.setup()
    renderApp('/signup')
    await user.type(screen.getByPlaceholderText('First name'), 'Meera')
    await user.type(screen.getByPlaceholderText('Last name'), 'Iyer')
    await user.type(screen.getByPlaceholderText('email@example.com'), `meera${uniq}@test.com`)
    await user.type(screen.getByPlaceholderText('password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText("What's the problem?")).toBeTruthy()
    expect(localStorage.getItem('user-token')).toBeTruthy()

    const estimateBtn = screen.getByRole('button', { name: 'Get estimate' })
    expect(estimateBtn.disabled).toBe(true)
    await user.type(screen.getByPlaceholderText(/e\.g\. Water is dripping/), 'Pipe burst and water gushing in my bathroom, urgent')
    await user.type(screen.getByPlaceholderText('Where is the problem? (address)'), 'Egmore')
    await user.click(await screen.findByText(ADDRESS, {}, { timeout: 5000 }))
    expect(await screen.findByText(/No plumbers available nearby right now/, {}, { timeout: 5000 })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Get estimate' }))
    expect(await screen.findByText('Probable cause', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText('Burst pipe / heavy water flow')).toBeTruthy()
    expect(screen.getByText('Emergency')).toBeTruthy()
    expect(screen.getByText('What the plumber will do')).toBeTruthy()
    expect(screen.getByText('Base price')).toBeTruthy()
    expect(screen.getByText(/Platform fee \(5%\)/)).toBeTruthy()
    expect(screen.getByText('You pay')).toBeTruthy()
    for (const m of [ 'Cash', 'UPI', 'Card', 'Wallet' ]) expect(screen.getByRole('button', { name: m })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'UPI' }))

    await user.click(screen.getByRole('button', { name: /Book a plumber/ }))
    expect(await screen.findByText('No plumber available', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(/No plumber is online/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('can use the demo location, and reports an address that does not exist before showing a price', async () => {
    const user = userEvent.setup()
    const c = await makeCustomer('Ira')
    localStorage.setItem('user-token', c.token)
    renderApp('/home')
    await screen.findByText("What's the problem?")
    await user.type(screen.getByPlaceholderText(/e\.g\. Water is dripping/), 'Tap is dripping in the kitchen')
    await user.type(screen.getByPlaceholderText('Where is the problem? (address)'), 'zzzzzz qqqqq nowhere')
    expect(await screen.findByText(/No matching place in the service area/, {}, { timeout: 5000 })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Get estimate' }))
    expect(await screen.findByText(/Address not found inside the service area/, {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.queryByText('Probable cause')).toBeNull()

    await user.click(await screen.findByRole('button', { name: /Use a demo location/ }, { timeout: 5000 }))
    expect(screen.getByPlaceholderText('Where is the problem? (address)').value).toMatch(/^13\.\d+,80\.\d+$/)
    await user.click(screen.getByRole('button', { name: 'Get estimate' }))
    expect(await screen.findByText('Probable cause', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText('Leaking / dripping tap')).toBeTruthy()
  })

  it('shows nearby plumbers, then every stage of a booking: searching -> booked -> arrived -> work -> done -> rating', async () => {
    const user = userEvent.setup()
    const plumber = await makePlumber('Ravi', 1)
    const pSock = await onlineSocket(plumber)
    const offers = []
    pSock.on('new-job', (j) => offers.push(j))

    const c = await makeCustomer('Nia')
    localStorage.setItem('user-token', c.token)
    renderApp('/home')
    await screen.findByText("What's the problem?")
    await sleep(1500)
    await user.click(screen.getByRole('button', { name: /^My kitchen tap is dripping/ }))
    await user.type(screen.getByPlaceholderText('Where is the problem? (address)'), 'Egmore')
    await user.click(await screen.findByText(ADDRESS, {}, { timeout: 5000 }))
    expect(await screen.findByText(/1 verified plumber available nearby - nearest about \d+ min away/, {}, { timeout: 8000 })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Get estimate' }))
    await screen.findByText('Probable cause')
    await user.click(screen.getByRole('button', { name: 'Card' }))
    await user.click(screen.getByRole('button', { name: /Book a plumber/ }))

    expect(await screen.findByText('Finding a verified plumber...')).toBeTruthy()
    await waitFor(() => expect(offers.length).toBe(1), { timeout: 8000 })

    const pAuth = bearer(plumber.token)
    await axios.post(`${API}/jobs/accept`, { jobId: offers[ 0 ]._id }, pAuth)
    expect(await screen.findByText(/Booked! Ravi is on the way/, {}, { timeout: 8000 })).toBeTruthy()
    const mine = (await axios.get(`${API}/jobs/${offers[ 0 ]._id}`, bearer(c.token))).data
    expect(screen.getAllByText(mine.otp).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: /Call/ }).getAttribute('href')).toMatch(/^tel:\d{10}$/)

    await axios.post(`${API}/jobs/arrived`, { jobId: mine._id }, pAuth)
    expect(await screen.findByText('Your plumber has arrived', {}, { timeout: 8000 })).toBeTruthy()
    await axios.get(`${API}/jobs/start`, { ...pAuth, params: { jobId: mine._id, otp: mine.otp } })
    expect(await screen.findByText('Work in progress', {}, { timeout: 8000 })).toBeTruthy()
    await axios.post(`${API}/jobs/complete`, { jobId: mine._id }, pAuth)
    expect(await screen.findByText('Job completed', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(/Paid via Card/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: '4 stars' }))
    await user.click(screen.getByRole('button', { name: 'Submit rating' }))
    expect(await screen.findByText(/Thanks for rating/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(await screen.findByText("What's the problem?")).toBeTruthy()
    pSock.close()
  })

  it('logout ends the session', async () => {
    const c = await makeCustomer('Lena')
    localStorage.setItem('user-token', c.token)
    renderApp('/user/logout')
    await waitFor(() => expect(screen.getByPlaceholderText('email@example.com')).toBeTruthy())
    expect(localStorage.getItem('user-token')).toBeNull()
    const again = await axios.get(`${API}/users/profile`, { ...bearer(c.token), validateStatus: () => true })
    expect(again.status).toBe(401)
  })
})

describe('plumber', () => {
  it('applies with documents, sees "pending", and is told live when an admin approves', async () => {
    const user = userEvent.setup()
    renderApp('/plumber-signup')
    await user.type(screen.getByPlaceholderText('First name'), 'Sanjay')
    await user.type(screen.getByPlaceholderText('Last name'), 'Das')
    await user.type(screen.getByPlaceholderText('email@example.com'), `sanjay${uniq}@test.com`)
    await user.type(screen.getByPlaceholderText('10-digit mobile'), '9876500011')
    await user.type(screen.getByPlaceholderText('password'), 'secret123')
    await user.type(screen.getByPlaceholderText('ID number'), 'AADH7777')
    await user.type(screen.getByPlaceholderText('Years of experience'), '8')

    await user.click(screen.getByRole('button', { name: 'Submit for verification' }))
    expect(await screen.findByText('Upload both your ID document and your trade proof')).toBeTruthy()

    await user.upload(screen.getByLabelText('ID document'), new File([ 'id' ], 'id.png', { type: 'image/png' }))
    await user.upload(screen.getByLabelText('Trade proof'), new File([ 'cert' ], 'cert.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Submit for verification' }))
    expect(await screen.findByText('Verification pending', {}, { timeout: 8000 })).toBeTruthy()
    expect(localStorage.getItem('plumber-token')).toBeTruthy()
    await sleep(2000) // socket join

    const me = (await axios.get(`${API}/plumbers/profile`, bearer(localStorage.getItem('plumber-token')))).data.plumber
    await axios.post(`${API}/admin/plumbers/${me._id}/approve`, {}, bearer(await adminToken()))
    expect(await screen.findByText(/Verified/, {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.queryByText('Verification pending')).toBeNull()
    await axios.get(`${API}/plumbers/logout`, bearer(localStorage.getItem('plumber-token'))) // go offline for the next tests
  })

  it('gets a job offer, accepts it, arrives, starts with the customer OTP and completes it', async () => {
    const user = userEvent.setup()
    const plumber = await makePlumber('Karan', 2)
    localStorage.setItem('plumber-token', plumber.token)
    renderApp('/plumber-home')
    expect(await screen.findByText(/Verified/, {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(/You are online/)).toBeTruthy()
    await sleep(2500) // join + position

    const c = await makeCustomer('Omar')
    const created = (await axios.post(`${API}/jobs/create`, { address: ADDRESS, description: 'Toilet is clogged and the water is rising', paymentMethod: 'wallet' }, bearer(c.token))).data

    expect(await screen.findByText('New job: Blocked toilet / commode', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(/You earn ₹/)).toBeTruthy()
    expect(screen.getByText(/Wallet/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Head to the customer', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(ADDRESS, { exact: false })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: "I've arrived" }))

    const otpInput = await screen.findByPlaceholderText('Enter OTP from the customer')
    expect(screen.getByRole('button', { name: 'Start job' }).disabled).toBe(true)
    await user.type(otpInput, '000000')
    await user.click(screen.getByRole('button', { name: 'Start job' }))
    expect(await screen.findByText(/Invalid OTP/)).toBeTruthy()
    await user.clear(otpInput)
    await user.type(otpInput, created.otp)
    await user.click(screen.getByRole('button', { name: 'Start job' }))

    expect(await screen.findByText('Job in progress', {}, { timeout: 8000 })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Complete job/ }))
    expect(await screen.findByText('Job complete', {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText(/You earned ₹/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(await screen.findByText('1', { selector: 'div.text-lg' }, { timeout: 8000 })).toBeTruthy() // jobs done
  })

  it('logout works', async () => {
    const p = await makePlumber('Dev', 3, false)
    localStorage.setItem('plumber-token', p.token)
    renderApp('/plumber/logout')
    await waitFor(() => expect(screen.getByText('Plumber login')).toBeTruthy())
    expect(localStorage.getItem('plumber-token')).toBeNull()
  })
})

describe('admin', () => {
  it('logs in, sees a plumber waiting for review and approves him', async () => {
    const user = userEvent.setup()
    await makePlumber('Zoravar', 4, false)
    renderApp('/admin-login')
    await user.type(screen.getByPlaceholderText('admin email'), 'admin@leaklens.in')
    await user.type(screen.getByPlaceholderText('admin password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(await screen.findByText('Invalid admin credentials')).toBeTruthy()
    await user.clear(screen.getByPlaceholderText('admin password'))
    await user.type(screen.getByPlaceholderText('admin password'), 'admin123')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByText('Awaiting review')).toBeTruthy()
    const name = await screen.findByText('Zoravar Kumar', {}, { timeout: 8000 })
    const card = name.closest('div.bg-white')
    expect(within(card).getByText('AADH4000')).toBeTruthy()
    expect(within(card).getByRole('button', { name: /View ID/ })).toBeTruthy()
    await user.click(within(card).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(screen.queryByText('Zoravar Kumar')).toBeNull(), { timeout: 8000 })
    await user.click(screen.getByRole('button', { name: 'approved' }))
    expect(await screen.findByText('Zoravar Kumar', {}, { timeout: 8000 })).toBeTruthy()
  })
})
