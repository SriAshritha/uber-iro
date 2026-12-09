const userModel = require('../models/user.model');
const userService = require('../services/user.service');
const { validationResult } = require('express-validator');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { getToken } = require('../middlewares/auth.middleware');

module.exports.registerUser = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });
    }

    const { fullname, password, phone } = req.body;
    const email = req.body.email.toLowerCase().trim();

    if (await userModel.findOne({ email })) {
        return res.status(400).json({ message: 'User already exist' });
    }

    const hashedPassword = await userModel.hashPassword(password);

    const user = await userService.createUser({
        firstname: fullname.firstname,
        lastname: fullname.lastname,
        email,
        phone: phone || undefined,
        password: hashedPassword
    });

    const token = user.generateAuthToken();
    res.status(201).json({ token, user });
};

module.exports.loginUser = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array(), message: errors.array()[ 0 ].msg });
    }

    const { password } = req.body;
    const email = req.body.email.toLowerCase().trim();

    const user = await userModel.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
        return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = user.generateAuthToken();
    res.cookie('token', token);

    user.password = undefined;
    res.status(200).json({ token, user });
};

module.exports.getUserProfile = async (req, res) => {
    res.status(200).json(req.user);
};

module.exports.logoutUser = async (req, res) => {
    const token = getToken(req);
    res.clearCookie('token');
    if (token) await blacklistTokenModel.updateOne({ token }, { $setOnInsert: { token } }, { upsert: true });
    res.status(200).json({ message: 'Logged out' });
};
