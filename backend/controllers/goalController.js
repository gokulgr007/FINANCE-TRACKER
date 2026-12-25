const SavingsGoal = require('../models/SavingsGoal');
const {
  isValidObjectId,
  parsePositiveNumber,
  parseNonNegativeNumber,
  parseValidDate,
} = require('../middleware/validate');

function formatGoal(doc) {
  const g = doc.toObject ? doc.toObject() : doc;
  const remaining = Math.round(Math.max(0, g.targetAmount - g.currentAmount) * 100) / 100;
  const percentage =
    g.targetAmount > 0
      ? Math.round(Math.min(100, (g.currentAmount / g.targetAmount) * 100) * 100) / 100
      : 0;
  return {
    ...g,
    remaining,
    percentage,
    completed: g.currentAmount >= g.targetAmount,
  };
}

async function listGoals(req, res, next) {
  try {
    const goals = await SavingsGoal.find({ userId: req.user._id }).sort({ targetDate: 1 });
    const formatted = goals.map(formatGoal);
    return res.json({
      success: true,
      goals: formatted,
      activeGoals: formatted.filter((g) => !g.completed),
      completedGoals: formatted.filter((g) => g.completed),
    });
  } catch (err) {
    return next(err);
  }
}

async function createGoal(req, res, next) {
  try {
    const { name, targetAmount, currentAmount = 0, targetDate } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Goal name is required.' });
    }
    const target = parsePositiveNumber(targetAmount);
    if (target === null) {
      return res.status(400).json({ success: false, message: 'Target amount must be greater than 0.' });
    }
    const initial = parseNonNegativeNumber(currentAmount);
    if (initial === null) {
      return res.status(400).json({ success: false, message: 'Initial saved amount cannot be negative.' });
    }
    const parsedDate = parseValidDate(targetDate);
    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'Please provide a valid target date.' });
    }

    const goal = await SavingsGoal.create({
      userId: req.user._id,
      name: name.trim(),
      targetAmount: target,
      currentAmount: initial,
      targetDate: parsedDate,
    });

    return res.status(201).json({
      success: true,
      message: 'Savings goal created.',
      goal: formatGoal(goal),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateGoal(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID.' });
    }

    const goal = await SavingsGoal.findOne({ _id: id, userId: req.user._id });
    if (!goal) {
      return res.status(404).json({ success: false, message: 'Savings goal not found.' });
    }

    const { name, targetAmount, currentAmount, targetDate } = req.body || {};
    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ success: false, message: 'Goal name cannot be empty.' });
      }
      goal.name = String(name).trim();
    }
    if (targetAmount !== undefined) {
      const target = parsePositiveNumber(targetAmount);
      if (target === null) {
        return res.status(400).json({ success: false, message: 'Target amount must be greater than 0.' });
      }
      goal.targetAmount = target;
    }
    if (currentAmount !== undefined) {
      const curr = parseNonNegativeNumber(currentAmount);
      if (curr === null) {
        return res.status(400).json({ success: false, message: 'Saved amount cannot be negative.' });
      }
      goal.currentAmount = curr;
    }
    if (targetDate !== undefined) {
      const parsedDate = parseValidDate(targetDate);
      if (!parsedDate) {
        return res.status(400).json({ success: false, message: 'Invalid target date.' });
      }
      goal.targetDate = parsedDate;
    }

    await goal.save();
    return res.json({ success: true, message: 'Savings goal updated.', goal: formatGoal(goal) });
  } catch (err) {
    return next(err);
  }
}

async function deleteGoal(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID.' });
    }

    const deleted = await SavingsGoal.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Savings goal not found.' });
    }

    return res.json({ success: true, message: 'Savings goal deleted.', deletedId: id });
  } catch (err) {
    return next(err);
  }
}

async function depositGoal(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID.' });
    }
    const amount = parsePositiveNumber(req.body && req.body.amount);
    if (amount === null) {
      return res.status(400).json({ success: false, message: 'Deposit amount must be greater than 0.' });
    }

    const updated = await SavingsGoal.findOneAndUpdate(
      { _id: id, userId: req.user._id },
      { $inc: { currentAmount: amount } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Savings goal not found.' });
    }

    // Round to 2 decimals to prevent floating point drift
    updated.currentAmount = Math.round(updated.currentAmount * 100) / 100;
    await updated.save();

    return res.json({
      success: true,
      message: 'Funds added to savings goal.',
      goal: formatGoal(updated),
    });
  } catch (err) {
    return next(err);
  }
}

async function withdrawGoal(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID.' });
    }
    const amount = parsePositiveNumber(req.body && req.body.amount);
    if (amount === null) {
      return res.status(400).json({ success: false, message: 'Withdrawal amount must be greater than 0.' });
    }

    // Atomic conditional update prevents race conditions & overdrafts
    const updated = await SavingsGoal.findOneAndUpdate(
      { _id: id, userId: req.user._id, currentAmount: { $gte: amount } },
      { $inc: { currentAmount: -amount } },
      { new: true }
    );

    if (!updated) {
      const exists = await SavingsGoal.findOne({ _id: id, userId: req.user._id });
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Savings goal not found.' });
      }
      return res.status(400).json({
        success: false,
        message: `Withdrawal exceeds current saved balance (${exists.currentAmount}).`,
      });
    }

    updated.currentAmount = Math.max(0, Math.round(updated.currentAmount * 100) / 100);
    await updated.save();

    return res.json({
      success: true,
      message: 'Funds withdrawn from savings goal.',
      goal: formatGoal(updated),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  depositGoal,
  withdrawGoal,
};
