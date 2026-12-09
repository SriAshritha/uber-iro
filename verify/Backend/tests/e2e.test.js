/* End-to-end test of LeakLens: verification, diagnosis, nearby plumbers, booking, live tracking, commission.
   Needs MongoDB + the backend on :3000 + IRO on :8000 (dev-tools/run-e2e.sh starts mock versions of everything). */
const axios = require('axios');
const { io } = require('socket.io-client');
const { SAMPLES } = require('../data/issues.catalog');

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
const collect = (socket, event) => { const got = []; socket.on(event, (d) => got.push(d)); return got; };
const connect = () => new Promise((res) => { const s = io(BASE); s.on('connect', () => res(s)); });

function plumberForm(n, over = {}, withFiles = true) {
  const f = new FormData();
  const fields = { firstname: `Plumb${n}`, lastname: 'Kumar', email: `plumber${n}${uniq}@test.com`, password: 'secret123', phone: `98765432${10 + n}`,
    idNumber: `AADH${1000 + n}`, licenseNumber: `ITI-${n}`, experienceYears: '6', ...over };
  Object.entries(fields).forEach(([ k, v ]) => v !== undefined && f.append(k, v));
  if (withFiles) {
    f.append('idDocument', new Blob([ 'fake id image' ], { type: 'image/png' }), 'id.png');
    f.append('tradeProof', new Blob([ '%PDF-1.4 fake' ], { type: 'application/pdf' }), 'cert.pdf');
  }
  return f;
}

