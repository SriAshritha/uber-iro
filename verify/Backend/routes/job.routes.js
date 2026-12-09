const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const jobController = require('../controllers/job.controller');
const authMiddleware = require('../middlewares/auth.middleware');

const jobId = (from) => from('jobId').isMongoId().withMessage('Invalid job id');

router.post('/create',
    authMiddleware.authUser,
    body('address').isString().isLength({ min: 3 }).withMessage('Enter the address where the work is needed'),
    body('description').optional({ values: 'falsy' }).isString().isLength({ max: 1000 }).withMessage('Description is too long'),
    body('issueKey').optional({ values: 'falsy' }).isString(),
    body('paymentMethod').optional().isIn([ 'cash', 'upi', 'card', 'wallet' ]).withMessage('Invalid payment method'),
    jobController.createJob
);

router.post('/accept', authMiddleware.authPlumber, jobId(body), jobController.acceptJob);
router.post('/arrived', authMiddleware.authPlumber, jobId(body), jobController.markArrived);
router.get('/start', authMiddleware.authPlumber, jobId(query),
    query('otp').isString().isLength({ min: 6, max: 6 }).withMessage('Invalid OTP'), jobController.startJob);
router.post('/complete', authMiddleware.authPlumber, jobId(body), jobController.completeJob);

router.post('/cancel', authMiddleware.authUser, jobId(body), jobController.cancelJob);
router.post('/rate', authMiddleware.authUser, jobId(body),
    body('stars').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1 to 5').toInt(),
    body('comment').optional({ values: 'falsy' }).isString().isLength({ max: 500 }), jobController.rateJob);

router.get('/active', authMiddleware.authAny, jobController.getActive);
router.get('/:id', authMiddleware.authAny, jobController.getJob);

module.exports = router;
