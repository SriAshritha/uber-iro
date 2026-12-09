const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const plumberSchema = new mongoose.Schema({
    fullname: {
        firstname: { type: String, required: true, minlength: [ 3, 'First name must be at least 3 characters long' ] },
        lastname: { type: String, minlength: [ 1, 'Last name must be at least 1 character long' ] },
    },
    email: {
        type: String, required: true, unique: true, lowercase: true, trim: true,
        match: [ /^\S+@\S+\.\S+$/, 'Please enter a valid email' ],
    },
    password: { type: String, required: true, select: false },
    phone: { type: String, required: true, match: [ /^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number' ] },
    socketId: { type: String },

    // identity / trade verification (reviewed by an admin)
    verification: {
        status: { type: String, enum: [ 'pending', 'approved', 'rejected' ], default: 'pending' },
        idNumber: { type: String, required: true },       // e.g. Aadhaar / driving licence number
        licenseNumber: { type: String },                  // trade certificate / ITI / registration no.
        experienceYears: { type: Number, min: 0, max: 60, default: 0 },
        idDocument: { type: String, required: true },     // stored file name (never served publicly)
        tradeProof: { type: String, required: true },
        submittedAt: { type: Date, default: Date.now },
        reviewedAt: { type: Date },
        rejectionReason: { type: String },
    },

    location: {
        ltd: { type: Number },
        lng: { type: Number },
        simulated: { type: Boolean, default: false },     // true when the position was placed by the demo fallback
    },

    rating: {
        avg: { type: Number, default: 0 },
        count: { type: Number, default: 0 },
    },
});

plumberSchema.methods.generateAuthToken = function () {
    return jwt.sign({ _id: this._id, role: 'plumber' }, process.env.JWT_SECRET, { expiresIn: '24h' });
};
plumberSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.password);
};
plumberSchema.statics.hashPassword = async function (password) {
    return bcrypt.hash(password, 10);
};

module.exports = mongoose.model('plumber', plumberSchema);
