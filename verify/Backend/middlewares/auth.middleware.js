const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');
const captainModel = require('../models/captain.model');
const blacklistTokenModel = require('../models/blacklistToken.model');

// the Authorization header wins over the cookie so two accounts in one browser do not mix
const getToken = (req) => req.headers.authorization?.split(' ')[ 1 ] || req.cookies?.token;

async function verify(req) {
    const token = getToken(req);
    if (!token) return null;
    if (await blacklistTokenModel.findOne({ token })) return null;
    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
        return null;
    }
}

module.exports.getToken = getToken;

module.exports.authUser = async (req, res, next) => {
    const decoded = await verify(req);
    const user = decoded && await userModel.findById(decoded._id);
    if (!user) return res.status(401).json({ message: 'Unauthorized' });
    req.user = user;
    next();
};

module.exports.authCaptain = async (req, res, next) => {
    const decoded = await verify(req);
    const captain = decoded && await captainModel.findById(decoded._id);
    if (!captain) return res.status(401).json({ message: 'Unauthorized' });
    req.captain = captain;
    next();
};

// either a logged-in user or a logged-in captain (used for the map routes both apps need)
module.exports.authAny = async (req, res, next) => {
    const decoded = await verify(req);
    if (decoded) {
        const user = await userModel.findById(decoded._id);
        if (user) { req.user = user; return next(); }
        const captain = await captainModel.findById(decoded._id);
        if (captain) { req.captain = captain; return next(); }
    }
    return res.status(401).json({ message: 'Unauthorized' });
};
