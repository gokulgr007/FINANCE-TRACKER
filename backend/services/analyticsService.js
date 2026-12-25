const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');

function round2(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

function getMonthRange(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  return { start, end };
}

function getElapsedDaysInMonth(year, month) {
  const now = new Date();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const nowY = now.getUTCFullYear();
  const nowM = now.getUTCMonth() + 1;
  if (year === nowY && month === nowM) {
    return Math.max(1, now.getUTCDate());
  }
  return daysInMonth;
}

function getBudgetStatus(utilization) {
  if (utilization >= 100) return 'exceeded';
  if (utilization >= 80) return 'warning';
  return 'normal';
}

function getBudgetAlertMessage(label, utilization, spent, limit) {
  const pct = Math.round(utilization);
  if (utilization >= 100) {
    const over = round2(spent - limit);
    return `You have exceeded your monthly ${label} budget (${pct}% used, over by ${over.toLocaleString('en-IN')}).`;
  }
  if (utilization >= 80) {
    return `You have used ${pct}% of your monthly ${label} budget.`;
  }
  return `You have used ${pct}% of your monthly ${label} budget.`;
}

async function computeBudgetSummary(userId, year, month) {
  const uid = new mongoose.Types.ObjectId(userId);
  const { start, end } = getMonthRange(year, month);

  const [budgetDoc, spentByCategoryAgg] = await Promise.all([
    Budget.findOne({ userId: uid, year, month }).lean(),
    Transaction.aggregate([
      { $match: { userId: uid, type: 'expense', date: { $gte: start, $lt: end } } },
      { $group: { _id: '$category', spent: { $sum: '$amount' } } },
    ]),
  ]);

  const spentMap = new Map();
  let totalSpent = 0;
  for (const row of spentByCategoryAgg) {
    spentMap.set(row._id, round2(row.spent));
    totalSpent += row.spent;
  }
  totalSpent = round2(totalSpent);

  if (!budgetDoc) {
    return {
      exists: false,
      month,
      year,
      overallLimit: 0,
      overallSpent: totalSpent,
      overallRemaining: 0,
      overallUtilization: 0,
      overallStatus: 'normal',
      overallMessage: null,
      categoryBudgets: [],
    };
  }

  const overallLimit = round2(budgetDoc.overallLimit);
  const overallRemaining = round2(overallLimit - totalSpent);
  const overallUtilization = overallLimit > 0 ? round2((totalSpent / overallLimit) * 100) : 0;
  const overallStatus = overallLimit > 0 ? getBudgetStatus(overallUtilization) : 'normal';
  const overallMessage =
    overallLimit > 0
      ? getBudgetAlertMessage('overall', overallUtilization, totalSpent, overallLimit)
      : null;

  const categoryBudgets = (budgetDoc.categoryBudgets || []).map((cb) => {
    const spent = spentMap.get(cb.category) || 0;
    const limit = round2(cb.limit);
    const remaining = round2(limit - spent);
    const utilization = limit > 0 ? round2((spent / limit) * 100) : 0;
    const status = limit > 0 ? getBudgetStatus(utilization) : 'normal';
    const message =
      limit > 0 ? getBudgetAlertMessage(cb.category, utilization, spent, limit) : null;
    return {
      category: cb.category,
      limit,
      spent,
      remaining,
      utilization,
      status,
      message,
    };
  });

  return {
    exists: true,
    _id: budgetDoc._id,
    month,
    year,
    overallLimit,
    overallSpent: totalSpent,
    overallRemaining,
    overallUtilization,
    overallStatus,
    overallMessage,
    categoryBudgets,
  };
}

async function computeOverview(userId, year, month) {
  const uid = new mongoose.Types.ObjectId(userId);
  const { start, end } = getMonthRange(year, month);

  const [allTimeAgg, monthAgg, goals, recentTransactions, budgetSummary] = await Promise.all([
    Transaction.aggregate([
      { $match: { userId: uid } },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { userId: uid, date: { $gte: start, $lt: end } } },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    SavingsGoal.find({ userId: uid }).sort({ targetDate: 1 }).lean(),
    Transaction.find({ userId: uid }).sort({ date: -1, createdAt: -1 }).limit(8).lean(),
    computeBudgetSummary(userId, year, month),
  ]);

  let totalIncome = 0;
  let totalExpenses = 0;
  for (const row of allTimeAgg) {
    if (row._id === 'income') totalIncome = round2(row.total);
    if (row._id === 'expense') totalExpenses = round2(row.total);
  }
  const totalBalance = round2(totalIncome - totalExpenses);

  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  let monthlyTransactionCount = 0;
  for (const row of monthAgg) {
    if (row._id === 'income') monthlyIncome = round2(row.total);
    if (row._id === 'expense') monthlyExpenses = round2(row.total);
    monthlyTransactionCount += row.count;
  }

  const totalGoalSavings = round2(goals.reduce((acc, g) => acc + (g.currentAmount || 0), 0));
  const totalGoalTarget = round2(goals.reduce((acc, g) => acc + (g.targetAmount || 0), 0));
  const monthlyNetSavings = round2(monthlyIncome - monthlyExpenses);
  const monthlySavingsRate =
    monthlyIncome > 0 ? round2((monthlyNetSavings / monthlyIncome) * 100) : 0;

  const elapsedDays = getElapsedDaysInMonth(year, month);
  const averageDailySpending = round2(monthlyExpenses / elapsedDays);

  const enrichedGoals = goals.map((g) => {
    const remaining = round2(Math.max(0, g.targetAmount - g.currentAmount));
    const percentage = g.targetAmount > 0 ? round2(Math.min(100, (g.currentAmount / g.targetAmount) * 100)) : 0;
    return {
      ...g,
      remaining,
      percentage,
      completed: g.currentAmount >= g.targetAmount,
    };
  });

  return {
    period: { year, month },
    summary: {
      totalBalance,
      totalIncome,
      totalExpenses,
      totalSavings: totalGoalSavings,
      monthlyIncome,
      monthlyExpenses,
      monthlyNetSavings,
      monthlySavingsRate,
      averageDailySpending,
      monthlyTransactionCount,
      totalGoalTarget,
    },
    recentTransactions,
    budgetOverview: budgetSummary,
    goalsOverview: {
      totalSaved: totalGoalSavings,
      totalTarget: totalGoalTarget,
      activeCount: enrichedGoals.filter((g) => !g.completed).length,
      completedCount: enrichedGoals.filter((g) => g.completed).length,
      items: enrichedGoals.slice(0, 5),
    },
  };
}

async function computeCategoryBreakdown(userId, year, month, period = 'monthly') {
  const uid = new mongoose.Types.ObjectId(userId);
  let start;
  let end;

  if (period === 'yearly') {
    start = new Date(Date.UTC(year, 0, 1));
    end = new Date(Date.UTC(year + 1, 0, 1));
  } else if (period === 'weekly') {
    const now = new Date();
    const refEnd =
      year === now.getUTCFullYear() && month === now.getUTCMonth() + 1
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
        : new Date(Date.UTC(year, month, 1));
    end = refEnd;
    start = new Date(refEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else {
    ({ start, end } = getMonthRange(year, month));
  }

  const agg = await Transaction.aggregate([
    { $match: { userId: uid, type: 'expense', date: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: '$category',
        total: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { total: -1 } },
  ]);

  const grandTotal = round2(agg.reduce((sum, item) => sum + item.total, 0));
  const categories = agg.map((item) => ({
    category: item._id,
    total: round2(item.total),
    count: item.count,
    percentage: grandTotal > 0 ? round2((item.total / grandTotal) * 100) : 0,
  }));

  return {
    period,
    year,
    month,
    totalExpenses: grandTotal,
    categories,
    top5: categories.slice(0, 5),
  };
}

async function computeTrends(userId, year, month, period = 'monthly') {
  const uid = new mongoose.Types.ObjectId(userId);
  const { start: monthStart, end: monthEnd } = getMonthRange(year, month);

  // 1. Monthly Income vs Expenses & Monthly Savings Trend (12 months for selected year, or rolling 6/12 months)
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

  const monthlyAgg = await Transaction.aggregate([
    { $match: { userId: uid, date: { $gte: yearStart, $lt: yearEnd } } },
    {
      $group: {
        _id: { month: { $month: '$date' }, type: '$type' },
        total: { $sum: '$amount' },
      },
    },
  ]);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlySeries = monthNames.map((label, idx) => ({
    month: idx + 1,
    label,
    income: 0,
    expenses: 0,
    savings: 0,
  }));

  for (const row of monthlyAgg) {
    const slot = monthlySeries[row._id.month - 1];
    if (!slot) continue;
    if (row._id.type === 'income') slot.income = round2(row.total);
    if (row._id.type === 'expense') slot.expenses = round2(row.total);
  }
  for (const slot of monthlySeries) {
    slot.savings = round2(slot.income - slot.expenses);
  }

  // 2. Daily Spending Trend (for selected month OR last 7 days if weekly)
  let dailyStart = monthStart;
  let dailyEnd = monthEnd;
  if (period === 'weekly') {
    const now = new Date();
    const refEnd =
      year === now.getUTCFullYear() && month === now.getUTCMonth() + 1
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
        : monthEnd;
    dailyEnd = refEnd;
    dailyStart = new Date(refEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
  }

  const dailyAgg = await Transaction.aggregate([
    {
      $match: {
        userId: uid,
        type: 'expense',
        date: { $gte: dailyStart, $lt: dailyEnd },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
        total: { $sum: '$amount' },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const dailyMap = new Map(dailyAgg.map((d) => [d._id, round2(d.total)]));
  const dailySeries = [];
  const cursor = new Date(dailyStart);
  while (cursor < dailyEnd) {
    const key = cursor.toISOString().slice(0, 10);
    dailySeries.push({
      date: key,
      label: key.slice(5),
      spent: dailyMap.get(key) || 0,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // 3. Weekly Income vs Expenses (last 8 weeks for weekly view)
  const refNow = new Date();
  const eightWeeksAgo = new Date(Date.UTC(refNow.getUTCFullYear(), refNow.getUTCMonth(), refNow.getUTCDate() - 55));
  const weeklyAgg = await Transaction.aggregate([
    { $match: { userId: uid, date: { $gte: eightWeeksAgo } } },
    {
      $group: {
        _id: {
          isoWeekYear: { $isoWeekYear: '$date' },
          isoWeek: { $isoWeek: '$date' },
          type: '$type',
        },
        total: { $sum: '$amount' },
      },
    },
    { $sort: { '_id.isoWeekYear': 1, '_id.isoWeek': 1 } },
  ]);

  const weeklyMap = new Map();
  for (const row of weeklyAgg) {
    const key = `${row._id.isoWeekYear}-W${String(row._id.isoWeek).padStart(2, '0')}`;
    if (!weeklyMap.has(key)) {
      weeklyMap.set(key, { label: `W${row._id.isoWeek}`, key, income: 0, expenses: 0, savings: 0 });
    }
    const item = weeklyMap.get(key);
    if (row._id.type === 'income') item.income = round2(row.total);
    if (row._id.type === 'expense') item.expenses = round2(row.total);
    item.savings = round2(item.income - item.expenses);
  }

  // 4. Budget vs Actual for selected month
  const budgetSummary = await computeBudgetSummary(userId, year, month);

  return {
    period,
    year,
    month,
    monthlySeries,
    weeklySeries: Array.from(weeklyMap.values()),
    dailySeries,
    budgetVsActual: budgetSummary.categoryBudgets,
    overallBudget: {
      limit: budgetSummary.overallLimit,
      spent: budgetSummary.overallSpent,
      utilization: budgetSummary.overallUtilization,
    },
  };
}

async function computeFinancialInsights(userId, year, month) {
  const uid = new mongoose.Types.ObjectId(userId);
  const { start: currStart, end: currEnd } = getMonthRange(year, month);
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const { start: prevStart, end: prevEnd } = getMonthRange(prevYear, prevMonth);

  const [currTransactions, prevTransactions, budgetSummary] = await Promise.all([
    Transaction.find({ userId: uid, date: { $gte: currStart, $lt: currEnd } }).lean(),
    Transaction.find({ userId: uid, date: { $gte: prevStart, $lt: prevEnd } }).lean(),
    computeBudgetSummary(userId, year, month),
  ]);

  if (currTransactions.length === 0) {
    return {
      hasSufficientData: false,
      period: { year, month },
      metrics: null,
      insights: [],
      message: 'Add income or expense transactions for this month to unlock data-backed financial insights.',
    };
  }

  const currIncome = round2(
    currTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  );
  const currExpenses = round2(
    currTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  );
  const prevIncome = round2(
    prevTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  );
  const prevExpenses = round2(
    prevTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  );

  // Category totals current vs previous month
  const currCatMap = new Map();
  const prevCatMap = new Map();
  const daySpendMap = new Map();

  for (const t of currTransactions) {
    if (t.type !== 'expense') continue;
    currCatMap.set(t.category, round2((currCatMap.get(t.category) || 0) + t.amount));
    const dayKey = new Date(t.date).toISOString().slice(0, 10);
    daySpendMap.set(dayKey, round2((daySpendMap.get(dayKey) || 0) + t.amount));
  }
  for (const t of prevTransactions) {
    if (t.type !== 'expense') continue;
    prevCatMap.set(t.category, round2((prevCatMap.get(t.category) || 0) + t.amount));
  }

  // Highest spending category
  let highestCategory = null;
  for (const [category, amount] of currCatMap.entries()) {
    if (!highestCategory || amount > highestCategory.amount) {
      highestCategory = {
        category,
        amount,
        share: currExpenses > 0 ? round2((amount / currExpenses) * 100) : 0,
      };
    }
  }

  // Highest spending day
  let highestSpendingDay = null;
  for (const [date, amount] of daySpendMap.entries()) {
    if (!highestSpendingDay || amount > highestSpendingDay.amount) {
      highestSpendingDay = { date, amount };
    }
  }

  const elapsedDays = getElapsedDaysInMonth(year, month);
  const averageDailyExpenses = round2(currExpenses / elapsedDays);

  const spendingMoMChange =
    prevExpenses > 0 ? round2(((currExpenses - prevExpenses) / prevExpenses) * 100) : null;
  const incomeMoMChange =
    prevIncome > 0 ? round2(((currIncome - prevIncome) / prevIncome) * 100) : null;

  const savingsRate =
    currIncome > 0 ? round2(((currIncome - currExpenses) / currIncome) * 100) : null;

  // Categories with increased spending vs last month
  const increasedCategories = [];
  for (const [category, amount] of currCatMap.entries()) {
    const prevAmt = prevCatMap.get(category) || 0;
    if (prevAmt > 0 && amount > prevAmt) {
      const pctIncrease = round2(((amount - prevAmt) / prevAmt) * 100);
      if (pctIncrease >= 5) {
        increasedCategories.push({
          category,
          currentAmount: amount,
          previousAmount: prevAmt,
          percentIncrease: pctIncrease,
        });
      }
    }
  }
  increasedCategories.sort((a, b) => b.percentIncrease - a.percentIncrease);

  const insights = [];

  if (highestCategory) {
    insights.push({
      id: 'highest-category',
      severity: 'info',
      title: 'Top Expense Category',
      message: `${highestCategory.category} is your highest spending category this month (${highestCategory.share}% of total expenses).`,
    });
  }

  if (savingsRate !== null) {
    if (savingsRate >= 20) {
      insights.push({
        id: 'savings-rate',
        severity: 'positive',
        title: 'Strong Savings Rate',
        message: `You saved ${savingsRate}% of your income this month.`,
      });
    } else if (savingsRate >= 0) {
      insights.push({
        id: 'savings-rate',
        severity: 'info',
        title: 'Savings Rate',
        message: `You saved ${savingsRate}% of your income this month.`,
      });
    } else {
      insights.push({
        id: 'savings-rate',
        severity: 'danger',
        title: 'Deficit Spending',
        message: `Your expenses exceeded your income by ${Math.abs(round2(currIncome - currExpenses)).toLocaleString('en-IN')} this month.`,
      });
    }
  }

  if (budgetSummary.exists && budgetSummary.overallLimit > 0) {
    insights.push({
      id: 'overall-budget',
      severity:
        budgetSummary.overallStatus === 'exceeded'
          ? 'danger'
          : budgetSummary.overallStatus === 'warning'
            ? 'warning'
            : 'info',
      title: 'Monthly Budget Utilization',
      message: `You have used ${Math.round(budgetSummary.overallUtilization)}% of your monthly budget.`,
    });
  }

  for (const cb of budgetSummary.categoryBudgets) {
    if (cb.status === 'exceeded' || cb.status === 'warning') {
      insights.push({
        id: `cat-budget-${cb.category}`,
        severity: cb.status === 'exceeded' ? 'danger' : 'warning',
        title: `${cb.category} Budget Alert`,
        message: cb.message,
      });
    }
  }

  if (spendingMoMChange !== null) {
    if (spendingMoMChange > 0) {
      insights.push({
        id: 'mom-spending',
        severity: spendingMoMChange >= 15 ? 'warning' : 'info',
        title: 'Month-over-Month Spending',
        message: `Your total spending increased by ${spendingMoMChange}% compared to last month.`,
      });
    } else if (spendingMoMChange < 0) {
      insights.push({
        id: 'mom-spending',
        severity: 'positive',
        title: 'Reduced Spending',
        message: `Your total spending decreased by ${Math.abs(spendingMoMChange)}% compared to last month.`,
      });
    }
  }

  if (incomeMoMChange !== null && incomeMoMChange !== 0) {
    insights.push({
      id: 'mom-income',
      severity: incomeMoMChange > 0 ? 'positive' : 'warning',
      title: 'Month-over-Month Income',
      message:
        incomeMoMChange > 0
          ? `Your income increased by ${incomeMoMChange}% compared to last month.`
          : `Your income decreased by ${Math.abs(incomeMoMChange)}% compared to last month.`,
    });
  }

  for (const inc of increasedCategories.slice(0, 3)) {
    insights.push({
      id: `cat-increase-${inc.category}`,
      severity: inc.percentIncrease >= 20 ? 'warning' : 'info',
      title: `${inc.category} Spending Up`,
      message: `Your ${inc.category} expenses increased by ${inc.percentIncrease}% compared to last month.`,
    });
  }

  if (highestSpendingDay) {
    insights.push({
      id: 'highest-day',
      severity: 'info',
      title: 'Peak Spending Day',
      message: `Your highest spending day was ${highestSpendingDay.date} with ${highestSpendingDay.amount.toLocaleString('en-IN')} spent (daily average: ${averageDailyExpenses.toLocaleString('en-IN')}).`,
    });
  }

  return {
    hasSufficientData: true,
    period: { year, month },
    metrics: {
      highestCategory,
      highestSpendingDay,
      averageDailyExpenses,
      spendingMoMChange,
      incomeMoMChange,
      savingsRate,
      budgetUtilization: budgetSummary.overallUtilization,
      increasedCategories,
    },
    insights,
  };
}

module.exports = {
  computeBudgetSummary,
  computeOverview,
  computeCategoryBreakdown,
  computeTrends,
  computeFinancialInsights,
};
