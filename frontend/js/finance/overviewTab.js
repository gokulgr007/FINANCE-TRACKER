import { financeApi, formatCurrency, formatDate, MONTH_NAMES, escapeHtml } from './api.js';

export async function renderOverviewTab(container, ctx) {
  const { state, setPeriod, switchTab } = ctx;
  const currency = state.user?.currency || 'INR';

  const [overview, insightsData, catData] = await Promise.all([
    financeApi.get(`/analytics/overview?year=${state.year}&month=${state.month}`),
    financeApi.get(`/analytics/insights?year=${state.year}&month=${state.month}`),
    financeApi.get(`/analytics/categories?year=${state.year}&month=${state.month}&period=${state.period}`),
  ]);

  const s = overview.summary;
  const budget = overview.budgetOverview;
  const goals = overview.goalsOverview;
  const recent = overview.recentTransactions || [];

  const goPrevMonth = () => {
    const m = state.month === 1 ? 12 : state.month - 1;
    const y = state.month === 1 ? state.year - 1 : state.year;
    setPeriod({ month: m, year: y });
  };
  const goNextMonth = () => {
    const m = state.month === 12 ? 1 : state.month + 1;
    const y = state.month === 12 ? state.year + 1 : state.year;
    setPeriod({ month: m, year: y });
  };

  container.innerHTML = `
    <div class="period-bar">
      <div class="month-nav">
        <button class="icon-btn" id="prevMonthBtn" aria-label="Previous month">‹</button>
        <div class="month-label">${MONTH_NAMES[state.month - 1]} ${state.year}</div>
        <button class="icon-btn" id="nextMonthBtn" aria-label="Next month">›</button>
        <input type="month" id="monthPicker" class="input" style="width:auto;padding:4px 8px;font-size:12px;"
          value="${state.year}-${String(state.month).padStart(2, '0')}" />
      </div>

      <div class="segmented-control" role="group" aria-label="Analytics period">
        ${['weekly', 'monthly', 'yearly']
          .map(
            (p) => `<button class="segmented-btn ${state.period === p ? 'active' : ''}" data-period="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`
          )
          .join('')}
      </div>
    </div>

    <!-- 8 KPI Summary Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Balance</div>
        <div class="kpi-value ${s.totalBalance >= 0 ? 'text-accent' : 'text-expense'}">${formatCurrency(s.totalBalance, currency)}</div>
        <div class="kpi-sub">All-time net cashflow</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Income</div>
        <div class="kpi-value text-income">${formatCurrency(s.totalIncome, currency)}</div>
        <div class="kpi-sub">Cumulative earnings</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Expenses</div>
        <div class="kpi-value text-expense">${formatCurrency(s.totalExpenses, currency)}</div>
        <div class="kpi-sub">Cumulative spending</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Savings</div>
        <div class="kpi-value text-income">${formatCurrency(s.totalSavings, currency)}</div>
        <div class="kpi-sub">Across ${goals.activeCount + goals.completedCount} savings goal(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Monthly Income</div>
        <div class="kpi-value text-income">${formatCurrency(s.monthlyIncome, currency)}</div>
        <div class="kpi-sub">${MONTH_NAMES[state.month - 1]} ${state.year}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Monthly Expenses</div>
        <div class="kpi-value text-expense">${formatCurrency(s.monthlyExpenses, currency)}</div>
        <div class="kpi-sub">${s.monthlyTransactionCount} transaction(s) this month</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Monthly Savings Rate</div>
        <div class="kpi-value ${s.monthlySavingsRate >= 20 ? 'text-income' : s.monthlySavingsRate < 0 ? 'text-expense' : ''}">${s.monthlySavingsRate.toFixed(1)}%</div>
        <div class="kpi-sub">Net: ${formatCurrency(s.monthlyNetSavings, currency)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Average Daily Spending</div>
        <div class="kpi-value">${formatCurrency(s.averageDailySpending, currency)}</div>
        <div class="kpi-sub">Per day in ${MONTH_NAMES[state.month - 1]}</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <!-- Recent Transactions -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Recent Transactions</h3>
          <button class="btn btn-ghost btn-sm" id="ovViewAllTx">View All →</button>
        </div>
        ${
          recent.length === 0
            ? `<div class="empty-state"><h4>No transactions yet</h4><p>Add your first income or expense to populate live analytics.</p></div>`
            : recent
                .map(
                  (tx) => `
                  <div class="item-row">
                    <div>
                      <div style="font-weight:500;">${escapeHtml(tx.description)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(tx.category)} · ${escapeHtml(tx.paymentMethod)} · ${formatDate(tx.date)}</div>
                    </div>
                    <div style="font-weight:600;" class="${tx.type === 'income' ? 'text-income' : 'text-expense'}">
                      ${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, currency)}
                    </div>
                  </div>`
                )
                .join('')
        }
      </div>

      <!-- Budget & Period Category Overview -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Monthly Budget Overview</h3>
          <button class="btn btn-ghost btn-sm" id="ovManageBudget">Manage →</button>
        </div>
        ${
          !budget.exists || budget.overallLimit <= 0
            ? `<div class="empty-state"><h4>No monthly budget set</h4><p>Configure an overall and category budget for ${MONTH_NAMES[state.month - 1]}.</p></div>`
            : `
              <div style="margin-bottom:14px;">
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;">
                  <span>Overall Spent: <strong>${formatCurrency(budget.overallSpent, currency)}</strong></span>
                  <span>Limit: ${formatCurrency(budget.overallLimit, currency)}</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill ${budget.overallStatus}" style="width:${Math.min(100, budget.overallUtilization)}%;"></div>
                </div>
                <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:12px;color:var(--text-secondary);">
                  <span>${budget.overallMessage || ''}</span>
                  <span>Remaining: ${formatCurrency(budget.overallRemaining, currency)}</span>
                </div>
              </div>
              ${budget.categoryBudgets
                .slice(0, 4)
                .map(
                  (cb) => `
                  <div style="margin-top:10px;">
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                      <span>${escapeHtml(cb.category)}</span>
                      <span>${formatCurrency(cb.spent, currency)} / ${formatCurrency(cb.limit, currency)} (${Math.round(cb.utilization)}%)</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${cb.status}" style="width:${Math.min(100, cb.utilization)}%;"></div>
                    </div>
                  </div>`
                )
                .join('')}
            `
        }

        <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:600;color:var(--text-secondary);">Top Spending (${state.period})</span>
            <span style="font-size:12px;color:var(--text-muted);">${formatCurrency(catData.totalExpenses, currency)}</span>
          </div>
          ${
            catData.top5.length === 0
              ? `<p style="font-size:12px;color:var(--text-muted);">No expenses recorded in this ${state.period} window.</p>`
              : catData.top5
                  .slice(0, 3)
                  .map(
                    (c) => `
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:4px 0;">
                      <span>${escapeHtml(c.category)}</span>
                      <span>${formatCurrency(c.total, currency)} (${c.percentage}%)</span>
                    </div>`
                  )
                  .join('')
          }
        </div>
      </div>
    </div>

    <div class="grid-2">
      <!-- Savings Goals Overview -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Savings Goals</h3>
          <button class="btn btn-ghost btn-sm" id="ovViewGoals">Manage →</button>
        </div>
        ${
          goals.items.length === 0
            ? `<div class="empty-state"><h4>No savings goals yet</h4><p>Create a goal for your emergency fund, travel, or investments.</p></div>`
            : goals.items
                .map(
                  (g) => `
                  <div style="margin-bottom:14px;">
                    <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px;">
                      <span style="font-weight:500;">${escapeHtml(g.name)} ${g.completed ? '<span class="badge badge-success">Completed</span>' : ''}</span>
                      <span>${formatCurrency(g.currentAmount, currency)} / ${formatCurrency(g.targetAmount, currency)}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${g.completed ? 'normal' : 'accent'}" style="width:${g.percentage}%;"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-muted);margin-top:4px;">
                      <span>${g.percentage}% funded</span>
                      <span>Target: ${formatDate(g.targetDate)}</span>
                    </div>
                  </div>`
                )
                .join('')
        }
      </div>

      <!-- Financial Insights Preview -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Financial Insights</h3>
          <button class="btn btn-ghost btn-sm" id="ovViewInsights">All Insights →</button>
        </div>
        ${
          !insightsData.hasSufficientData || insightsData.insights.length === 0
            ? `<div class="empty-state"><h4>Insufficient Data</h4><p>${escapeHtml(insightsData.message || 'Add transactions to generate insights.')}</p></div>`
            : `<div style="display:flex;flex-direction:column;gap:10px;">
                ${insightsData.insights
                  .slice(0, 4)
                  .map(
                    (ins) => `
                    <div class="insight-card ${ins.severity}">
                      <div class="insight-title">${escapeHtml(ins.title)}</div>
                      <div class="insight-msg">${escapeHtml(ins.message)}</div>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;

  container.querySelector('#prevMonthBtn').addEventListener('click', goPrevMonth);
  container.querySelector('#nextMonthBtn').addEventListener('click', goNextMonth);
  container.querySelector('#monthPicker').addEventListener('change', (e) => {
    const [y, m] = e.target.value.split('-').map(Number);
    if (y && m) setPeriod({ year: y, month: m });
  });
  container.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => setPeriod({ period: btn.dataset.period }));
  });
  container.querySelector('#ovViewAllTx').addEventListener('click', () => switchTab('transactions'));
  container.querySelector('#ovManageBudget').addEventListener('click', () => switchTab('budgets'));
  container.querySelector('#ovViewGoals').addEventListener('click', () => switchTab('goals'));
  container.querySelector('#ovViewInsights').addEventListener('click', () => switchTab('insights'));
}
