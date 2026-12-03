const socketIo = require('socket.io');
const userModel = require('./models/user.model');
const captainModel = require('./models/captain.model');
const mapService = require('./services/maps.service');

let io;

// Where to store a captain's position. The bundled IRO model covers a simulated area only, so a captain whose
// real GPS is elsewhere (or missing) is placed at the centre of that area when CAPTAIN_LOCATION_FALLBACK=center.
async function resolveCaptainLocation(loc) {
    const valid = loc && Number.isFinite(Number(loc.ltd)) && Number.isFinite(Number(loc.lng));
    const point = valid ? { ltd: Number(loc.ltd), lng: Number(loc.lng) } : null;
    if ((process.env.CAPTAIN_LOCATION_FALLBACK || 'center') !== 'center') return point;
    try {
        if (point && await mapService.isInsideCoverage(point.ltd, point.lng)) return point;
        return await mapService.getCoverageCenter();
    } catch (e) {
        return point; // IRO not reachable yet: keep whatever we have
    }
}

function initializeSocket(server) {
    io = socketIo(server, {
        cors: { origin: '*', methods: [ 'GET', 'POST' ] }
    });

    io.on('connection', (socket) => {
        console.log(`Client connected: ${socket.id}`);

        // handle one socket's events strictly in order (join must finish before the first location update)
        let queue = Promise.resolve();
        const inOrder = (handler) => (data) => {
            queue = queue.then(() => handler(data)).catch((err) => console.error('socket handler failed:', err.message));
        };

        socket.on('join', inOrder(async (data) => {
            try {
                const { userId, userType } = data || {};
                if (!userId) return;

                if (userType === 'user') {
                    await userModel.updateOne({ _id: userId }, { socketId: socket.id });
                } else if (userType === 'captain') {
                    await captainModel.updateOne({ _id: userId }, { socketId: socket.id });
                    // a captain without any position yet is placed at the fallback location (atomic: never
                    // overwrites a position that arrived in the meantime)
                    const location = await resolveCaptainLocation(null);
                    if (location) {
                        await captainModel.updateOne({ _id: userId, 'location.ltd': { $exists: false } }, { location });
                    }
                }
            } catch (err) {
                console.error('join failed', err.message);
            }
        }));

        socket.on('update-location-captain', inOrder(async (data) => {
            try {
                const { userId, location } = data || {};
                if (!userId) return;
                const resolved = await resolveCaptainLocation(location);
                if (!resolved) return socket.emit('error', { message: 'Invalid location data' });
                await captainModel.updateOne({ _id: userId }, { location: resolved });
            } catch (err) {
                console.error('update-location-captain failed', err.message);
            }
        }));

        socket.on('disconnect', async () => {
            console.log(`Client disconnected: ${socket.id}`);
            try {
                await captainModel.updateMany({ socketId: socket.id }, { $unset: { socketId: 1 } });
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
