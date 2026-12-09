const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');
const plumberModel = require('../models/plumber.model');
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

const unauthorized = (res) => res.status(401).json({ message: 'Unauthorized' });

module.exports.getToken = getToken;

module.exports.authUser = async (req, res, next) => {
    const decoded = await verify(req);
    const user = decoded && !decoded.admin && await userModel.findById(decoded._id);
    if (!user) return unauthorized(res);
    req.user = user;
    next();
};

module.exports.authPlumber = async (req, res, next) => {
    const decoded = await verify(req);
    const plumber = decoded && !decoded.admin && await plumberModel.findById(decoded._id);
    if (!plumber) return unauthorized(res);
    req.plumber = plumber;
    next();
};

// either a logged-in customer or a logged-in plumber
module.exports.authAny = async (req, res, next) => {
    const decoded = await verify(req);
    if (decoded && !decoded.admin) {
        const user = await userModel.findById(decoded._id);
        if (user) { req.user = user; return next(); }
        const plumber = await plumberModel.findById(decoded._id);
        if (plumber) { req.plumber = plumber; return next(); }
    }
    return unauthorized(res);
};

module.exports.authAdmin = async (req, res, next) => {
    const decoded = await verify(req);
    if (!decoded || decoded.admin !== true) return unauthorized(res);
    next();
};
