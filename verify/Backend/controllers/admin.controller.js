const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const path = require('path');
const plumberModel = require('../models/plumber.model');
const userModel = require('../models/user.model');
const jobModel = require('../models/job.model');
const { sendMessageToSocketId } = require('../socket');
const { UPLOAD_DIR } = require('./plumber.controller');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

module.exports.login = async (req, res) => {
    const email = process.env.ADMIN_EMAIL || 'admin@leaklens.in';
    const password = process.env.ADMIN_PASSWORD || 'admin123';
    if (!same(req.body.email || '', email) || !same(req.body.password || '', password)) {
        return res.status(401).json({ message: 'Invalid admin credentials' });
    }
    res.status(200).json({ token: jwt.sign({ admin: true }, process.env.JWT_SECRET, { expiresIn: '12h' }) });
};

module.exports.listPlumbers = async (req, res) => {
    const filter = req.query.status ? { 'verification.status': req.query.status } : {};
    const plumbers = await plumberModel.find(filter).sort({ 'verification.submittedAt': -1 });
    res.status(200).json(plumbers.map((p) => ({ ...p.toObject(), online: !!p.socketId })));
};

module.exports.getDocument = async (req, res) => {
    const { id, kind } = req.params;
    if (![ 'idDocument', 'tradeProof' ].includes(kind)) return res.status(400).json({ message: 'Unknown document' });
    const plumber = await plumberModel.findById(id).catch(() => null);
    const file = plumber?.verification?.[ kind ];
    if (!file) return res.status(404).json({ message: 'Document not found' });
    return res.sendFile(path.join(UPLOAD_DIR, path.basename(file)));   // basename: no path traversal
};

async function review(req, res, status, extra = {}) {
    const plumber = await plumberModel.findById(req.params.id).catch(() => null);
    if (!plumber) return res.status(404).json({ message: 'Plumber not found' });
    await plumberModel.updateOne({ _id: plumber._id }, {
        'verification.status': status,
        'verification.reviewedAt': new Date(),
        'verification.rejectionReason': extra.rejectionReason,
    });
    sendMessageToSocketId(plumber.socketId, { event: 'verification-updated', data: { status, rejectionReason: extra.rejectionReason } });
    return res.status(200).json({ message: `Plumber ${status}`, status });
}

module.exports.approve = (req, res) => review(req, res, 'approved');
module.exports.reject = (req, res) => {
    const reason = (req.body.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ message: 'Give a reason so the plumber can fix and re-apply' });
    return review(req, res, 'rejected', { rejectionReason: reason });
};

module.exports.stats = async (req, res) => {
    const [ customers, plumbers, jobs ] = await Promise.all([
        userModel.countDocuments(), plumberModel.find().select('verification.status'), jobModel.find().select('status customerFee plumberCommission total') ]);
    const count = (list, f) => list.filter(f).length;
    const completed = jobs.filter((j) => j.status === 'completed');
    res.status(200).json({
        customers,
        plumbers: { pending: count(plumbers, (p) => p.verification.status === 'pending'), approved: count(plumbers, (p) => p.verification.status === 'approved'), rejected: count(plumbers, (p) => p.verification.status === 'rejected') },
        jobs: { total: jobs.length, completed: completed.length, cancelled: count(jobs, (j) => j.status === 'cancelled'), open: count(jobs, (j) => [ 'pending', 'accepted', 'arrived', 'in_progress' ].includes(j.status)) },
        revenue: { customerFees: completed.reduce((a, j) => a + j.customerFee, 0), plumberCommission: completed.reduce((a, j) => a + j.plumberCommission, 0), gross: completed.reduce((a, j) => a + j.total, 0) },
    });
};
