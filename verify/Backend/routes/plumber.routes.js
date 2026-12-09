const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const plumberController = require('../controllers/plumber.controller');
const authMiddleware = require('../middlewares/auth.middleware');

// multipart/form-data: ID document + trade proof are uploaded with the form fields
router.post('/register', plumberController.uploadDocuments, plumberController.registerPlumber);

router.post('/login', [
    body('email').isEmail().withMessage('Invalid Email'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
], plumberController.loginPlumber);

router.get('/profile', authMiddleware.authPlumber, plumberController.getPlumberProfile);
router.get('/stats', authMiddleware.authPlumber, plumberController.getStats);
router.get('/logout', authMiddleware.authPlumber, plumberController.logoutPlumber);

router.get('/nearby', authMiddleware.authUser, plumberController.nearby);

module.exports = router;
