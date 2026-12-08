/* UI test: renders the real app against a running backend (see ../dev-tools/run-ui-test.sh). */
import React from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import { io } from 'socket.io-client'
import App from '../src/App'
import UserContext from '../src/context/UserContext'
import CaptainContext from '../src/context/CapatainContext'
import SocketProvider from '../src/context/SocketContext'

const API = 'http://localhost:3000'
const uniq = Date.now().toString(36)

function renderApp(path) {
  return render(
    <CaptainContext><UserContext><SocketProvider>
      <MemoryRouter initialEntries={[ path ]}><App /></MemoryRouter>
    </SocketProvider></UserContext></CaptainContext>
  )
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => { cleanup(); localStorage.clear() })

describe('user app', () => {
  it('shows an error for wrong credentials', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.type(screen.getByPlaceholderText('email@example.com'), 'nobody@test.com')
    await user.type(screen.getByPlaceholderText('password'), 'wrongpass')
    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(await screen.findByText('Invalid email or password')).toBeTruthy()
  })

  it('signs up, searches places, shows fares, and reports "no drivers" when none are online', async () => {
    const user = userEvent.setup()
    renderApp('/signup')
    await user.type(screen.getByPlaceholderText('First name'), 'Meera')
    await user.type(screen.getByPlaceholderText('Last name'), 'Iyer')
    await user.type(screen.getByPlaceholderText('email@example.com'), `meera${uniq}@test.com`)
    await user.type(screen.getByPlaceholderText('password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Find a trip')).toBeTruthy()
    expect(localStorage.getItem('user-token')).toBeTruthy()

    await user.type(screen.getByPlaceholderText('Add a pick-up location'), 'Chennai Central')
    await user.click(await screen.findByText('Chennai Central railway station', {}, { timeout: 5000 }))
    expect(screen.getByPlaceholderText('Add a pick-up location').value).toBe('Chennai Central railway station')

    await user.type(screen.getByPlaceholderText('Enter your destination'), 'Chidambaram Stadium')
    await user.click(await screen.findByText('MA Chidambaram Stadium, Chepauk', {}, { timeout: 5000 }))

    await user.click(screen.getByRole('button', { name: 'Find Trip' }))
    await waitFor(() => expect(screen.getAllByText(/^₹\d+$/).length).toBeGreaterThanOrEqual(3), { timeout: 8000 })

    // choose UberGo, confirm; nobody is online -> the user is told
    await user.click(screen.getByText('UberGo'))
    for (const m of [ 'Cash', 'UPI', 'Card', 'Wallet' ]) expect(screen.getByRole('button', { name: m })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'UPI' }))
    expect(screen.getAllByText('UPI').length).toBeGreaterThan(1) // selector + summary row
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText(/No captain is online/, {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getByText('No drivers available')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('shows every stage of a booking: searching -> booked -> in ride -> completed', async () => {
    const user = userEvent.setup()
    const u = await axios.post(`${API}/users/register`, { fullname: { firstname: 'Nia', lastname: 'Bose' }, email: `nia${uniq}@test.com`, password: 'secret123' })
    localStorage.setItem('user-token', u.data.token)
    // a captain (API client + socket) that is online
    const c = await axios.post(`${API}/captains/register`, {
      fullname: { firstname: 'Omar', lastname: 'Ali' }, email: `omar${uniq}@test.com`, password: 'secret123',
      vehicle: { color: 'blue', plate: 'TN02AA0001', capacity: 4, vehicleType: 'car' } })
    const cAuth = { headers: { Authorization: `Bearer ${c.data.token}` } }
    const cSock = io(API)
    await new Promise((res) => cSock.on('connect', res))
    cSock.emit('join', { userType: 'captain', userId: c.data.captain._id })
    cSock.emit('update-location-captain', { userId: c.data.captain._id, location: null })
    const newRide = new Promise((res) => cSock.once('new-ride', res))

    renderApp('/home')
    await screen.findByText('Find a trip')
    await sleep(2500)
    await user.type(screen.getByPlaceholderText('Add a pick-up location'), 'Chennai Central')
    await user.click(await screen.findByText('Chennai Central railway station', {}, { timeout: 5000 }))
    await user.type(screen.getByPlaceholderText('Enter your destination'), 'Chidambaram Stadium')
    await user.click(await screen.findByText('MA Chidambaram Stadium, Chepauk', {}, { timeout: 5000 }))
    await user.click(screen.getByRole('button', { name: 'Find Trip' }))
    await waitFor(() => expect(screen.getAllByText(/^₹\d+$/).length).toBeGreaterThanOrEqual(3), { timeout: 8000 })
    await user.click(screen.getByText('UberGo'))
    await user.click(screen.getByRole('button', { name: 'Card' }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Looking for a Driver')).toBeTruthy()
    expect(screen.getByText('Searching for nearby drivers...')).toBeTruthy()

    const ride = await newRide
    const accepted = await axios.post(`${API}/rides/confirm`, { rideId: ride._id }, cAuth)
    expect(await screen.findByText(/Booked! Omar is on the way/, {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getAllByText(accepted.data.otp).length).toBeGreaterThan(0)

    await axios.get(`${API}/rides/start-ride`, { ...cAuth, params: { rideId: ride._id, otp: accepted.data.otp } })
    expect(await screen.findByText(/Ride in progress/, {}, { timeout: 8000 })).toBeTruthy()
    expect(screen.getAllByText('Card').length).toBeGreaterThan(0)

    await axios.post(`${API}/rides/end-ride`, { rideId: ride._id }, cAuth)
    expect(await screen.findByText('Ride completed', {}, { timeout: 8000 })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(await screen.findByText('Find a trip')).toBeTruthy()
    cSock.close()
  })

  it('validates empty trip input', async () => {
    const user = userEvent.setup()
    const r = await axios.post(`${API}/users/register`, { fullname: { firstname: 'Tara', lastname: 'N' }, email: `tara${uniq}@test.com`, password: 'secret123' })
    localStorage.setItem('user-token', r.data.token)
    renderApp('/home')
    await screen.findByText('Find a trip')
    await user.click(screen.getByRole('button', { name: 'Find Trip' }))
    expect(await screen.findByText('Enter a pick-up and a destination')).toBeTruthy()
  })

  it('logout clears the session', async () => {
    const r = await axios.post(`${API}/users/register`, { fullname: { firstname: 'Lena', lastname: 'K' }, email: `lena${uniq}@test.com`, password: 'secret123' })
    localStorage.setItem('user-token', r.data.token)
    renderApp('/user/logout')
    await waitFor(() => expect(screen.getByPlaceholderText('email@example.com')).toBeTruthy())
    expect(localStorage.getItem('user-token')).toBeNull()
    const again = await axios.get(`${API}/users/profile`, { headers: { Authorization: `Bearer ${r.data.token}` }, validateStatus: () => true })
    expect(again.status).toBe(401)
  })
})

describe('captain app', () => {
  it('signs up (moto), gets a ride request, accepts, starts with OTP and finishes it', async () => {
    const user = userEvent.setup()
    renderApp('/captain-signup')
    await user.type(screen.getByPlaceholderText('First name'), 'Ravi')
    await user.type(screen.getByPlaceholderText('Last name'), 'Kumar')
    await user.type(screen.getByPlaceholderText('email@example.com'), `ravi${uniq}@test.com`)
    await user.type(screen.getByPlaceholderText('password'), 'secret123')
    await user.type(screen.getByPlaceholderText('Vehicle Color'), 'black')
    await user.type(screen.getByPlaceholderText('Vehicle Plate'), 'TN09XY1234')
    await user.type(screen.getByPlaceholderText('Vehicle Capacity'), '1')
    fireEvent.change(screen.getByDisplayValue('Select Vehicle Type'), { target: { value: 'moto' } })
    await user.click(screen.getByRole('button', { name: 'Create Captain Account' }))
    expect(await screen.findByText('Earned', {}, { timeout: 8000 })).toBeTruthy()
    expect(localStorage.getItem('captain-token')).toBeTruthy()
    await sleep(2500) // socket join + location

    // a passenger (separate API client + socket) orders a moto
    const p = await axios.post(`${API}/users/register`, { fullname: { firstname: 'Pia', lastname: 'Shah' }, email: `pia${uniq}@test.com`, password: 'secret123' })
    const pSock = io(API)
    await new Promise((res) => pSock.on('connect', res))
    pSock.emit('join', { userType: 'user', userId: p.data.user._id })
    await sleep(500)
    const started = new Promise((res) => pSock.once('ride-started', res))
    const created = await axios.post(`${API}/rides/create`,
      { pickup: 'Chennai Central railway station', destination: 'MA Chidambaram Stadium, Chepauk', vehicleType: 'moto' },
      { headers: { Authorization: `Bearer ${p.data.token}` } })

    expect(await screen.findByText('New Ride Available!', {}, { timeout: 8000 })).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('Pia Shah').length).toBeGreaterThan(0))
    await user.click(screen.getByRole('button', { name: 'Accept' }))

    const otpInput = await screen.findByPlaceholderText('Enter OTP from the passenger')
    await user.type(otpInput, '000000')
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText(/Invalid OTP/)).toBeTruthy()

    await user.clear(otpInput)
    await user.type(otpInput, created.data.otp)
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Complete Ride', {}, { timeout: 8000 })).toBeTruthy()
    expect(await started).toBeTruthy()

    await user.click(screen.getByText('Complete Ride'))
    await user.click(await screen.findByRole('button', { name: 'Finish Ride' }))
    expect(await screen.findByText('Earned', {}, { timeout: 8000 })).toBeTruthy() // back on the captain home
    pSock.close()
  })

  it('logout works', async () => {
    const r = await axios.post(`${API}/captains/register`, {
      fullname: { firstname: 'Dev', lastname: 'Singh' }, email: `dev${uniq}@test.com`, password: 'secret123',
      vehicle: { color: 'red', plate: 'TN01ZZ9999', capacity: 4, vehicleType: 'car' } })
    localStorage.setItem('captain-token', r.data.token)
    renderApp('/captain/logout')
    await waitFor(() => expect(screen.getByText('Register as a Captain')).toBeTruthy())
    expect(localStorage.getItem('captain-token')).toBeNull()
  })
})
