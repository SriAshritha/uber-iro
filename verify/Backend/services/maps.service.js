/**
 * Maps service (no Google Maps):
 *   address -> lat/lng      : Photon (OpenStreetMap) first, Nominatim as a fallback
 *   autocomplete            : Photon, Nominatim as a fallback
 *   distance / time / route : IRO service (POST /route)
 * Results are cached and Nominatim calls are rate limited (its usage policy: max 1 request/second).
 */
const axios = require('axios');
const captainModel = require('../models/captain.model');

const IRO_URL = process.env.IRO_URL || 'http://localhost:8000';
const NOMINATIM = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const PHOTON = process.env.PHOTON_URL || 'https://photon.komoot.io';
const UA = process.env.GEOCODER_USER_AGENT || 'uber-clone-iro/1.0 (set-your-email@example.com)';

const httpError = (message, status) => Object.assign(new Error(message), { status });

// ---------------------------------------------------------------- tiny caches
class Cache {
  constructor(max = 500, ttlMs = 60 * 60 * 1000) { this.m = new Map(); this.max = max; this.ttl = ttlMs; }
  get(k) {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (Date.now() - e.t > this.ttl) { this.m.delete(k); return undefined; }
    return e.v;
  }
  set(k, v) {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value);
    this.m.set(k, { v, t: Date.now() });
  }
}
const coordCache = new Cache(1000, 24 * 60 * 60 * 1000);
const suggestCache = new Cache(300, 10 * 60 * 1000);
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();

// Nominatim: one request at a time, at least 1.1 s apart
let nominatimChain = Promise.resolve();
let lastNominatim = 0;
function nominatimGet(params) {
  const run = async () => {
    const wait = lastNominatim + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await axios.get(`${NOMINATIM}/search`, { params, headers: { 'User-Agent': UA }, timeout: 8000 });
    } finally {
      lastNominatim = Date.now();
    }
  };
  const p = nominatimChain.then(run, run);
  nominatimChain = p.catch(() => {});
  return p;
}

// ------------------------------------------------- area covered by the IRO road graph
let coverage = null;
async function getCoverage() {
  if (coverage) return coverage;
  try {
    const { data } = await axios.get(`${IRO_URL}/meta`, { timeout: 5000 });
    coverage = data.bbox; // { min_lat, min_lng, max_lat, max_lng }
    return coverage;
  } catch (e) {
    throw httpError(`Routing service (IRO) is not reachable at ${IRO_URL}. Start it with: uvicorn app.main:app --port 8000`, 503);
  }
}
const isInside = (bb, ltd, lng) => ltd >= bb.min_lat && ltd <= bb.max_lat && lng >= bb.min_lng && lng <= bb.max_lng;
const centerOf = (bb) => ({ ltd: (bb.min_lat + bb.max_lat) / 2, lng: (bb.min_lng + bb.max_lng) / 2 });

module.exports.getCoverage = getCoverage;
module.exports.isInsideCoverage = async (ltd, lng) => isInside(await getCoverage(), ltd, lng);
module.exports.getCoverageCenter = async () => centerOf(await getCoverage());

// ---------------------------------------------------------------- geocoding
const photonLabel = (p) => [ p.name, p.housenumber && p.street ? `${p.housenumber} ${p.street}` : p.street, p.district, p.city, p.state ]
  .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');

async function photonSearch(q, bb, limit) {
  const { data } = await axios.get(`${PHOTON}/api/`, {
    params: { q, limit, bbox: `${bb.min_lng},${bb.min_lat},${bb.max_lng},${bb.max_lat}` },
    headers: { 'User-Agent': UA },
    timeout: 8000,
  });
  return (data.features || []).map((f) => ({
    label: photonLabel(f.properties || {}),
    ltd: f.geometry.coordinates[ 1 ],
    lng: f.geometry.coordinates[ 0 ],
  })).filter((r) => r.label && Number.isFinite(r.ltd) && Number.isFinite(r.lng));
}

async function nominatimSearch(q, bb, limit) {
  const { data } = await nominatimGet({
    q, format: 'jsonv2', limit,
    viewbox: `${bb.min_lng},${bb.max_lat},${bb.max_lng},${bb.min_lat}`, bounded: 1,
  });
  return data.map((d) => ({
    label: d.display_name.split(',').slice(0, 4).map((x) => x.trim()).join(', '),
    ltd: parseFloat(d.lat), lng: parseFloat(d.lon),
  }));
}

module.exports.getAddressCoordinate = async (address) => {
  if (!address || !String(address).trim()) throw httpError('Address is required', 400);
  const key = norm(address);
  const cached = coordCache.get(key);
  if (cached) return cached;

  const bb = await getCoverage();
  const attempts = [
    () => photonSearch(address, bb, 1),
    () => nominatimSearch(address, bb, 1),
  ];
  // "Some Place, Street, Area, City": also try with the leading parts removed
  const parts = String(address).split(',').map((x) => x.trim()).filter(Boolean);
  for (let i = 1; i < Math.min(parts.length, 3); i++) {
    const shorter = parts.slice(i).join(', ');
    attempts.push(() => photonSearch(shorter, bb, 1), () => nominatimSearch(shorter, bb, 1));
  }
  for (const attempt of attempts) {
    try {
      const r = await attempt();
      if (r.length) {
        const c = { ltd: r[ 0 ].ltd, lng: r[ 0 ].lng };
        coordCache.set(key, c);
        return c;
      }
    } catch (e) { /* try the next provider */ }
  }
  throw httpError('Address not found inside the service area', 404);
};

