const { validationResult } = require('express-validator');
const jobModel = require('../models/job.model');
const userModel = require('../models/user.model');
const plumberModel = require('../models/plumber.model');
const diagnosis = require('../services/diagnosis.service');
const mapService = require('../services/maps.service');
const plumberService = require('../services/plumber.service');
const simulation = require('../services/simulation.service');
const { sendMessageToSocketId } = require('../socket');
const crypto = require('crypto');

const RADIUS = () => Number(process.env.PLUMBER_RADIUS_KM) || 8;
const TIMEOUT_MS = () => (Number(process.env.JOB_SEARCH_TIMEOUT_SEC) || 120) * 1000;
const OPEN = [ 'pending', 'accepted', 'arrived', 'in_progress' ];
const notified = new Map(); // jobId -> plumber ids that were offered the job

const httpError = (message, status) => Object.assign(new Error(message), { status });
const fail = (res, err) => {
    if (!err.status) console.error(err);
    return res.status(err.status || 500).json({ message: err.message });
};
const invalid = (req, res) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) return false;
    res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });
    return true;
};

// ------------------------------------------------------------------ helpers
const loadJob = (id) => jobModel.findById(id).select('+otp')
    .populate('user', 'fullname phone').populate('plumber', 'fullname phone rating location');

// the OTP belongs to the customer: the plumber must be told it by the customer
function serialize(job, role) {
    const o = job.toObject();
    if (role === 'plumber') delete o.otp;
    return o;
}

const emitTo = (model, id, event, data) => model.findById(id).select('socketId').then((d) => sendMessageToSocketId(d?.socketId, { event, data }));

async function withdraw(jobId, exceptPlumberId) {
    const ids = (notified.get(String(jobId)) || []).filter((id) => String(id) !== String(exceptPlumberId));
    notified.delete(String(jobId));
    if (!ids.length) return;
    const plumbers = await plumberModel.find({ _id: { $in: ids } }).select('socketId');
    plumbers.forEach((p) => sendMessageToSocketId(p.socketId, { event: 'job-withdrawn', data: { jobId } }));
}

async function closeJob(jobId, cancelledBy, reason, onlyStatuses = [ 'pending', 'accepted', 'arrived' ]) {
    const { modifiedCount } = await jobModel.updateOne({ _id: jobId, status: { $in: onlyStatuses } }, { status: 'cancelled', cancelledBy, cancelReason: reason });
    return modifiedCount === 1;
}

// ------------------------------------------------------------- create + broadcast
async function broadcast(job, user) {
    const radius = RADIUS();
    const { ltd, lng } = job.coordinates;
    const plumbers = await plumberService.getAvailablePlumbers(ltd, lng, radius);

    if (!plumbers.length) {
        const message = await plumberService.explainNoPlumbers(ltd, lng, radius);
        await closeJob(job._id, 'system', message);
        sendMessageToSocketId(user.socketId, { event: 'job-unavailable', data: { jobId: job._id, message } });
        return;
    }

    notified.set(String(job._id), plumbers.map((p) => p._id));
    plumbers.forEach((p) => sendMessageToSocketId(p.socketId, {
        event: 'new-job',
        data: {
            _id: job._id,
            address: job.address,
            description: job.description,
            issueTitle: job.issueTitle,
            severity: job.severity,
            urgent: job.report?.urgent,
            fixSteps: job.report?.fixSteps,
            parts: job.report?.parts,
            plumberEarning: job.plumberEarning,
            paymentMethod: job.paymentMethod,
            distanceKm: Number(p.distanceKm.toFixed(1)),
            etaMin: plumberService.approxEtaMin(p.distanceKm),
            customer: { fullname: user.fullname },
        },
    }));

    // nobody took it in time
    const timer = setTimeout(async () => {
        try {
            if (await closeJob(job._id, 'system', 'No plumber accepted the job in time. Please try again.', [ 'pending' ])) {
                await withdraw(job._id);
                sendMessageToSocketId((await userModel.findById(user._id).select('socketId'))?.socketId,
                    { event: 'job-unavailable', data: { jobId: job._id, message: 'No plumber accepted the job in time. Please try again.' } });
            }
        } catch (e) { console.error('job expiry failed:', e.message); }
    }, TIMEOUT_MS());
    timer.unref?.();
}

