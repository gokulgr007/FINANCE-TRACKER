const {
  computeOverview,
  computeCategoryBreakdown,
  computeTrends,
  computeFinancialInsights,
} = require('../services/analyticsService');

function extractPeriod(query) {
  const now = new Date();
  const year = parseInt(query.year, 10) || now.getUTCFullYear();
  const month = parseInt(query.month, 10) || now.getUTCMonth() + 1;
  const period = ['weekly', 'monthly', 'yearly'].includes(query.period) ? query.period : 'monthly';
  return { year, month, period };
}

async function getOverview(req, res, next) {
  try {
    const { year, month } = extractPeriod(req.query);
    const data = await computeOverview(req.user._id, year, month);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getCategoryAnalytics(req, res, next) {
  try {
    const { year, month, period } = extractPeriod(req.query);
    const data = await computeCategoryBreakdown(req.user._id, year, month, period);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getTrends(req, res, next) {
  try {
    const { year, month, period } = extractPeriod(req.query);
    const data = await computeTrends(req.user._id, year, month, period);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getInsights(req, res, next) {
  try {
    const { year, month } = extractPeriod(req.query);
    const data = await computeFinancialInsights(req.user._id, year, month);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOverview,
  getCategoryAnalytics,
  getTrends,
  getInsights,
};
