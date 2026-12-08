/* End-to-end test of the whole ride flow. Needs MongoDB, the backend on :3000 and IRO on :8000
   (see dev-tools/run-e2e.sh, which starts mock versions of everything). */
const axios = require('axios');
const { io } = require('socket.io-client');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const api = axios.create({ baseURL: BASE, validateStatus: () => true });
const auth = (t) => ({ headers: { Authorization: `Bearer ${t}` } });
const uniq = Date.now().toString(36);
let passed = 0, failed = 0;

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name} ${extra}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function waitFor(socket, event, ms = 4000) {
  return new Promise((res) => {
    const t = setTimeout(() => res(null), ms);
    socket.once(event, (d) => { clearTimeout(t); res(d); });
  });
}
const connect = () => new Promise((res) => { const s = io(BASE); s.on('connect', () => res(s)); });

(async () => {
  console.log('auth');
  const userBody = { fullname: { firstname: 'Asha', lastname: 'Rao' }, email: `asha${uniq}@test.com`, password: 'secret123' };
  let r = await api.post('/users/register', userBody);
  check('user register 201', r.status === 201 && r.data.token, JSON.stringify(r.data));
  const userToken = r.data.token, userId = r.data.user?._id;
  r = await api.post('/users/register', userBody);
  check('duplicate user rejected (400)', r.status === 400);
  r = await api.post('/users/register', { ...userBody, email: 'bad' });
  check('bad email rejected (400) with message', r.status === 400 && r.data.message);
  r = await api.post('/users/login', { email: userBody.email.toUpperCase(), password: 'secret123' });
  check('user login (case-insensitive email)', r.status === 200 && r.data.token);
  r = await api.post('/users/login', { email: userBody.email, password: 'wrong-pass' });
  check('wrong password 401', r.status === 401);
  r = await api.get('/users/profile', auth(userToken));
  check('user profile', r.status === 200 && r.data.email === userBody.email);
  r = await api.get('/users/profile');
  check('profile without token 401', r.status === 401);

  const mkCaptain = async (type, n) => api.post('/captains/register', {
    fullname: { firstname: `Cap${n}`, lastname: 'Driver' }, email: `cap${n}${uniq}@test.com`, password: 'secret123',
    vehicle: { color: 'white', plate: `TN01AB${1000 + n}`, capacity: 4, vehicleType: type },
  });
  r = await mkCaptain('car', 1); check('captain (car) register', r.status === 201, JSON.stringify(r.data));
  const cap1 = { token: r.data.token, id: r.data.captain?._id };
  r = await mkCaptain('moto', 2); check('captain (moto) register', r.status === 201 && r.data.captain.vehicle.vehicleType === 'moto', JSON.stringify(r.data));
  const cap2 = { token: r.data.token, id: r.data.captain?._id };
  r = await mkCaptain('motorcycle', 3); check('legacy "motorcycle" accepted and stored as moto', r.status === 201 && r.data.captain.vehicle.vehicleType === 'moto');
  r = await api.get('/captains/profile', auth(cap1.token));
  check('captain profile', r.status === 200 && r.data.captain._id === cap1.id);
  r = await api.get('/users/profile', auth(cap1.token));
  check('captain token rejected on user route (401)', r.status === 401);
  r = await api.get('/captains/profile', auth(userToken));
  check('user token rejected on captain route (401)', r.status === 401);

  console.log('maps');
  r = await api.get('/maps/get-suggestions', { ...auth(userToken), params: { input: 'Chennai Central' } });
  check('suggestions', r.status === 200 && r.data.length > 0, JSON.stringify(r.data));
  r = await api.get('/maps/get-suggestions', { ...auth(cap1.token), params: { input: 'Egmore' } });
  check('captain can use maps routes too', r.status === 200 && r.data.length > 0);
  const pickup = 'Chennai Central railway station', dest = 'MA Chidambaram Stadium, Chepauk';
  r = await api.get('/maps/get-coordinates', { ...auth(userToken), params: { address: pickup } });
  check('coordinates', r.status === 200 && r.data.ltd > 13);
  r = await api.get('/maps/get-route', { ...auth(userToken), params: { origin: pickup, destination: dest } });
  check('route has path + segments', r.status === 200 && r.data.path.length > 1 && r.data.segments.length > 0);
  r = await api.get('/maps/get-route', { ...auth(userToken), params: { origin: pickup, destination: 'zzzzzz qqqqq nowhere' } });
  check('unknown address -> 404 with message', r.status === 404 && r.data.message, JSON.stringify(r.data));
  r = await api.get('/rides/get-fare', { ...auth(userToken), params: { pickup, destination: dest } });
  check('fare for all vehicle types', r.status === 200 && r.data.car > 0 && r.data.moto > 0 && r.data.auto > 0, JSON.stringify(r.data));
  const fare = r.data;

  console.log('ride flow');
  const userSock = await connect(), c1Sock = await connect(), c2Sock = await connect();
  userSock.emit('join', { userType: 'user', userId });
  c1Sock.emit('join', { userType: 'captain', userId: cap1.id });
  c2Sock.emit('join', { userType: 'captain', userId: cap2.id });
  // real GPS far away from the (simulated) service area -> fallback puts them at the area centre
  c1Sock.emit('update-location-captain', { userId: cap1.id, location: { ltd: 15.8281, lng: 78.0373 } });
  c2Sock.emit('update-location-captain', { userId: cap2.id, location: { ltd: 15.8281, lng: 78.0373 } });
  await sleep(2500);

  const gotNew = waitFor(c1Sock, 'new-ride');
  const motoGotNew = waitFor(c2Sock, 'new-ride', 1500);
  r = await api.post('/rides/create', { pickup, destination: dest, vehicleType: 'car' }, auth(userToken));
  check('create ride 201 + otp for the user', r.status === 201 && /^\d{6}$/.test(r.data.otp) && r.data.fare === fare.car, JSON.stringify(r.data));
  const ride = r.data;
  check('payment defaults to cash', ride.paymentMethod === 'cash');
  const newRide = await gotNew;
  check('car captain receives new-ride', !!newRide && newRide._id === ride._id);
  check('new-ride does not leak the otp', newRide && newRide.otp === undefined);
  check('new-ride carries the user name', newRide?.user?.fullname?.firstname === 'Asha');
  check('moto captain does NOT receive a car ride', (await motoGotNew) === null);

  const confirmed = waitFor(userSock, 'ride-confirmed');
  r = await api.post('/rides/confirm', { rideId: ride._id }, auth(cap1.token));
  check('captain confirms (200)', r.status === 200 && r.data.status === 'accepted', JSON.stringify(r.data));
  const conf = await confirmed;
  check('user gets ride-confirmed with captain + otp', conf?.captain?.vehicle?.plate && conf.otp === ride.otp);
  r = await api.post('/rides/confirm', { rideId: ride._id }, auth(cap2.token));
  check('second captain cannot take the same ride (409)', r.status === 409, JSON.stringify(r.data));

  r = await api.get('/rides/start-ride', { ...auth(cap1.token), params: { rideId: ride._id, otp: '000000' } });
  check('wrong otp rejected (400)', r.status === 400, JSON.stringify(r.data));
  r = await api.get('/rides/start-ride', { ...auth(cap2.token), params: { rideId: ride._id, otp: ride.otp } });
  check('other captain cannot start it (403)', r.status === 403, JSON.stringify(r.data));
  const started = waitFor(userSock, 'ride-started');
  r = await api.get('/rides/start-ride', { ...auth(cap1.token), params: { rideId: ride._id, otp: ride.otp } });
  check('start ride with correct otp', r.status === 200 && r.data.status === 'ongoing', JSON.stringify(r.data));
  check('user gets ride-started', !!(await started));
  r = await api.post('/rides/cancel', { rideId: ride._id }, auth(userToken));
  check('ongoing ride cannot be cancelled (400)', r.status === 400);

  const ended = waitFor(userSock, 'ride-ended');
  r = await api.post('/rides/end-ride', { rideId: ride._id }, auth(cap1.token));
  check('end ride', r.status === 200 && r.data.status === 'completed', JSON.stringify(r.data));
  check('user gets ride-ended', !!(await ended));

  console.log('cancel + no drivers');
  const gotNew2 = waitFor(c2Sock, 'new-ride');
  r = await api.post('/rides/create', { pickup, destination: dest, vehicleType: 'moto', paymentMethod: 'upi' }, auth(userToken));
  const ride2 = r.data;
  check('UPI payment stored on the ride', ride2.paymentMethod === 'upi');
  check('moto captain receives the moto ride', !!(await gotNew2));
  const cancelled = waitFor(c2Sock, 'ride-cancelled');
  r = await api.post('/rides/confirm', { rideId: ride2._id }, auth(cap2.token));
  check('moto captain confirms', r.status === 200, r.status + ' ' + JSON.stringify(r.data));
  r = await api.post('/rides/cancel', { rideId: ride2._id }, auth(userToken));
  check('user cancels an accepted ride', r.status === 200 && r.data.status === 'cancelled', r.status + ' ' + JSON.stringify(r.data));
  check('captain gets ride-cancelled', !!(await cancelled));

  const unavailable = waitFor(userSock, 'ride-unavailable');
  r = await api.post('/rides/create', { pickup, destination: dest, vehicleType: 'auto' }, auth(userToken));
  check('ride created even with no auto captain', r.status === 201);
  const un = await unavailable;
  check('user gets ride-unavailable when no captain of that type is online', !!un);
  check('...with a reason that names the vehicle type and the types that are online', /Auto captain is online/.test(un?.message || '') && /moto/.test(un.message), un?.message);

  r = await api.post('/rides/create', { pickup, destination: dest, vehicleType: 'auto', paymentMethod: 'bitcoin' }, auth(userToken));
  check('invalid payment method 400', r.status === 400);
  r = await api.post('/rides/create', { pickup, destination: dest, vehicleType: 'plane' }, auth(userToken));
  check('invalid vehicle type 400', r.status === 400);

  console.log('logout');
  r = await api.get('/users/logout', auth(userToken));
  check('user logout', r.status === 200);
  r = await api.get('/users/profile', auth(userToken));
  check('token blacklisted after logout', r.status === 401);
  r = await api.get('/captains/logout', auth(cap1.token));
  check('captain logout', r.status === 200);

  [ userSock, c1Sock, c2Sock ].forEach((s) => s.close());
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
