const Transaction = require('../models/Transaction');
const Category = require('../models/Category');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const RecurringTransaction = require('../models/RecurringTransaction');
const { transactionsToCsv } = require('../services/exportService');
const { parseValidDate } = require('../middleware/validate');

function buildDateFilter(startDate, endDate) {
  const dateFilter = {};
  if (startDate) {
    const sd = parseValidDate(startDate);
    if (sd) dateFilter.$gte = sd;
  }
  if (endDate) {
    const ed = parseValidDate(endDate);
    if (ed) {
      ed.setUTCHours(23, 59, 59, 999);
      dateFilter.$lte = ed;
    }
  }
  return Object.keys(dateFilter).length > 0 ? dateFilter : null;
}

async function exportCsv(req, res, next) {
  try {
    const { startDate, endDate } = req.query;
    const filter = { userId: req.user._id };
    const dateFilter = buildDateFilter(startDate, endDate);
    if (dateFilter) filter.date = dateFilter;

    const transactions = await Transaction.find(filter).sort({ date: -1 }).lean();
    const csv = transactionsToCsv(transactions);

    const filename = `finvault-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
}

async function exportJson(req, res, next) {
  try {
    const { startDate, endDate } = req.query;
    const txFilter = { userId: req.user._id };
    const dateFilter = buildDateFilter(startDate, endDate);
    if (dateFilter) txFilter.date = dateFilter;

    const [transactions, categories, budgets, savingsGoals, recurringTransactions] = await Promise.all([
      Transaction.find(txFilter).sort({ date: -1 }).lean(),
      Category.find({ userId: req.user._id }).sort({ isDefault: -1, name: 1 }).lean(),
      Budget.find({ userId: req.user._id }).sort({ year: -1, month: -1 }).lean(),
      SavingsGoal.find({ userId: req.user._id }).sort({ targetDate: 1 }).lean(),
      RecurringTransaction.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean(),
    ]);

    const totalIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const payload = {
      schemaVersion: 'finvault-export-v1',
      exportedAt: new Date().toISOString(),
      dateRange: { startDate: startDate || null, endDate: endDate || null },
      summary: {
        transactionCount: transactions.length,
        totalIncome: Math.round(totalIncome * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        netBalance: Math.round((totalIncome - totalExpenses) * 100) / 100,
        totalSavingsInGoals:
          Math.round(savingsGoals.reduce((s, g) => s + (g.currentAmount || 0), 0) * 100) / 100,
      },
      transactions,
      categories,
      budgets,
      savingsGoals,
      recurringTransactions,
    };

    const filename = `finvault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  exportCsv,
  exportJson,
};
