const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/exportController');

router.use(requireFinanceAuth);

router.get('/csv', controller.exportCsv);
router.get('/json', controller.exportJson);

module.exports = router;
