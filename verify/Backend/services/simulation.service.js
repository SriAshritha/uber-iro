/**
 * DEMO ONLY: when a plumber's position was placed by the demo fallback (i.e. the browser GPS is outside the area
 * the IRO model covers), move him along the IRO route to the customer so live tracking can be demonstrated.
 * Real GPS plumbers (inside the covered area) are never simulated.
 */
const plumberModel = require('../models/plumber.model');
const userModel = require('../models/user.model');
const jobModel = require('../models/job.model');
const mapService = require('./maps.service');

const timers = new Map(); // plumberId -> interval

module.exports.isSimulating = (plumberId) => timers.has(String(plumberId));

module.exports.stop = (plumberId) => {
    const t = timers.get(String(plumberId));
    if (t) { clearInterval(t); timers.delete(String(plumberId)); }
};

// at least `min` points, so the movement looks smooth even on a short route
function densify(path, min = 30) {
    if (path.length < 2) return path;
    const perSegment = Math.max(1, Math.ceil(min / (path.length - 1)));
    const out = [];
    for (let i = 0; i < path.length - 1; i++) {
        for (let k = 0; k < perSegment; k++) {
            const f = k / perSegment;
            out.push([ path[ i ][ 0 ] + (path[ i + 1 ][ 0 ] - path[ i ][ 0 ]) * f, path[ i ][ 1 ] + (path[ i + 1 ][ 1 ] - path[ i ][ 1 ]) * f ]);
        }
    }
    out.push(path[ path.length - 1 ]);
    return out;
}

module.exports.start = async ({ job, plumber, emit }) => {
    if (!plumber.location?.simulated || !plumber.location.ltd) return false;
    module.exports.stop(plumber._id);

    let route;
    try {
        route = await mapService.getRoute({ ltd: plumber.location.ltd, lng: plumber.location.lng }, { ltd: job.coordinates.ltd, lng: job.coordinates.lng });
    } catch (e) { return false; }

    const points = densify(route.path);
    const tick = Number(process.env.SIM_TICK_MS) || 2000;
    let i = 0;

    const timer = setInterval(async () => {
        try {
            const current = await jobModel.findById(job._id).select('status user');
            if (!current || current.status !== 'accepted' || i >= points.length - 1) return module.exports.stop(plumber._id);
            i += 1;
            const [ ltd, lng ] = points[ i ];
            await plumberModel.updateOne({ _id: plumber._id }, { 'location.ltd': ltd, 'location.lng': lng });
            const [ u, p ] = await Promise.all([ userModel.findById(current.user).select('socketId'), plumberModel.findById(plumber._id).select('socketId') ]);
            emit(u?.socketId, { event: 'plumber-location', data: { jobId: job._id, ltd, lng } });
            emit(p?.socketId, { event: 'location-updated', data: { ltd, lng } });
        } catch (e) { console.error('simulation tick failed:', e.message); }
    }, tick);
    timer.unref?.();
    timers.set(String(plumber._id), timer);
    return true;
};
