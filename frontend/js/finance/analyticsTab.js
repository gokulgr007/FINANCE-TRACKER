import { financeApi, formatCurrency, MONTH_NAMES, escapeHtml } from './api.js';

let activeCharts = [];

function destroyCharts() {
  activeCharts.forEach((c) => {
    try { c.destroy(); } catch (_ignore) {}
  });
  activeCharts = [];
}

const CHART_PALETTE = [
  '#6366f1', '#10b981', '#f97316', '#ec4899', '#06b6d4',
  '#eab308', '#a855f7', '#ef4444', '#3b82f6', '#14b8a6',
];

const DARK_SCALES = {
  x: {
    ticks: { color: '#94a3b8', font: { size: 11 } },
    grid: { color: 'rgba(148, 163, 184, 0.08)' },
  },
  y: {
    ticks: { color: '#94a3b8', font: { size: 11 } },
    grid: { color: 'rgba(148, 163, 184, 0.08)' },
    beginAtZero: true,
  },
};

export async function renderAnalyticsTab(container, ctx) {
  destroyCharts();
  const { state, setPeriod } = ctx;
  const currency = state.user?.currency || 'INR';

  const [trends, catBreakdown] = await Promise.all([
    financeApi.get(`/analytics/trends?year=${state.year}&month=${state.month}&period=${state.period}`),
    financeApi.get(`/analytics/categories?year=${state.year}&month=${state.month}&period=${state.period}`),
  ]);

  const seriesForIncomeExpense =
    state.period === 'weekly' && trends.weeklySeries.length > 0
      ? trends.weeklySeries
      : trends.monthlySeries;

  const hasIncomeExpenseData = seriesForIncomeExpense.some((x) => x.income > 0 || x.expenses > 0);
  const hasCategories = (catBreakdown.categories || []).length > 0;
  const hasDaily = (trends.dailySeries || []).some((d) => d.spent > 0);
  const hasBudget = (trends.budgetVsActual || []).length > 0 || (trends.overallBudget?.limit > 0);

  container.innerHTML = `
    <div class="period-bar">
      <div class="month-nav">
        <button class="icon-btn" id="anPrevMonth">‹</button>
        <div class="month-label">${MONTH_NAMES[state.month - 1]} ${state.year}</div>
        <button class="icon-btn" id="anNextMonth">›</button>
      </div>
      <div class="segmented-control">
        ${['weekly', 'monthly', 'yearly']
          .map(
            (p) => `<button class="segmented-btn ${state.period === p ? 'active' : ''}" data-an-period="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <!-- 1. Monthly Income vs Expenses -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">${state.period === 'weekly' ? 'Weekly' : 'Monthly'} Income vs Expenses</h3>
        </div>
        ${
          hasIncomeExpenseData
            ? `<div class="chart-canvas-wrap"><canvas id="chartIncomeExpense"></canvas></div>`
            : `<div class="empty-state"><h4>No transaction data</h4><p>Add income and expense entries to view this chart.</p></div>`
        }
      </div>

      <!-- 2. Expense Breakdown by Category (Donut) -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">Expense Breakdown by Category (${state.period})</h3>
        </div>
        ${
          hasCategories
            ? `<div class="chart-canvas-wrap"><canvas id="chartCategoryDonut"></canvas></div>`
            : `<div class="empty-state"><h4>No expenses in this period</h4><p>Category breakdown updates automatically from real transactions.</p></div>`
        }
      </div>

      <!-- 3. Daily Spending Trend (Line) -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">Daily Spending Trend</h3>
        </div>
        ${
          hasDaily
            ? `<div class="chart-canvas-wrap"><canvas id="chartDailyTrend"></canvas></div>`
            : `<div class="empty-state"><h4>No daily expenses yet</h4><p>Record expenses in ${MONTH_NAMES[state.month - 1]} to chart daily velocity.</p></div>`
        }
      </div>

      <!-- 4. Monthly Savings Trend (Line) -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">Monthly Savings Trend (${state.year})</h3>
        </div>
        ${
          hasIncomeExpenseData
            ? `<div class="chart-canvas-wrap"><canvas id="chartSavingsTrend"></canvas></div>`
            : `<div class="empty-state"><h4>No savings history yet</h4><p>Savings trend reflects real monthly income minus expenses.</p></div>`
        }
      </div>

      <!-- 5. Budget vs Actual Spending -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">Budget vs Actual Spending</h3>
        </div>
        ${
          hasBudget
            ? `<div class="chart-canvas-wrap"><canvas id="chartBudgetActual"></canvas></div>`
            : `<div class="empty-state"><h4>No monthly budget configured</h4><p>Set category budgets in the Budgets tab to compare against actual spending.</p></div>`
        }
      </div>

      <!-- 6. Top 5 Expense Categories (Progress Bars) -->
      <div class="chart-card">
        <div class="card-header">
          <h3 class="card-title">Top 5 Expense Categories (${state.period})</h3>
        </div>
        ${
          (catBreakdown.top5 || []).length === 0
            ? `<div class="empty-state"><h4>No expense categories yet</h4></div>`
            : `<div style="display:flex;flex-direction:column;gap:14px;padding-top:6px;">
                ${catBreakdown.top5
                  .map(
                    (c, idx) => `
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px;">
                        <span>${idx + 1}. <strong>${escapeHtml(c.category)}</strong> <span style="color:var(--text-muted);font-size:11.5px;">(${c.count} tx)</span></span>
                        <span>${formatCurrency(c.total, currency)} (${c.percentage}%)</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${c.percentage}%;background:${CHART_PALETTE[idx % CHART_PALETTE.length]};"></div>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;

  container.querySelector('#anPrevMonth').addEventListener('click', () => {
    const m = state.month === 1 ? 12 : state.month - 1;
    const y = state.month === 1 ? state.year - 1 : state.year;
    setPeriod({ month: m, year: y });
  });
  container.querySelector('#anNextMonth').addEventListener('click', () => {
    const m = state.month === 12 ? 1 : state.month + 1;
    const y = state.month === 12 ? state.year + 1 : state.year;
    setPeriod({ month: m, year: y });
  });
  container.querySelectorAll('[data-an-period]').forEach((btn) => {
    btn.addEventListener('click', () => setPeriod({ period: btn.dataset.anPeriod }));
  });

  if (typeof window.Chart === 'undefined') return;
  const Chart = window.Chart;
  const legendConfig = { labels: { color: '#cbd5e1', boxWidth: 12, font: { size: 11 } } };

  // 1. Income vs Expenses Bar
  const incExpCanvas = container.querySelector('#chartIncomeExpense');
  if (incExpCanvas) {
    activeCharts.push(
      new Chart(incExpCanvas, {
        type: 'bar',
        data: {
          labels: seriesForIncomeExpense.map((x) => x.label),
          datasets: [
            { label: 'Income', data: seriesForIncomeExpense.map((x) => x.income), backgroundColor: '#10b981', borderRadius: 4 },
            { label: 'Expenses', data: seriesForIncomeExpense.map((x) => x.expenses), backgroundColor: '#ef4444', borderRadius: 4 },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: legendConfig }, scales: DARK_SCALES },
      })
    );
  }

  // 2. Category Donut
  const catCanvas = container.querySelector('#chartCategoryDonut');
  if (catCanvas) {
    activeCharts.push(
      new Chart(catCanvas, {
        type: 'doughnut',
        data: {
          labels: catBreakdown.categories.map((c) => c.category),
          datasets: [
            {
              data: catBreakdown.categories.map((c) => c.total),
              backgroundColor: catBreakdown.categories.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]),
              borderColor: '#121621',
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: { legend: { position: window.innerWidth < 768 ? 'bottom' : 'right', labels: { color: '#cbd5e1', boxWidth: 11, padding: 10, font: { size: 11 } } } },
        },
      })
    );
  }

  // 3. Daily Spending Line
  const dailyCanvas = container.querySelector('#chartDailyTrend');
  if (dailyCanvas) {
    activeCharts.push(
      new Chart(dailyCanvas, {
        type: 'line',
        data: {
          labels: trends.dailySeries.map((d) => d.label),
          datasets: [
            {
              label: 'Daily Spend',
              data: trends.dailySeries.map((d) => d.spent),
              borderColor: '#f97316',
              backgroundColor: 'rgba(249, 115, 22, 0.16)',
              fill: true,
              tension: 0.3,
              pointRadius: 2.5,
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: legendConfig }, scales: DARK_SCALES },
      })
    );
  }

  // 4. Monthly Savings Trend Line
  const savingsCanvas = container.querySelector('#chartSavingsTrend');
  if (savingsCanvas) {
    activeCharts.push(
      new Chart(savingsCanvas, {
        type: 'line',
        data: {
          labels: trends.monthlySeries.map((m) => m.label),
          datasets: [
            {
              label: 'Net Monthly Savings',
              data: trends.monthlySeries.map((m) => m.savings),
              borderColor: '#6366f1',
              backgroundColor: 'rgba(99, 102, 241, 0.16)',
              fill: true,
              tension: 0.35,
              pointRadius: 3,
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: legendConfig }, scales: DARK_SCALES },
      })
    );
  }

  // 5. Budget vs Actual Bar
  const budgetCanvas = container.querySelector('#chartBudgetActual');
  if (budgetCanvas) {
    const bItems =
      trends.budgetVsActual.length > 0
        ? trends.budgetVsActual
        : [{ category: 'Overall Monthly', limit: trends.overallBudget.limit, spent: trends.overallBudget.spent }];
    activeCharts.push(
      new Chart(budgetCanvas, {
        type: 'bar',
        data: {
          labels: bItems.map((b) => b.category),
          datasets: [
            { label: 'Budget Limit', data: bItems.map((b) => b.limit), backgroundColor: 'rgba(99, 102, 241, 0.7)', borderRadius: 4 },
            { label: 'Actual Spent', data: bItems.map((b) => b.spent), backgroundColor: 'rgba(239, 68, 68, 0.85)', borderRadius: 4 },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: legendConfig }, scales: DARK_SCALES },
      })
    );
  }
}
