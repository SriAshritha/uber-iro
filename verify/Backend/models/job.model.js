const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true },
    plumber: { type: mongoose.Schema.Types.ObjectId, ref: 'plumber' },

    address: { type: String, required: true },
    coordinates: { ltd: Number, lng: Number },
    description: { type: String, default: '' },

    // diagnosis report produced when the job was created (see services/diagnosis.service.js)
    report: { type: mongoose.Schema.Types.Mixed },
    issueKey: { type: String },
    issueTitle: { type: String },
    severity: { type: String },

    // transparent pricing (INR)
    basePrice: { type: Number, required: true },
    customerFee: { type: Number, default: 0 },
    total: { type: Number, required: true },
    plumberCommission: { type: Number, default: 0 },
    plumberEarning: { type: Number, default: 0 },

    paymentMethod: { type: String, enum: [ 'cash', 'upi', 'card', 'wallet' ], default: 'cash' },
    paid: { type: Boolean, default: false },
    paidAt: { type: Date },

    status: {
        type: String,
        enum: [ 'pending', 'accepted', 'arrived', 'in_progress', 'completed', 'cancelled' ],
        default: 'pending',
    },
    cancelReason: { type: String },
    cancelledBy: { type: String, enum: [ 'user', 'plumber', 'system' ] },

    plumberDistanceKm: { type: Number },   // plumber -> customer when accepted
    plumberEtaMin: { type: Number },

    otp: { type: String, select: false, required: true },

    acceptedAt: Date,
    arrivedAt: Date,
    startedAt: Date,
    completedAt: Date,

    rating: { stars: { type: Number, min: 1, max: 5 }, comment: { type: String, maxlength: 500 } },
}, { timestamps: true });

module.exports = mongoose.model('job', jobSchema);
