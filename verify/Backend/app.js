const dotenv = require('dotenv');
dotenv.config();
require('express-async-errors'); // lets async route handlers throw without hanging the request
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const connectToDb = require('./db/db');
const userRoutes = require('./routes/user.routes');
const captainRoutes = require('./routes/captain.routes');
const mapsRoutes = require('./routes/maps.routes');
const rideRoutes = require('./routes/ride.routes');

const app = express();

connectToDb();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/', (req, res) => {
    res.send('Hello World');
});

app.use('/users', userRoutes);
app.use('/captains', captainRoutes);
app.use('/maps', mapsRoutes);
app.use('/rides', rideRoutes);

app.use((req, res) => res.status(404).json({ message: 'Not found' }));

// central error handler: validation errors from mongoose, duplicate keys, anything unexpected
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    console.error(err);
    if (err.name === 'ValidationError') {
        return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
    }
    if (err.code === 11000) return res.status(400).json({ message: 'Already exists' });
    res.status(500).json({ message: err.message || 'Internal server error' });
});

module.exports = app;
