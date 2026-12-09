const socketIo = require('socket.io');
const userModel = require('./models/user.model');
const plumberModel = require('./models/plumber.model');
const jobModel = require('./models/job.model');
const mapService = require('./services/maps.service');
const simulation = require('./services/simulation.service');

let io;

// Spread plumbers that use the demo fallback around the centre of the covered area (0.2 - 1.5 km), deterministic per plumber
function spawnPoint(center, id) {
    const h = parseInt(String(id).slice(-6), 16) || 1;
    const angle = ((h % 360) * Math.PI) / 180;
    const r = 0.002 + (((h >> 3) % 100) / 100) * 0.012; // degrees
    return { ltd: center.ltd + r * Math.sin(angle), lng: center.lng + r * Math.cos(angle) };
}

// Where to store a plumber's position. The bundled IRO model covers a simulated area only, so a plumber whose real
// GPS is elsewhere (or missing) is placed inside that area when PLUMBER_LOCATION_FALLBACK=center.
async function resolvePlumberLocation(loc, plumberId) {
    const valid = loc && Number.isFinite(Number(loc.ltd)) && Number.isFinite(Number(loc.lng));
    const point = valid ? { ltd: Number(loc.ltd), lng: Number(loc.lng), simulated: false } : null;
    if ((process.env.PLUMBER_LOCATION_FALLBACK || 'center') !== 'center') return point;
    try {
        if (point && await mapService.isInsideCoverage(point.ltd, point.lng)) return point;
        const center = await mapService.getCoverageCenter();
        return { ...spawnPoint(center, plumberId), simulated: true };
    } catch (e) {
        return point; // IRO not reachable yet: keep whatever we have
    }
}

function initializeSocket(server) {
    io = socketIo(server, { cors: { origin: '*', methods: [ 'GET', 'POST' ] } });

    io.on('connection', (socket) => {
        console.log(`Client connected: ${socket.id}`);

        // handle one socket's events strictly in order (join must finish before the first location update)
        let queue = Promise.resolve();
        const inOrder = (handler) => (data) => {
            queue = queue.then(() => handler(data)).catch((err) => console.error('socket handler failed:', err.message));
        };

        socket.on('join', inOrder(async (data) => {
            const { userId, userType } = data || {};
            if (!userId) return;
            if (userType === 'user') {
                await userModel.updateOne({ _id: userId }, { socketId: socket.id });
            } else if (userType === 'plumber') {
                await plumberModel.updateOne({ _id: userId }, { socketId: socket.id });
                // a plumber without any position yet gets the fallback one (atomic: never overwrites a newer position)
                const location = await resolvePlumberLocation(null, userId);
                if (location) {
                    await plumberModel.updateOne({ _id: userId, 'location.ltd': { $exists: false } }, { location });
                }
                const p = await plumberModel.findById(userId).select('location');
                if (p?.location?.ltd != null) socket.emit('location-updated', { ltd: p.location.ltd, lng: p.location.lng });
            }
        }));

        socket.on('update-location-plumber', inOrder(async (data) => {
            const { userId, location } = data || {};
            if (!userId) return;
            if (simulation.isSimulating(userId)) return; // the demo movement is authoritative
            const resolved = await resolvePlumberLocation(location, userId);
            if (!resolved) return socket.emit('error', { message: 'Invalid location data' });
            await plumberModel.updateOne({ _id: userId }, { location: resolved });
            socket.emit('location-updated', { ltd: resolved.ltd, lng: resolved.lng });

            // live tracking: tell the customer while the plumber is on the way
            const job = await jobModel.findOne({ plumber: userId, status: { $in: [ 'accepted', 'arrived' ] } }).select('user');
            if (job) {
                const u = await userModel.findById(job.user).select('socketId');
                sendMessageToSocketId(u?.socketId, { event: 'plumber-location', data: { jobId: job._id, ltd: resolved.ltd, lng: resolved.lng } });
            }
        }));

        socket.on('disconnect', async () => {
            console.log(`Client disconnected: ${socket.id}`);
            try {
                await plumberModel.updateMany({ socketId: socket.id }, { $unset: { socketId: 1 } });
                await userModel.updateMany({ socketId: socket.id }, { $unset: { socketId: 1 } });
            } catch (err) { /* ignore */ }
        });
    });
}

const sendMessageToSocketId = (socketId, messageObject) => {
    if (!io) { console.log('Socket.io not initialized.'); return false; }
    if (!socketId) { console.log(`No socket for event "${messageObject.event}"`); return false; }
    io.to(socketId).emit(messageObject.event, messageObject.data);
    return true;
};

module.exports = { initializeSocket, sendMessageToSocketId };
