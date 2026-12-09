const fs = require('fs');
const path = require('path');
const multer = require('multer');
const crypto = require('crypto');
const plumberModel = require('../models/plumber.model');
const jobModel = require('../models/job.model');
const blacklistTokenModel = require('../models/blacklistToken.model');
const mapService = require('../services/maps.service');
const plumberService = require('../services/plumber.service');
const { getToken } = require('../middlewares/auth.middleware');
const { validationResult } = require('express-validator');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
module.exports.UPLOAD_DIR = UPLOAD_DIR;

const upload = multer({
    storage: multer.diskStorage({
        destination: UPLOAD_DIR,
        filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 2 },
    fileFilter: (req, file, cb) => {
        const ok = [ 'image/jpeg', 'image/png', 'image/webp', 'application/pdf' ].includes(file.mimetype);
        cb(ok ? null : Object.assign(new Error('Documents must be a JPG, PNG, WebP or PDF file'), { status: 400 }), ok);
    },
}).fields([ { name: 'idDocument', maxCount: 1 }, { name: 'tradeProof', maxCount: 1 } ]);

// multer errors (file too big, wrong type) -> readable 400
module.exports.uploadDocuments = (req, res, next) => upload(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Each document must be smaller than 5 MB' : err.message;
    return res.status(400).json({ message });
});

const removeFiles = (files) => Object.values(files || {}).flat().forEach((f) => fs.unlink(f.path, () => {}));
const bad = (res, req, message) => { removeFiles(req.files); return res.status(400).json({ message }); };

const publicPlumber = (p) => {
    const o = p.toObject ? p.toObject() : p;
    delete o.password;
    return o;
};

module.exports.registerPlumber = async (req, res) => {
    const { firstname, lastname, email, password, phone, idNumber, licenseNumber, experienceYears } = req.body;

    if (!firstname || firstname.trim().length < 3) return bad(res, req, 'First name must be at least 3 characters long');
    if (!/^\S+@\S+\.\S+$/.test(email || '')) return bad(res, req, 'Invalid Email');
    if (!password || password.length < 6) return bad(res, req, 'Password must be at least 6 characters long');
    if (!/^[6-9]\d{9}$/.test(phone || '')) return bad(res, req, 'Enter a valid 10-digit mobile number');
    if (!idNumber || idNumber.trim().length < 4) return bad(res, req, 'Enter your ID number (e.g. Aadhaar or driving licence)');
    const years = Number(experienceYears || 0);
    if (!Number.isFinite(years) || years < 0 || years > 60) return bad(res, req, 'Experience must be between 0 and 60 years');
    if (!req.files?.idDocument?.[ 0 ] || !req.files?.tradeProof?.[ 0 ]) return bad(res, req, 'Upload both your ID document and your trade proof (certificate / work proof)');

    if (await plumberModel.findOne({ email: email.toLowerCase().trim() })) return bad(res, req, 'Plumber already exist');

    const plumber = await plumberModel.create({
        fullname: { firstname: firstname.trim(), lastname: (lastname || '').trim() || undefined },
        email: email.toLowerCase().trim(),
        password: await plumberModel.hashPassword(password),
        phone,
        verification: {
            status: 'pending',
            idNumber: idNumber.trim(),
            licenseNumber: (licenseNumber || '').trim() || undefined,
            experienceYears: years,
            idDocument: req.files.idDocument[ 0 ].filename,
            tradeProof: req.files.tradeProof[ 0 ].filename,
        },
    });

    res.status(201).json({ token: plumber.generateAuthToken(), plumber: publicPlumber(plumber) });
};

module.exports.loginPlumber = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });

    const email = req.body.email.toLowerCase().trim();
    const plumber = await plumberModel.findOne({ email }).select('+password');
    if (!plumber || !(await plumber.comparePassword(req.body.password))) {
        return res.status(401).json({ message: 'Invalid email or password' });
    }
    res.cookie('token', plumber.generateAuthToken());
    res.status(200).json({ token: plumber.generateAuthToken(), plumber: publicPlumber(plumber) });
};

module.exports.getPlumberProfile = async (req, res) => {
    res.status(200).json({ plumber: publicPlumber(req.plumber) });
};

module.exports.logoutPlumber = async (req, res) => {
    const token = getToken(req);
    res.clearCookie('token');
    if (token) await blacklistTokenModel.updateOne({ token }, { $setOnInsert: { token } }, { upsert: true });
    await plumberModel.updateOne({ _id: req.plumber._id }, { $unset: { socketId: 1 } }); // offline: no more job requests
    res.status(200).json({ message: 'Logout successfully' });
};

module.exports.getStats = async (req, res) => {
    const done = await jobModel.find({ plumber: req.plumber._id, status: 'completed' }).select('plumberEarning completedAt');
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const today = done.filter((j) => j.completedAt >= startOfDay);
    const sum = (list) => list.reduce((a, j) => a + (j.plumberEarning || 0), 0);
    res.status(200).json({
        completedJobs: done.length,
        totalEarnings: sum(done),
        todayJobs: today.length,
        todayEarnings: sum(today),
        rating: req.plumber.rating,
    });
};

// Customers: verified, online, free plumbers near an address (or near the covered area's centre)
module.exports.nearby = async (req, res) => {
    const radius = Number(process.env.PLUMBER_RADIUS_KM) || 8;
    let coords;
    if (req.query.lat && req.query.lng) coords = { ltd: Number(req.query.lat), lng: Number(req.query.lng) };
    else if (req.query.address) coords = await mapService.getAddressCoordinate(req.query.address);
    else coords = await mapService.getCoverageCenter();

    const list = await plumberService.getAvailablePlumbers(coords.ltd, coords.lng, radius);

    // real IRO ETA for the three nearest, a quick approximation for the rest
    const withEta = await Promise.all(list.map(async (p, i) => {
        let etaMin = plumberService.approxEtaMin(p.distanceKm);
        if (i < 3) {
            try {
                const r = await mapService.getRoute({ ltd: p.location.ltd, lng: p.location.lng }, coords);
                etaMin = Math.max(1, Math.round(r.eta_min.mean_min));
            } catch (e) { /* keep the approximation */ }
        }
        return { id: String(p._id), ltd: p.location.ltd, lng: p.location.lng, distanceKm: Number(p.distanceKm.toFixed(1)), etaMin, rating: p.rating };
    }));

    res.status(200).json({
        radiusKm: radius,
        center: coords,
        count: withEta.length,
        nearest: withEta[ 0 ] ? { distanceKm: withEta[ 0 ].distanceKm, etaMin: withEta[ 0 ].etaMin } : null,
        plumbers: withEta,
    });
};
