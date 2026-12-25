const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/budgetController');

router.use(requireFinanceAuth);

router.get('/', controller.getBudgets);
router.post('/', controller.createOrUpsertBudget);
router.put('/:id', controller.updateBudget);
router.delete('/:id', controller.deleteBudget);

module.exports = router;
