const mapService = require('../services/maps.service');
const { validationResult } = require('express-validator');

const fail = (res, err, fallback = 'Internal server error') => {
    if (!err.status) console.error(err.response?.data || err.message);
    return res.status(err.status || 500).json({ message: err.status ? err.message : fallback });
};

const invalid = (req, res) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) return false;
    res.status(400).json({ errors: errors.array(), message: 'Invalid input' });
    return true;
};

module.exports.getCoordinates = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        res.status(200).json(await mapService.getAddressCoordinate(req.query.address));
    } catch (err) {
        fail(res, err, 'Coordinates not found');
    }
};

module.exports.getDistanceTime = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const { origin, destination } = req.query;
        res.status(200).json(await mapService.getDistanceTime(origin, destination));
    } catch (err) {
        fail(res, err);
    }
};

module.exports.getAutoCompleteSuggestions = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        res.status(200).json(await mapService.getAutoCompleteSuggestions(req.query.input));
    } catch (err) {
        fail(res, err);
    }
};

// full IRO route (path, per-segment congestion, ETA distribution, explanation) for drawing on the map
module.exports.getRoute = async (req, res) => {
    if (invalid(req, res)) return;
    try {
        const { origin, destination, mode, weather } = req.query;
        res.status(200).json(await mapService.getRoute(origin, destination, { mode, weather }));
    } catch (err) {
        fail(res, err);
    }
};

// bounding box + centre of the area the routing model covers (the frontend centres its maps there)
module.exports.getCoverage = async (req, res) => {
    try {
        const bbox = await mapService.getCoverage();
        res.status(200).json({ bbox, center: { ltd: (bbox.min_lat + bbox.max_lat) / 2, lng: (bbox.min_lng + bbox.max_lng) / 2 } });
    } catch (err) {
        fail(res, err);
    }
};
