import { financeApi, formatCurrency, MONTH_NAMES, escapeHtml } from './api.js';

export async function renderInsightsTab(container, ctx) {
  const { state, setPeriod } = ctx;
  const currency = state.user?.currency || 'INR';

  const data = await financeApi.get(`/analytics/insights?year=${state.year}&month=${state.month}`);
  const m = data.metrics;

  container.innerHTML = `
    <div class="period-bar">
      <div class="month-nav">
        <button class="icon-btn" id="insPrevMonth">‹</button>
        <div class="month-label">${MONTH_NAMES[state.month - 1]} ${state.year}</div>
        <button class="icon-btn" id="insNextMonth">›</button>
      </div>
      <span class="badge badge-accent">Rule-Based Real-Data Intelligence</span>
    </div>

    ${
      !data.hasSufficientData
        ? `<div class="card empty-state">
            <h4>Insufficient Financial Data for ${MONTH_NAMES[state.month - 1]} ${state.year}</h4>
            <p>${escapeHtml(data.message)}</p>
          </div>`
        : `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Highest Spending Category</div>
            <div class="kpi-value" style="font-size:18px;">${escapeHtml(m.highestCategory ? m.highestCategory.category : '—')}</div>
            <div class="kpi-sub">${m.highestCategory ? `${formatCurrency(m.highestCategory.amount, currency)} (${m.highestCategory.share}%)` : 'No expenses'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Highest Spending Day</div>
            <div class="kpi-value" style="font-size:18px;">${escapeHtml(m.highestSpendingDay ? m.highestSpendingDay.date : '—')}</div>
            <div class="kpi-sub">${m.highestSpendingDay ? formatCurrency(m.highestSpendingDay.amount, currency) : 'No expenses'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">MoM Spending Change</div>
            <div class="kpi-value ${m.spendingMoMChange > 0 ? 'text-expense' : m.spendingMoMChange < 0 ? 'text-income' : ''}">
              ${m.spendingMoMChange === null ? 'N/A' : `${m.spendingMoMChange > 0 ? '+' : ''}${m.spendingMoMChange}%`}
            </div>
            <div class="kpi-sub">${m.spendingMoMChange === null ? 'Need prior month data' : 'Compared to last month'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">MoM Income Change</div>
            <div class="kpi-value ${m.incomeMoMChange > 0 ? 'text-income' : m.incomeMoMChange < 0 ? 'text-expense' : ''}">
              ${m.incomeMoMChange === null ? 'N/A' : `${m.incomeMoMChange > 0 ? '+' : ''}${m.incomeMoMChange}%`}
            </div>
            <div class="kpi-sub">${m.incomeMoMChange === null ? 'Need prior month data' : 'Compared to last month'}</div>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px;">
          <div class="card-header">
            <h3 class="card-title">Generated Insights</h3>
          </div>
          <div class="grid-2">
            ${data.insights
              .map(
                (ins) => `
                <div class="insight-card ${ins.severity}">
                  <div class="insight-title">${escapeHtml(ins.title)}</div>
                  <div class="insight-msg">${escapeHtml(ins.message)}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>

        ${
          m.increasedCategories && m.increasedCategories.length > 0
            ? `<div class="card">
                <div class="card-header">
                  <h3 class="card-title">Categories with Increased Spending vs Last Month</h3>
                </div>
                <div class="table-wrap">
                  <table class="data-table responsive-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Last Month</th>
                        <th>This Month</th>
                        <th>Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${m.increasedCategories
                        .map(
                          (c) => `
                          <tr>
                            <td data-label="Category" class="cell-primary"><strong>${escapeHtml(c.category)}</strong></td>
                            <td data-label="Last Month">${formatCurrency(c.previousAmount, currency)}</td>
                            <td data-label="This Month">${formatCurrency(c.currentAmount, currency)}</td>
                            <td data-label="Change"><span class="badge badge-warning">+${c.percentIncrease}%</span></td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ''
        }
      `
    }
  `;

  container.querySelector('#insPrevMonth').addEventListener('click', () => {
    const mVal = state.month === 1 ? 12 : state.month - 1;
    const yVal = state.month === 1 ? state.year - 1 : state.year;
    setPeriod({ month: mVal, year: yVal });
  });
  container.querySelector('#insNextMonth').addEventListener('click', () => {
    const mVal = state.month === 12 ? 1 : state.month + 1;
    const yVal = state.month === 12 ? state.year + 1 : state.year;
    setPeriod({ month: mVal, year: yVal });
  });
}
