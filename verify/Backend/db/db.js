const mongoose = require('mongoose');

async function connectToDb() {
    const uri = process.env.DB_CONNECT || 'mongodb://127.0.0.1:27017/uber-video';
    try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
        console.log('Connected to DB');
    } catch (err) {
        console.error(`Could not connect to MongoDB at ${uri}: ${err.message}`);
        console.error('Start MongoDB (or fix DB_CONNECT in Backend/.env) and restart the backend.');
    }
}

module.exports = connectToDb;
