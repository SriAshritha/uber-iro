const captainModel = require('../models/captain.model');
const captainService = require('../services/captain.service');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { validationResult } = require('express-validator');
const { getToken } = require('../middlewares/auth.middleware');

module.exports.registerCaptain = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });
    }

    const { fullname, password, vehicle } = req.body;
    const email = req.body.email.toLowerCase().trim();

    if (await captainModel.findOne({ email })) {
        return res.status(400).json({ message: 'Captain already exist' });
    }

    const hashedPassword = await captainModel.hashPassword(password);

    const captain = await captainService.createCaptain({
        firstname: fullname.firstname,
        lastname: fullname.lastname,
        email,
        password: hashedPassword,
        color: vehicle.color,
        plate: vehicle.plate,
        capacity: vehicle.capacity,
        vehicleType: vehicle.vehicleType === 'motorcycle' ? 'moto' : vehicle.vehicleType
    });

    const token = captain.generateAuthToken();
    res.status(201).json({ token, captain });
};

module.exports.loginCaptain = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });
    }

    const { password } = req.body;
    const email = req.body.email.toLowerCase().trim();

    const captain = await captainModel.findOne({ email }).select('+password');
    if (!captain || !(await captain.comparePassword(password))) {
        return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = captain.generateAuthToken();
    res.cookie('token', token);

    captain.password = undefined;
    res.status(200).json({ token, captain });
};

module.exports.getCaptainProfile = async (req, res) => {
    res.status(200).json({ captain: req.captain });
};

module.exports.logoutCaptain = async (req, res) => {
    const token = getToken(req);
    res.clearCookie('token');
    if (token) await blacklistTokenModel.updateOne({ token }, { $setOnInsert: { token } }, { upsert: true });
    // a logged-out captain must not receive ride requests any more
    await captainModel.updateOne({ _id: req.captain._id }, { $unset: { socketId: 1 } });
    res.status(200).json({ message: 'Logout successfully' });
};
