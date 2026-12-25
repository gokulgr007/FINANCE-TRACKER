const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/transactionController');

router.use(requireFinanceAuth);

router.get('/', controller.listTransactions);
router.post('/', controller.createTransaction);
router.post('/migrate', controller.migrateLegacyTransactions);
router.put('/:id', controller.updateTransaction);
router.delete('/:id', controller.deleteTransaction);

module.exports = router;