module.exports.getAutoCompleteSuggestions = async (input) => {
  if (!input || String(input).trim().length < 3) return [];
  const key = norm(input);
  const cached = suggestCache.get(key);
  if (cached) return cached;

  const bb = await getCoverage();
  let results = [];
  try {
    results = await photonSearch(input, bb, 6);
  } catch (e) {
    try { results = await nominatimSearch(input, bb, 6); } catch (e2) { results = []; }
  }
  const seen = new Set();
  const labels = [];
  for (const r of results) {
    if (seen.has(r.label)) continue;
    seen.add(r.label);
    coordCache.set(norm(r.label), { ltd: r.ltd, lng: r.lng }); // choosing a suggestion later needs no geocoding
    labels.push(r.label);
  }
  suggestCache.set(key, labels);
  return labels;
};

// ------------------------------------------------------------------ routing
// accepts "address string" | { ltd, lng } | { lat, lng }
async function toLatLng(p) {
  if (typeof p === 'string') {
    const c = await module.exports.getAddressCoordinate(p);
    return { lat: c.ltd, lng: c.lng };
  }
  return { lat: p.lat ?? p.ltd, lng: p.lng };
}

const fmtMin = (m) => (m < 60 ? `${Math.round(m)} mins` : `${Math.floor(m / 60)} hr ${Math.round(m % 60)} mins`);

/** Full IRO answer (path, per-segment congestion, ETA distribution, explanation) */
module.exports.getRoute = async (origin, destination, opts = {}) => {
  if (!origin || !destination) throw httpError('Origin and destination are required', 400);
  const [ o, d ] = await Promise.all([ toLatLng(origin), toLatLng(destination) ]);
  try {
    const { data } = await axios.post(`${IRO_URL}/route`, {
      origin: o, destination: d,
      mode: opts.mode || 'car',
      departure_time: opts.departureTime || new Date().toISOString(),
      ...(opts.weather ? { weather: opts.weather } : {}),
      ...(opts.events ? { events: opts.events } : {}),
    }, { timeout: 15000 });
    return data;
  } catch (err) {
    if (err.response?.status === 422) {
      const detail = err.response.data?.detail;
      throw httpError(typeof detail === 'string' ? detail : 'No route between these two places', 422);
    }
    if (err.code === 'ECONNREFUSED' || err.code === 'ECONNABORTED' || !err.response) {
      throw httpError(`Routing service (IRO) is not reachable at ${IRO_URL}`, 503);
    }
    throw err;
  }
};

/** Same shape as Google's Distance Matrix element, which the fare logic expects. */
module.exports.getDistanceTime = async (origin, destination, opts = {}) => {
  const r = await module.exports.getRoute(origin, destination, opts);
  const mean = r.eta_min.mean_min;
  return {
    distance: { text: `${r.distance_km.toFixed(1)} km`, value: Math.round(r.distance_km * 1000) }, // metres
    duration: { text: fmtMin(mean), value: Math.round(mean * 60) },                                 // seconds
    status: 'OK',
    iro: {
      p95_min: r.eta_min.p95_min, reliability: r.reliability, explanation: r.explanation,
      alternative_chosen: r.alternative_chosen, weather: r.weather,
    },
  };
};

// ------------------------------------------------------------ captains nearby
const toRad = (d) => (d * Math.PI) / 180;
function haversineKm(a, b) {
  const dLat = toRad(b.ltd - a.ltd);
  const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.ltd)) * Math.cos(toRad(b.ltd)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}
module.exports.haversineKm = haversineKm;

/** Online captains (have a socket) within radiusKm of the point, optionally of one vehicle type. */
/** Why nobody can take a ride: used to give the passenger an actionable message. */
module.exports.explainNoCaptains = async (ltd, lng, radiusKm, vehicleType) => {
  const label = { moto: 'Moto', car: 'Car', auto: 'Auto' }[ vehicleType ] || vehicleType;
  const online = await captainModel.find({ socketId: { $exists: true, $ne: null } });
  if (!online.length) {
    return 'No captain is online. Log in on the captain page (/captain-login) and keep that tab open.';
  }
  const sameType = online.filter((c) => c.vehicle?.vehicleType === vehicleType);
  if (!sameType.length) {
    const types = [ ...new Set(online.map((c) => c.vehicle?.vehicleType)) ].join(', ');
    return `No ${label} captain is online (online now: ${types}). Choose another vehicle or log in a ${label} captain.`;
  }
  const withLocation = sameType.filter((c) => c.location?.ltd != null && c.location?.lng != null);
  if (!withLocation.length) return `The ${label} captain has not shared a location yet. Wait a few seconds and try again.`;
  const nearest = Math.min(...withLocation.map((c) => haversineKm({ ltd, lng }, c.location)));
  return `The nearest ${label} captain is ${nearest.toFixed(1)} km away (limit ${radiusKm} km).`;
};

module.exports.getCaptainsInTheRadius = async (ltd, lng, radiusKm, vehicleType) => {
  const filter = { socketId: { $exists: true, $ne: null }, 'location.ltd': { $ne: null }, 'location.lng': { $ne: null } };
  if (vehicleType) filter[ 'vehicle.vehicleType' ] = vehicleType;
  const captains = await captainModel.find(filter);
  return captains.filter((c) => haversineKm({ ltd, lng }, c.location) <= radiusKm);
};