module.exports.createJob = async (req, res) => {
    if (invalid(req, res)) return;
    const { address, description = '', issueKey, paymentMethod = 'cash' } = req.body;

    if (await jobModel.exists({ user: req.user._id, status: { $in: OPEN } })) {
        return fail(res, httpError('You already have an active job. Finish or cancel it first.', 409));
    }

    let job;
    try {
        const report = diagnosis.diagnose({ description, issueKey });   // price is always computed on the server
        const coordinates = await mapService.getAddressCoordinate(address);
        job = await jobModel.create({
            user: req.user._id,
            address,
            coordinates,
            description,
            report,
            issueKey: report.issueKey,
            issueTitle: report.title,
            severity: report.severity,
            basePrice: report.pricing.basePrice,
            customerFee: report.pricing.customerFee,
            total: report.pricing.total,
            plumberCommission: report.pricing.plumberCommission,
            plumberEarning: report.pricing.plumberEarning,
            paymentMethod,
            otp: crypto.randomInt(100000, 1000000).toString(),
        });
    } catch (err) {
        return fail(res, err);
    }

    res.status(201).json(serialize(await loadJob(job._id), 'user'));

    try {
        await broadcast(job, req.user);
    } catch (err) {
        console.error('could not notify plumbers:', err.message);
        await closeJob(job._id, 'system', err.message);
        sendMessageToSocketId(req.user.socketId, { event: 'job-unavailable', data: { jobId: job._id, message: err.message } });
    }
};

// ------------------------------------------------------------------- plumber actions
module.exports.acceptJob = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const { jobId } = req.body;
        const plumber = req.plumber;
        if (plumber.verification?.status !== 'approved') throw httpError('Your account is not verified yet', 403);
        if (await jobModel.exists({ plumber: plumber._id, status: { $in: plumberService.ACTIVE } })) throw httpError('Finish your current job first', 409);

        const { modifiedCount } = await jobModel.updateOne({ _id: jobId, status: 'pending' }, { status: 'accepted', plumber: plumber._id, acceptedAt: new Date() });
        if (!modifiedCount) {
            const exists = await jobModel.exists({ _id: jobId });
            throw httpError(exists ? 'Job is no longer available' : 'Job not found', exists ? 409 : 404);
        }

        // distance + ETA from the plumber to the customer (IRO), approximation if IRO is unavailable
        const job = await jobModel.findById(jobId);
        let distanceKm; let etaMin;
        try {
            const r = await mapService.getRoute({ ltd: plumber.location.ltd, lng: plumber.location.lng }, job.coordinates);
            distanceKm = r.distance_km; etaMin = Math.round(r.eta_min.mean_min);
        } catch (e) {
            distanceKm = plumber.location?.ltd != null ? mapService.haversineKm(job.coordinates, plumber.location) : 0;
            etaMin = plumberService.approxEtaMin(distanceKm);
        }
        await jobModel.updateOne({ _id: jobId }, { plumberDistanceKm: Number(distanceKm.toFixed(1)), plumberEtaMin: etaMin });

        const full = await loadJob(jobId);
        sendMessageToSocketId((await userModel.findById(job.user).select('socketId'))?.socketId, { event: 'job-accepted', data: serialize(full, 'user') });
        await withdraw(jobId, plumber._id);
        simulation.start({ job, plumber: await plumberModel.findById(plumber._id), emit: sendMessageToSocketId }).catch(() => {});

        return res.status(200).json(serialize(full, 'plumber'));
    } catch (err) {
        return fail(res, err);
    }
};

async function ownJob(req, statuses, errorMessage) {
    const job = await jobModel.findOne({ _id: req.body.jobId || req.query.jobId, plumber: req.plumber._id }).select('+otp');
    if (!job) throw httpError('Job not found', 404);
    if (!statuses.includes(job.status)) throw httpError(errorMessage || `Job is ${job.status}`, 400);
    return job;
}