(async () => {
  console.log('customers');
  const userBody = { fullname: { firstname: 'Asha', lastname: 'Rao' }, email: `asha${uniq}@test.com`, password: 'secret123', phone: '9876543210' };
  let r = await api.post('/users/register', userBody);
  check('customer register 201', r.status === 201 && r.data.token, JSON.stringify(r.data));
  const userToken = r.data.token, userId = r.data.user?._id;
  r = await api.post('/users/register', userBody);
  check('duplicate customer rejected (400)', r.status === 400);
  r = await api.post('/users/register', { ...userBody, email: 'x@test.com', phone: '12345' });
  check('bad phone rejected with message', r.status === 400 && /10-digit/.test(r.data.message), JSON.stringify(r.data));
  r = await api.post('/users/login', { email: userBody.email.toUpperCase(), password: 'secret123' });
  check('customer login (case-insensitive e-mail)', r.status === 200 && r.data.token);
  r = await api.post('/users/login', { email: userBody.email, password: 'wrong-pass' });
  check('wrong password 401', r.status === 401);
  r = await api.get('/users/profile', auth(userToken));
  check('customer profile', r.status === 200 && r.data.email === userBody.email);
  r = await api.get('/users/profile');
  check('profile without token 401', r.status === 401);
  const other = await api.post('/users/register', { fullname: { firstname: 'Other', lastname: 'Person' }, email: `other${uniq}@test.com`, password: 'secret123' });

  console.log('plumber sign-up + admin verification');
  r = await api.post('/plumbers/register', plumberForm(1, {}, false));
  check('sign-up without documents rejected (400)', r.status === 400 && /document/i.test(r.data.message), JSON.stringify(r.data));
  r = await api.post('/plumbers/register', plumberForm(1, { phone: '555' }));
  check('sign-up with bad phone rejected', r.status === 400 && /10-digit/.test(r.data.message));
  const plumbers = {};
  for (const n of [ 1, 2, 3 ]) {
    r = await api.post('/plumbers/register', plumberForm(n));
    check(`plumber ${n} sign-up (pending verification)`, r.status === 201 && r.data.plumber.verification.status === 'pending', JSON.stringify(r.data));
    plumbers[ n ] = { token: r.data.token, id: r.data.plumber?._id };
  }
  r = await api.post('/plumbers/register', plumberForm(1));
  check('duplicate plumber rejected', r.status === 400);
  r = await api.post('/plumbers/login', { email: `plumber1${uniq}@test.com`, password: 'secret123' });
  check('plumber login', r.status === 200 && r.data.plumber.verification.status === 'pending');
  r = await api.get('/plumbers/profile', auth(plumbers[ 1 ].token));
  check('plumber profile', r.status === 200 && r.data.plumber._id === plumbers[ 1 ].id && !r.data.plumber.password);
  r = await api.get('/users/profile', auth(plumbers[ 1 ].token));
  check('plumber token rejected on customer route (401)', r.status === 401);
  r = await api.get('/plumbers/profile', auth(userToken));
  check('customer token rejected on plumber route (401)', r.status === 401);

  r = await api.post('/admin/login', { email: 'admin@leaklens.in', password: 'nope' });
  check('wrong admin password 401', r.status === 401);
  r = await api.post('/admin/login', { email: 'admin@leaklens.in', password: 'admin123' });
  check('admin login', r.status === 200 && r.data.token);
  const adminToken = r.data.token;
  r = await api.get('/admin/plumbers?status=pending', auth(userToken));
  check('customer cannot use admin routes (401)', r.status === 401);
  r = await api.get('/admin/plumbers?status=pending', auth(adminToken));
  check('admin sees pending plumbers with details', r.status === 200 && r.data.some((p) => p._id === plumbers[ 1 ].id && p.verification.idNumber), JSON.stringify(r.data).slice(0, 200));
  r = await api.get(`/admin/plumbers/${plumbers[ 1 ].id}/document/idDocument`, { ...auth(adminToken), responseType: 'arraybuffer' });
  check('admin can open the uploaded ID document', r.status === 200 && Buffer.from(r.data).toString() === 'fake id image');
  r = await api.get(`/admin/plumbers/${plumbers[ 1 ].id}/document/tradeProof`, auth(plumbers[ 1 ].token));
  check('plumbers cannot download documents (401)', r.status === 401);

  // sockets for the three plumbers
  const sock = {};
  for (const n of [ 1, 2, 3 ]) {
    sock[ n ] = await connect();
    sock[ n ].emit('join', { userType: 'plumber', userId: plumbers[ n ].id });
    // real GPS far away from the (simulated) service area -> the server places him inside the area
    sock[ n ].emit('update-location-plumber', { userId: plumbers[ n ].id, location: { ltd: 15.8281, lng: 78.0373 } });
  }
  const userSock = await connect();
  userSock.emit('join', { userType: 'user', userId });
  const verified1 = waitFor(sock[ 1 ], 'verification-updated');
  r = await api.post(`/admin/plumbers/${plumbers[ 1 ].id}/approve`, {}, auth(adminToken));
  check('admin approves plumber 1', r.status === 200);
  check('plumber 1 is told live that he is verified', (await verified1)?.status === 'approved');
  r = await api.post(`/admin/plumbers/${plumbers[ 2 ].id}/approve`, {}, auth(adminToken));
  check('admin approves plumber 2', r.status === 200);
  // plumber 3 stays pending
  const p4 = await api.post('/plumbers/register', plumberForm(4));
  r = await api.post(`/admin/plumbers/${p4.data.plumber._id}/reject`, { reason: '' }, auth(adminToken));
  check('reject needs a reason (400)', r.status === 400);
  r = await api.post(`/admin/plumbers/${p4.data.plumber._id}/reject`, { reason: 'ID photo is blurry' }, auth(adminToken));
  check('admin rejects plumber 4 with a reason', r.status === 200);
  r = await api.post('/plumbers/login', { email: `plumber4${uniq}@test.com`, password: 'secret123' });
  check('rejected plumber sees the reason', r.data.plumber.verification.status === 'rejected' && /blurry/.test(r.data.plumber.verification.rejectionReason));
  await sleep(2500);

  console.log('diagnosis (hard-coded catalogue)');
  r = await api.get('/diagnosis/samples', auth(userToken));
  check('sample descriptions available', r.status === 200 && r.data.length === SAMPLES.length);
  let wrong = [];
  for (const s of SAMPLES) {
    const d = await api.post('/diagnosis', { description: s.text }, auth(userToken));
    if (d.data.issueKey !== s.expect) wrong.push(`${s.expect} -> ${d.data.issueKey}`);
  }
  check(`all ${SAMPLES.length} sample descriptions resolve to the expected problem`, wrong.length === 0, wrong.join('; '));
  r = await api.post('/diagnosis', { description: 'Pipe burst in the bathroom, water gushing, urgent' }, auth(userToken));
  const rep = r.data;
  check('report has cause, severity, steps, parts', rep.severity === 'emergency' && rep.cause && rep.fixSteps.length > 2 && rep.parts.length > 0, JSON.stringify(rep).slice(0, 200));
  check('price range brackets the base price', rep.rangeMin <= rep.pricing.basePrice && rep.pricing.basePrice <= rep.rangeMax);
  check('line items add up to the base price (±10 rounding)', Math.abs(rep.lineItems.reduce((a, l) => a + l.amount, 0) - rep.pricing.basePrice) <= 10);
  check('commission both ends: customer pays base+5%, plumber keeps base-10%',
    rep.pricing.total === rep.pricing.basePrice + rep.pricing.customerFee && rep.pricing.plumberEarning === rep.pricing.basePrice - rep.pricing.plumberCommission
    && rep.pricing.customerFeePct === 5 && rep.pricing.plumberCommissionPct === 10);
  r = await api.post('/diagnosis', { issueKey: 'leaking_tap' }, auth(userToken));
  check('picking a problem from the list works', r.status === 200 && r.data.issueKey === 'leaking_tap' && r.data.confidence === 1);
  r = await api.post('/diagnosis', { description: 'hi' }, auth(userToken));
  check('too-short description rejected (400)', r.status === 400);
  r = await api.post('/diagnosis', { description: 'tap dripping' });
  check('diagnosis needs login (401)', r.status === 401);

  console.log('nearby plumbers + tracking data');
  r = await api.get('/maps/coverage', auth(userToken));
  check('coverage (bbox + centre)', r.status === 200 && r.data.center.ltd > 13);
  const address = 'Egmore railway station';
  r = await api.get('/plumbers/nearby', { ...auth(userToken), params: { address } });
  check('2 verified plumbers nearby (pending one is hidden)', r.status === 200 && r.data.count === 2, JSON.stringify(r.data));
  check('nearby has positions, distance and ETA', r.data.plumbers.every((p) => p.ltd && p.distanceKm >= 0 && p.etaMin >= 1) && r.data.nearest.etaMin >= 1);
  check('nearby leaks no personal data', r.data.plumbers.every((p) => !p.email && !p.phone && !p.fullname));

  r = await api.get('/maps/get-coordinates', { ...auth(userToken), params: { address: '13.0700,80.2700' } });
  check('plain coordinates are accepted as an address', r.status === 200 && Math.abs(r.data.ltd - 13.07) < 1e-6 && Math.abs(r.data.lng - 80.27) < 1e-6, JSON.stringify(r.data));
  r = await api.get('/maps/get-coordinates', { ...auth(userToken), params: { address: '15.8281,78.0373' } });
  check('coordinates outside the service area -> 404 with a clear message', r.status === 404 && /outside the service area/.test(r.data.message), JSON.stringify(r.data));
  r = await api.get('/plumbers/nearby', { ...auth(userToken), params: { address: '13.0700,80.2700' } });
  check('nearby plumbers work for a coordinate address', r.status === 200 && r.data.count === 2, JSON.stringify(r.data));
  const { addressVariants } = require('../services/maps.service');
  check('"Chennai Central railway station" is also searched as "Chennai Central"', addressVariants('Chennai Central railway station').includes('Chennai Central'));
  check('a trailing city name alone is never used as a fallback', !addressVariants('Some Lane, Chennai').includes('Chennai'));

  console.log('booking flow');
  const newJob1 = waitFor(sock[ 1 ], 'new-job'), newJob2 = waitFor(sock[ 2 ], 'new-job'), newJob3 = waitFor(sock[ 3 ], 'new-job', 1500);
  r = await api.post('/jobs/create', { address, description: 'Pipe burst in the bathroom, water gushing, urgent', paymentMethod: 'upi' }, auth(userToken));
  check('customer books (201) with otp, price and report', r.status === 201 && /^\d{6}$/.test(r.data.otp) && r.data.total === rep.pricing.total && r.data.report.title === rep.title, JSON.stringify(r.data).slice(0, 300));
  const job = r.data;
  check('payment method stored', job.paymentMethod === 'upi');
  r = await api.post('/jobs/create', { address, description: 'tap dripping' }, auth(userToken));
  check('a second active job is refused (409)', r.status === 409);
  const nj1 = await newJob1, nj2 = await newJob2;
  check('both verified plumbers get the job', nj1?._id === job._id && nj2?._id === job._id);
  check('job offer shows earning (after commission) and distance, but no otp', nj1.plumberEarning === rep.pricing.plumberEarning && nj1.distanceKm >= 0 && nj1.otp === undefined && nj1.customer.fullname.firstname === 'Asha');
  check('the unverified plumber gets nothing', (await newJob3) === null);
  r = await api.post('/jobs/accept', { jobId: job._id }, auth(plumbers[ 3 ].token));
  check('unverified plumber cannot accept (403)', r.status === 403);

  const accepted = waitFor(userSock, 'job-accepted');
  const withdrawn = waitFor(sock[ 2 ], 'job-withdrawn');
  const track = collect(userSock, 'plumber-location'); const ownTrack = collect(sock[ 1 ], 'location-updated');
  r = await api.post('/jobs/accept', { jobId: job._id }, auth(plumbers[ 1 ].token));
  check('plumber 1 accepts (200)', r.status === 200 && r.data.status === 'accepted', JSON.stringify(r.data).slice(0, 200));
  check('accept response hides the otp from the plumber', r.data.otp === undefined && r.data.user.fullname.firstname === 'Asha');
  r = await api.post('/jobs/accept', { jobId: job._id }, auth(plumbers[ 2 ].token));
  check('plumber 2 is too late (409)', r.status === 409);
  const acc = await accepted;
  check('customer gets job-accepted with plumber, otp, distance and ETA', acc?.plumber?.phone && acc.otp === job.otp && acc.plumberEtaMin >= 1 && acc.plumberDistanceKm >= 0, JSON.stringify(acc).slice(0, 300));
  check('other plumbers are told the job is gone', (await withdrawn)?.jobId === job._id);
  await sleep(1500);
  check('live tracking: customer receives moving plumber positions', track.length >= 3 && new Set(track.map((t) => `${t.ltd.toFixed(5)},${t.lng.toFixed(5)}`)).size >= 3, `events=${track.length}`);
  check('the plumber sees his own position moving too', ownTrack.length >= 3);
  r = await api.get('/plumbers/nearby', { ...auth(userToken), params: { address } });
  check('a busy plumber is not counted as nearby any more', r.data.count === 1);

  r = await api.get('/jobs/active', auth(userToken));
  check('customer active job is restored after a reload', r.data.job?._id === job._id && r.data.job.otp === job.otp);
  r = await api.get('/jobs/active', auth(plumbers[ 1 ].token));
  check('plumber active job is restored (no otp)', r.data.job?._id === job._id && r.data.job.otp === undefined);
  r = await api.get(`/jobs/${job._id}`, auth(other.data.token));
  check('another customer cannot read the job (404)', r.status === 404);

  const arrived = waitFor(userSock, 'plumber-arrived');
  r = await api.post('/jobs/arrived', { jobId: job._id }, auth(plumbers[ 1 ].token));
  check('plumber marks arrival', r.status === 200 && r.data.status === 'arrived');
  check('customer is told the plumber arrived', (await arrived)?.status === 'arrived');
  r = await api.get('/jobs/start', { ...auth(plumbers[ 1 ].token), params: { jobId: job._id, otp: '000000' } });
  check('wrong otp rejected (400)', r.status === 400 && /OTP/.test(r.data.message));
  r = await api.get('/jobs/start', { ...auth(plumbers[ 2 ].token), params: { jobId: job._id, otp: job.otp } });
  check('another plumber cannot start it (404)', r.status === 404);
  const started = waitFor(userSock, 'job-started');
  r = await api.get('/jobs/start', { ...auth(plumbers[ 1 ].token), params: { jobId: job._id, otp: job.otp } });
  check('start with the correct otp', r.status === 200 && r.data.status === 'in_progress');
  check('customer is told work started', (await started)?.status === 'in_progress');
  r = await api.post('/jobs/cancel', { jobId: job._id }, auth(userToken));
  check('a job in progress cannot be cancelled (400)', r.status === 400);
  const completed = waitFor(userSock, 'job-completed');
  r = await api.post('/jobs/complete', { jobId: job._id }, auth(plumbers[ 1 ].token));
  check('plumber completes the job, payment recorded', r.status === 200 && r.data.status === 'completed' && r.data.paid === true);
  const done = await completed;
  check('customer gets the receipt', done?.status === 'completed' && done.total === rep.pricing.total && done.paymentMethod === 'upi');

  r = await api.post('/jobs/rate', { jobId: job._id, stars: 9 }, auth(userToken));
  check('rating must be 1-5 (400)', r.status === 400);
  r = await api.post('/jobs/rate', { jobId: job._id, stars: 4, comment: 'Quick and clean' }, auth(userToken));
  check('customer rates the plumber', r.status === 200 && r.data.rating.stars === 4);
  r = await api.post('/jobs/rate', { jobId: job._id, stars: 5 }, auth(userToken));
  check('rating twice refused (409)', r.status === 409);
  r = await api.get('/plumbers/stats', auth(plumbers[ 1 ].token));
  check('plumber stats: 1 job, earnings after commission, rating 4', r.data.completedJobs === 1 && r.data.totalEarnings === rep.pricing.plumberEarning && r.data.rating.avg === 4, JSON.stringify(r.data));
  r = await api.get('/jobs/active', auth(userToken));
  check('no active job after completion', r.data.job === null);

  console.log('cancel, expiry, nobody online');
  const njA = waitFor(sock[ 2 ], 'new-job');
  r = await api.post('/jobs/create', { address, issueKey: 'leaking_tap', description: 'tap dripping' }, auth(userToken));
  const job2 = r.data; await njA;
  r = await api.post('/jobs/accept', { jobId: job2._id }, auth(plumbers[ 2 ].token));
  const cancelledEvt = waitFor(sock[ 2 ], 'job-cancelled');
  r = await api.post('/jobs/cancel', { jobId: job2._id }, auth(userToken));
  check('customer cancels an accepted job', r.status === 200 && r.data.status === 'cancelled');
  check('plumber is told it was cancelled', (await cancelledEvt)?.jobId === job2._id);

  const njB = waitFor(sock[ 1 ], 'new-job');
  const unavailable = waitFor(userSock, 'job-unavailable', 12000);
  const gone = waitFor(sock[ 1 ], 'job-withdrawn', 12000);
  r = await api.post('/jobs/create', { address, description: 'water dripping from the ceiling' }, auth(userToken));
  const job3 = r.data; await njB;
  const un = await unavailable;
  check('nobody accepts -> job expires and the customer is told', /in time/.test(un?.message || ''), JSON.stringify(un));
  check('plumbers get the offer withdrawn', (await gone)?.jobId === job3._id);
  r = await api.get(`/jobs/${job3._id}`, auth(userToken));
  check('expired job is stored as cancelled by the system with a reason', r.data.status === 'cancelled' && r.data.cancelledBy === 'system' && r.data.cancelReason);

  [ sock[ 1 ], sock[ 2 ], sock[ 3 ] ].forEach((s) => s.close());
  await sleep(800);
  const unavailable2 = waitFor(userSock, 'job-unavailable');
  r = await api.post('/jobs/create', { address, description: 'tap dripping' }, auth(userToken));
  check('booking is still accepted when nobody is online', r.status === 201);
  const un2 = await unavailable2;
  check('customer is told why: no plumber online', /No plumber is online/.test(un2?.message || ''), JSON.stringify(un2));
  r = await api.post('/jobs/create', { address: 'zzzzzz qqqqq nowhere', description: 'tap dripping' }, auth(userToken));
  check('unknown address -> 404 with message', r.status === 404 && r.data.message, JSON.stringify(r.data));
  r = await api.post('/jobs/create', { address, description: 'tap dripping', paymentMethod: 'bitcoin' }, auth(userToken));
  check('invalid payment method 400', r.status === 400);

  console.log('admin + logout');
  r = await api.get('/admin/stats', auth(adminToken));
  check('admin stats: plumbers by status and platform revenue',
    r.data.plumbers.approved === 2 && r.data.plumbers.pending === 1 && r.data.plumbers.rejected === 1 && r.data.jobs.completed === 1
    && r.data.revenue.customerFees === rep.pricing.customerFee && r.data.revenue.plumberCommission === rep.pricing.plumberCommission, JSON.stringify(r.data));
  r = await api.get('/users/logout', auth(userToken));
  check('customer logout', r.status === 200);
  r = await api.get('/users/profile', auth(userToken));
  check('token blacklisted after logout', r.status === 401);
  r = await api.get('/plumbers/logout', auth(plumbers[ 1 ].token));
  check('plumber logout', r.status === 200);

  userSock.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
