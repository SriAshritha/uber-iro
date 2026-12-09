const plumberModel = require('../models/plumber.model');
const jobModel = require('../models/job.model');
const mapService = require('./maps.service');

const ACTIVE = [ 'accepted', 'arrived', 'in_progress' ];
module.exports.ACTIVE = ACTIVE;

const toPlain = (p) => ({ _id: p._id, rating: p.rating, location: p.location, socketId: p.socketId });

/** Verified plumbers that are online, have a position and are not busy with another job, nearest first. */
module.exports.getAvailablePlumbers = async (ltd, lng, radiusKm) => {
    const online = await plumberModel.find({
        'verification.status': 'approved',
        socketId: { $exists: true, $ne: null },
        'location.ltd': { $ne: null },
        'location.lng': { $ne: null },
    });
    if (!online.length) return [];
    const busy = new Set((await jobModel.find({ status: { $in: ACTIVE }, plumber: { $in: online.map((p) => p._id) } }).select('plumber'))
        .map((j) => String(j.plumber)));
    return online
        .filter((p) => !busy.has(String(p._id)))
        .map((p) => ({ ...toPlain(p), distanceKm: mapService.haversineKm({ ltd, lng }, p.location) }))
        .filter((p) => p.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);
};

/** Rough ETA used where an IRO call is not worth it (about 20 km/h in city traffic, at least 3 minutes). */
module.exports.approxEtaMin = (distanceKm) => Math.max(3, Math.round((distanceKm / 20) * 60));

/** Why nobody can take a job: gives the customer an actionable message. */
module.exports.explainNoPlumbers = async (ltd, lng, radiusKm) => {
    const online = await plumberModel.find({ socketId: { $exists: true, $ne: null } });
    if (!online.length) return 'No plumber is online right now. Please try again in a few minutes.';

    const verified = online.filter((p) => p.verification?.status === 'approved');
    if (!verified.length) return 'Plumbers are online but none is verified yet. Verification is required before they can take jobs.';

    const withLoc = verified.filter((p) => p.location?.ltd != null && p.location?.lng != null);
    if (!withLoc.length) return 'Plumbers are online but have not shared a location yet. Try again in a few seconds.';

    const busy = new Set((await jobModel.find({ status: { $in: ACTIVE }, plumber: { $in: withLoc.map((p) => p._id) } }).select('plumber')).map((j) => String(j.plumber)));
    const free = withLoc.filter((p) => !busy.has(String(p._id)));
    if (!free.length) return 'All nearby plumbers are busy with other jobs. Please try again shortly.';

    const nearest = Math.min(...free.map((p) => mapService.haversineKm({ ltd, lng }, p.location)));
    return `The nearest available plumber is ${nearest.toFixed(1)} km away (we search within ${radiusKm} km).`;
};
