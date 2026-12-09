const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const controller = require('../controllers/diagnosis.controller');
const authMiddleware = require('../middlewares/auth.middleware');

router.post('/', authMiddleware.authUser,
    body('description').optional({ values: 'falsy' }).isString().isLength({ max: 1000 }),
    controller.diagnose);
router.get('/issues', authMiddleware.authUser, controller.issues);
router.get('/samples', authMiddleware.authUser, controller.samples);

module.exports = router;
