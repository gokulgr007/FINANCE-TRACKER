const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/recurringController');

router.use(requireFinanceAuth);

router.get('/', controller.listRecurring);
router.post('/', controller.createRecurring);
router.put('/:id', controller.updateRecurring);
router.delete('/:id', controller.deleteRecurring);

module.exports = router;
