const express = require('express');
const router = express.Router();
const controller = require('../controllers/admin.controller');
const { authAdmin } = require('../middlewares/auth.middleware');

router.post('/login', controller.login);
router.get('/stats', authAdmin, controller.stats);
router.get('/plumbers', authAdmin, controller.listPlumbers);
router.get('/plumbers/:id/document/:kind', authAdmin, controller.getDocument);
router.post('/plumbers/:id/approve', authAdmin, controller.approve);
router.post('/plumbers/:id/reject', authAdmin, controller.reject);

module.exports = router;
