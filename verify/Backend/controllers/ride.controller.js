const rideService = require('../services/ride.service');
const { validationResult } = require('express-validator');
const mapService = require('../services/maps.service');
const { sendMessageToSocketId } = require('../socket');
const rideModel = require('../models/ride.model');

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

// tell nearby, online captains of the right vehicle type about the new ride
async function notifyCaptains(ride, user) {
    const radius = Number(process.env.CAPTAIN_RADIUS_KM) || 8;
    const pickupCoordinates = await mapService.getAddressCoordinate(ride.pickup);
    const captains = await mapService.getCaptainsInTheRadius(pickupCoordinates.ltd, pickupCoordinates.lng, radius, ride.vehicleType);

    if (!captains.length) {
        await rideModel.updateOne({ _id: ride._id }, { status: 'cancelled' });
        const message = await mapService.explainNoCaptains(pickupCoordinates.ltd, pickupCoordinates.lng, radius, ride.vehicleType);
        sendMessageToSocketId(user.socketId, { event: 'ride-unavailable', data: { rideId: ride._id, message } });
        return 0;
    }

    const rideWithUser = await rideModel.findOne({ _id: ride._id }).populate('user'); // otp is not selected: captains must not see it
    captains.forEach((captain) => sendMessageToSocketId(captain.socketId, { event: 'new-ride', data: rideWithUser }));
    return captains.length;
}

module.exports.createRide = async (req, res) => {
    if (invalid(req, res)) return;

    const { pickup, destination, vehicleType, paymentMethod } = req.body;

    let ride;
    try {
        ride = await rideService.createRide({ user: req.user._id, pickup, destination, vehicleType, paymentMethod });
    } catch (err) {
        return fail(res, err);
    }
    res.status(201).json(ride);

    try {
        await notifyCaptains(ride, req.user);
    } catch (err) {
        console.error('could not notify captains:', err.message);
        await rideModel.updateOne({ _id: ride._id }, { status: 'cancelled' });
        sendMessageToSocketId(req.user.socketId, { event: 'ride-unavailable', data: { rideId: ride._id, message: err.message } });
    }
};

module.exports.getFare = async (req, res) => {
    if (invalid(req, res)) return;
    const { pickup, destination } = req.query;
    try {
        return res.status(200).json(await rideService.getFare(pickup, destination));
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.confirmRide = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const ride = await rideService.confirmRide({ rideId: req.body.rideId, captain: req.captain });
        sendMessageToSocketId(ride.user.socketId, { event: 'ride-confirmed', data: ride });
        return res.status(200).json(ride);
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.startRide = async (req, res) => {
    if (invalid(req, res)) return;
    const { rideId, otp } = req.query;
    try {
        const ride = await rideService.startRide({ rideId, otp, captain: req.captain });
        sendMessageToSocketId(ride.user.socketId, { event: 'ride-started', data: ride });
        return res.status(200).json(ride);
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.endRide = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const ride = await rideService.endRide({ rideId: req.body.rideId, captain: req.captain });
        sendMessageToSocketId(ride.user.socketId, { event: 'ride-ended', data: ride });
        return res.status(200).json(ride);
    } catch (err) {
        return fail(res, err);
    }
};

module.exports.cancelRide = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const ride = await rideService.cancelRide({ rideId: req.body.rideId, user: req.user });
        if (ride.captain) sendMessageToSocketId(ride.captain.socketId, { event: 'ride-cancelled', data: ride });
        return res.status(200).json(ride);
    } catch (err) {
        return fail(res, err);
    }
};
