const rideModel = require('../models/ride.model');
const mapService = require('./maps.service');
const crypto = require('crypto');

const httpError = (message, status) => Object.assign(new Error(message), { status });

const BASE_FARE = { auto: 30, car: 50, moto: 20 };
const PER_KM = { auto: 10, car: 15, moto: 8 };
const PER_MIN = { auto: 2, car: 3, moto: 1.5 };

async function computeFare(pickup, destination) {
    if (!pickup || !destination) {
        throw httpError('Pickup and destination are required', 400);
    }
    const distanceTime = await mapService.getDistanceTime(pickup, destination);
    const km = distanceTime.distance.value / 1000;
    const min = distanceTime.duration.value / 60;
    const fare = {};
    for (const type of Object.keys(BASE_FARE)) {
        fare[ type ] = Math.round(BASE_FARE[ type ] + km * PER_KM[ type ] + min * PER_MIN[ type ]);
    }
    return { fare, distanceTime };
}

async function getFare(pickup, destination) {
    return (await computeFare(pickup, destination)).fare;
}
module.exports.getFare = getFare;

const getOtp = (digits) => crypto.randomInt(10 ** (digits - 1), 10 ** digits).toString();

module.exports.createRide = async ({ user, pickup, destination, vehicleType, paymentMethod = 'cash' }) => {
    if (!user || !pickup || !destination || !vehicleType) {
        throw httpError('All fields are required', 400);
    }
    const { fare, distanceTime } = await computeFare(pickup, destination);

    return rideModel.create({
        user,
        pickup,
        destination,
        vehicleType,
        paymentMethod,
        otp: getOtp(6),
        fare: fare[ vehicleType ],
        distance: distanceTime.distance.value,
        duration: distanceTime.duration.value
    });
};

const populated = (query) => query.populate('user').populate('captain').select('+otp');

module.exports.confirmRide = async ({ rideId, captain }) => {
    if (!rideId) throw httpError('Ride id is required', 400);

    // atomic: only one captain can take a pending ride
    const { modifiedCount } = await rideModel.updateOne(
        { _id: rideId, status: 'pending' },
        { status: 'accepted', captain: captain._id }
    );
    if (!modifiedCount) {
        const exists = await rideModel.exists({ _id: rideId });
        throw httpError(exists ? 'Ride is no longer available' : 'Ride not found', exists ? 409 : 404);
    }
    return populated(rideModel.findOne({ _id: rideId }));
};

module.exports.startRide = async ({ rideId, otp, captain }) => {
    if (!rideId || !otp) throw httpError('Ride id and OTP are required', 400);

    const ride = await populated(rideModel.findOne({ _id: rideId }));
    if (!ride) throw httpError('Ride not found', 404);
    if (ride.status !== 'accepted') throw httpError('Ride not accepted', 400);
    if (!ride.captain || String(ride.captain._id) !== String(captain._id)) throw httpError('This ride belongs to another captain', 403);
    if (ride.otp !== otp) throw httpError('Invalid OTP', 400);

    await rideModel.updateOne({ _id: rideId }, { status: 'ongoing' });
    return populated(rideModel.findOne({ _id: rideId }));
};

module.exports.endRide = async ({ rideId, captain }) => {
    if (!rideId) throw httpError('Ride id is required', 400);

    const ride = await populated(rideModel.findOne({ _id: rideId, captain: captain._id }));
    if (!ride) throw httpError('Ride not found', 404);
    if (ride.status !== 'ongoing') throw httpError('Ride not ongoing', 400);

    await rideModel.updateOne({ _id: rideId }, { status: 'completed' });
    return populated(rideModel.findOne({ _id: rideId }));
};

module.exports.cancelRide = async ({ rideId, user }) => {
    if (!rideId) throw httpError('Ride id is required', 400);

    const ride = await populated(rideModel.findOne({ _id: rideId, user: user._id }));
    if (!ride) throw httpError('Ride not found', 404);
    if (![ 'pending', 'accepted' ].includes(ride.status)) throw httpError(`A ${ride.status} ride cannot be cancelled`, 400);

    await rideModel.updateOne({ _id: rideId }, { status: 'cancelled' });
    return populated(rideModel.findOne({ _id: rideId }));
};
