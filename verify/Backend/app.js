const dotenv = require('dotenv');
dotenv.config();
require('express-async-errors'); // lets async route handlers throw without hanging the request
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const connectToDb = require('./db/db');
const userRoutes = require('./routes/user.routes');
const plumberRoutes = require('./routes/plumber.routes');
const jobRoutes = require('./routes/job.routes');
const diagnosisRoutes = require('./routes/diagnosis.routes');
const adminRoutes = require('./routes/admin.routes');
const mapsRoutes = require('./routes/maps.routes');

const app = express();

connectToDb();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/', (req, res) => {
    res.send('LeakLens API');
});

app.use('/users', userRoutes);
app.use('/plumbers', plumberRoutes);
app.use('/maps', mapsRoutes);
app.use('/jobs', jobRoutes);
app.use('/diagnosis', diagnosisRoutes);
app.use('/admin', adminRoutes);

app.use((req, res) => res.status(404).json({ message: 'Not found' }));

// central error handler: validation errors from mongoose, duplicate keys, anything unexpected
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.status && err.status < 500) return res.status(err.status).json({ message: err.message });
    console.error(err);
    if (err.name === 'ValidationError') {
        return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
    }
    if (err.code === 11000) return res.status(400).json({ message: 'Already exists' });
    res.status(500).json({ message: err.message || 'Internal server error' });
});

module.exports = app;
