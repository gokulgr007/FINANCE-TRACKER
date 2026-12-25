const Budget = require('../models/Budget');
const { computeBudgetSummary } = require('../services/analyticsService');
const { isValidObjectId, parseNonNegativeNumber } = require('../middleware/validate');

function parseMonthYear(queryOrBody) {
  const now = new Date();
  const month = parseInt(queryOrBody.month, 10) || now.getUTCMonth() + 1;
  const year = parseInt(queryOrBody.year, 10) || now.getUTCFullYear();
  if (month < 1 || month > 12 || year < 2000 || year > 2100) {
    return null;
  }
  return { month, year };
}

function sanitizeCategoryBudgets(rawList) {
  if (!Array.isArray(rawList)) return [];
  const dedup = new Map();
  for (const item of rawList) {
    if (!item || !item.category || !String(item.category).trim()) continue;
    const limit = parseNonNegativeNumber(item.limit);
    if (limit === null) continue;
    dedup.set(String(item.category).trim(), limit);
  }
  return Array.from(dedup.entries()).map(([category, limit]) => ({ category, limit }));
}

async function getBudgets(req, res, next) {
  try {
    const parsed = parseMonthYear(req.query);
    if (!parsed) {
      return res.status(400).json({ success: false, message: 'Invalid month or year.' });
    }
    const summary = await computeBudgetSummary(req.user._id, parsed.year, parsed.month);
    return res.json({ success: true, budget: summary });
  } catch (err) {
    return next(err);
  }
}

async function createOrUpsertBudget(req, res, next) {
  try {
    const parsed = parseMonthYear(req.body || {});
    if (!parsed) {
      return res.status(400).json({ success: false, message: 'Invalid month or year.' });
    }
    const overallLimit = parseNonNegativeNumber(req.body.overallLimit);
    if (overallLimit === null) {
      return res.status(400).json({ success: false, message: 'Overall budget limit must be 0 or greater.' });
    }

    const categoryBudgets = sanitizeCategoryBudgets(req.body.categoryBudgets);

    await Budget.findOneAndUpdate(
      { userId: req.user._id, month: parsed.month, year: parsed.year },
      {
        $set: {
          overallLimit,
          categoryBudgets,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    const summary = await computeBudgetSummary(req.user._id, parsed.year, parsed.month);
    return res.status(201).json({
      success: true,
      message: 'Monthly budget saved.',
      budget: summary,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateBudget(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid budget ID.' });
    }

    const existing = await Budget.findOne({ _id: id, userId: req.user._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Budget not found.' });
    }

    if (req.body.overallLimit !== undefined) {
      const limit = parseNonNegativeNumber(req.body.overallLimit);
      if (limit === null) {
        return res.status(400).json({ success: false, message: 'Invalid overallLimit.' });
      }
      existing.overallLimit = limit;
    }

    if (req.body.categoryBudgets !== undefined) {
      existing.categoryBudgets = sanitizeCategoryBudgets(req.body.categoryBudgets);
    }

    await existing.save();
    const summary = await computeBudgetSummary(req.user._id, existing.year, existing.month);
    return res.json({ success: true, message: 'Budget updated.', budget: summary });
  } catch (err) {
    return next(err);
  }
}

async function deleteBudget(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid budget ID.' });
    }

    const deleted = await Budget.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Budget not found.' });
    }

    return res.json({
      success: true,
      message: 'Budget reset successfully.',
      deletedId: id,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getBudgets,
  createOrUpsertBudget,
  updateBudget,
  deleteBudget,
};