module.exports.markArrived = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const job = await ownJob(req, [ 'accepted' ], 'Job is not waiting for arrival');
        simulation.stop(req.plumber._id);
        await jobModel.updateOne({ _id: job._id }, { status: 'arrived', arrivedAt: new Date() });
        const full = await loadJob(job._id);
        await emitTo(userModel, job.user, 'plumber-arrived', serialize(full, 'user'));
        return res.status(200).json(serialize(full, 'plumber'));
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.startJob = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const job = await ownJob(req, [ 'accepted', 'arrived' ], 'Job cannot be started');
        if (job.otp !== req.query.otp) throw httpError('Invalid OTP', 400);
        simulation.stop(req.plumber._id);
        await jobModel.updateOne({ _id: job._id }, { status: 'in_progress', startedAt: new Date() });
        const full = await loadJob(job._id);
        await emitTo(userModel, job.user, 'job-started', serialize(full, 'user'));
        return res.status(200).json(serialize(full, 'plumber'));
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.completeJob = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const job = await ownJob(req, [ 'in_progress' ], 'Job is not in progress');
        await jobModel.updateOne({ _id: job._id }, { status: 'completed', completedAt: new Date(), paid: true, paidAt: new Date() });
        const full = await loadJob(job._id);
        await emitTo(userModel, job.user, 'job-completed', serialize(full, 'user'));
        return res.status(200).json(serialize(full, 'plumber'));
    } catch (err) {
        return fail(res, err);
    }
};

// ------------------------------------------------------------------ customer actions
module.exports.cancelJob = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const job = await jobModel.findOne({ _id: req.body.jobId, user: req.user._id });
        if (!job) throw httpError('Job not found', 404);
        if (![ 'pending', 'accepted', 'arrived' ].includes(job.status)) throw httpError(`A ${job.status.replace('_', ' ')} job cannot be cancelled`, 400);

        await closeJob(job._id, 'user', 'Cancelled by the customer');
        if (job.plumber) {
            simulation.stop(job.plumber);
            await emitTo(plumberModel, job.plumber, 'job-cancelled', { jobId: job._id });
        }
        await withdraw(job._id);
        return res.status(200).json(serialize(await loadJob(job._id), 'user'));
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.rateJob = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const { jobId, stars, comment } = req.body;
        const job = await jobModel.findOne({ _id: jobId, user: req.user._id });
        if (!job) throw httpError('Job not found', 404);
        if (job.status !== 'completed') throw httpError('Only completed jobs can be rated', 400);
        if (job.rating?.stars) throw httpError('You already rated this job', 409);

        await jobModel.updateOne({ _id: jobId }, { rating: { stars, comment } });
        const plumber = await plumberModel.findById(job.plumber);
        if (plumber) {
            const count = plumber.rating.count + 1;
            const avg = Number(((plumber.rating.avg * plumber.rating.count + stars) / count).toFixed(2));
            await plumberModel.updateOne({ _id: plumber._id }, { rating: { avg, count } });
        }
        return res.status(200).json(serialize(await loadJob(jobId), 'user'));
    } catch (err) {
        return fail(res, err);
    }
};

// ----------------------------------------------------------------- reading
const roleOf = (req) => (req.plumber ? 'plumber' : 'user');

module.exports.getJob = async (req, res) => {
    const job = await loadJob(req.params.id).catch(() => null);
    const mine = job && ((req.user && String(job.user._id) === String(req.user._id)) || (req.plumber && job.plumber && String(job.plumber._id) === String(req.plumber._id)));
    if (!mine) return res.status(404).json({ message: 'Job not found' });
    return res.status(200).json(serialize(job, roleOf(req)));
};

// the current job of the logged-in customer / plumber (so a page reload does not lose it)
module.exports.getActive = async (req, res) => {
    const filter = req.plumber
        ? { plumber: req.plumber._id, status: { $in: plumberService.ACTIVE } }
        : { user: req.user._id, status: { $in: OPEN } };
    const job = await jobModel.findOne(filter).sort({ createdAt: -1 });
    if (job && job.status === 'pending' && Date.now() - job.createdAt.getTime() > TIMEOUT_MS() + 5000) {
        await closeJob(job._id, 'system', 'No plumber accepted the job in time. Please try again.', [ 'pending' ]);
        return res.status(200).json({ job: null });
    }
    return res.status(200).json({ job: job ? serialize(await loadJob(job._id), roleOf(req)) : null });
};
