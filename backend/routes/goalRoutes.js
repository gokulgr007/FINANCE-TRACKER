const express = require('express');
const router = express.Router();
const { requireFinanceAuth } = require('../middleware/auth');
const controller = require('../controllers/goalController');

router.use(requireFinanceAuth);

router.get('/', controller.listGoals);
router.post('/', controller.createGoal);
router.put('/:id', controller.updateGoal);
router.delete('/:id', controller.deleteGoal);
router.post('/:id/deposit', controller.depositGoal);
router.post('/:id/withdraw', controller.withdrawGoal);

module.exports = router;
