const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/analyticsController');

router.use(requireFinanceAuth);

router.get('/overview', controller.getOverview);
router.get('/categories', controller.getCategoryAnalytics);
router.get('/trends', controller.getTrends);
router.get('/insights', controller.getInsights);

module.exports = router;
