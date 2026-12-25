import { financeApi, formatCurrency, MONTH_NAMES, escapeHtml } from './api.js';

export async function renderBudgetsTab(container, ctx) {
  const { state, setPeriod, openModal, confirmDialog, toast, refreshActiveTab } = ctx;
  const currency = state.user?.currency || 'INR';

  const res = await financeApi.get(`/budgets?year=${state.year}&month=${state.month}`);
  const budget = res.budget;

  const openBudgetEditor = () => {
    const existingMap = new Map(
      (budget.categoryBudgets || []).map((cb) => [cb.category, cb.limit])
    );

    openModal({
      title: `Configure Budget — ${MONTH_NAMES[state.month - 1]} ${state.year}`,
      bodyHtml: `
        <form id="budgetEditForm">
          <div class="form-group">
            <label class="form-label" for="overallLimitInput">Overall Monthly Spending Budget</label>
            <input class="input" type="number" inputmode="decimal" min="0" step="0.01" id="overallLimitInput" value="${budget.overallLimit || ''}" placeholder="e.g., 45000" required />
          </div>
          <div style="margin:14px 0 8px;font-size:12px;font-weight:600;color:var(--text-secondary);">Category-Specific Monthly Limits (leave blank or 0 to skip)</div>
          <div style="max-height:300px;overflow-y:auto;padding-right:4px;">
            ${state.categories
              .map(
                (cat) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
                  <label style="font-size:13px;flex:1;">${escapeHtml(cat.icon || '🏷️')} ${escapeHtml(cat.name)}</label>
                  <input class="input cat-budget-input" type="number" inputmode="decimal" min="0" step="0.01"
                    data-cat-budget="${escapeHtml(cat.name)}"
                    value="${existingMap.has(cat.name) ? existingMap.get(cat.name) : ''}"
                    placeholder="0" />
                </div>`
              )
              .join('')}
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
            <button type="button" class="btn btn-secondary" id="budgetCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary" id="budgetSaveBtn">Save Budget</button>
          </div>
        </form>
      `,
      onMount(root, close) {
        root.querySelector('#budgetCancelBtn').addEventListener('click', close);
        root.querySelector('#budgetEditForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const overallLimit = Number(root.querySelector('#overallLimitInput').value || 0);
          if (!Number.isFinite(overallLimit) || overallLimit < 0) {
            toast('Overall limit cannot be negative.', 'error');
            return;
          }
          const categoryBudgets = [];
          root.querySelectorAll('[data-cat-budget]').forEach((inp) => {
            const val = Number(inp.value);
            if (Number.isFinite(val) && val > 0) {
              categoryBudgets.push({ category: inp.dataset.catBudget, limit: val });
            }
          });
          try {
            await financeApi.post('/budgets', {
              month: state.month,
              year: state.year,
              overallLimit,
              categoryBudgets,
            });
            toast('Monthly budget saved.', 'success');
            close();
            refreshActiveTab();
          } catch (err) {
            toast(err.message || 'Failed to save budget.', 'error');
          }
        });
      },
    });
  };

  const statusBadge = (status) => {
    if (status === 'exceeded') return '<span class="badge badge-danger">Exceeded (100%+)</span>';
    if (status === 'warning') return '<span class="badge badge-warning">Warning (80–99%)</span>';
    return '<span class="badge badge-success">Normal (&lt;80%)</span>';
  };

  container.innerHTML = `
    <div class="period-bar">
      <div class="month-nav">
        <button class="icon-btn" id="bPrevMonth">‹</button>
        <div class="month-label">${MONTH_NAMES[state.month - 1]} ${state.year}</div>
        <button class="icon-btn" id="bNextMonth">›</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" id="editBudgetBtn">${budget.exists ? 'Edit Budget' : '+ Set Monthly Budget'}</button>
        ${budget.exists ? `<button class="btn btn-danger btn-sm" id="resetBudgetBtn">Reset Budget</button>` : ''}
      </div>
    </div>

    <!-- Overall Monthly Budget Card -->
    <div class="card" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Overall Monthly Budget</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Live spending calculated directly from your ${MONTH_NAMES[state.month - 1]} transactions.</p>
        </div>
        ${budget.exists && budget.overallLimit > 0 ? statusBadge(budget.overallStatus) : '<span class="badge badge-muted">Not Configured</span>'}
      </div>

      ${
        !budget.exists || budget.overallLimit <= 0
          ? `<div class="empty-state"><h4>No overall limit configured for ${MONTH_NAMES[state.month - 1]} ${state.year}</h4><p>Actual spending so far: ${formatCurrency(budget.overallSpent, currency)}</p></div>`
          : `
          <div class="grid-3" style="margin-bottom:16px;">
            <div>
              <div class="kpi-label">Monthly Limit</div>
              <div style="font-size:20px;font-weight:700;">${formatCurrency(budget.overallLimit, currency)}</div>
            </div>
            <div>
              <div class="kpi-label">Actual Spent</div>
              <div style="font-size:20px;font-weight:700;" class="text-expense">${formatCurrency(budget.overallSpent, currency)}</div>
            </div>
            <div>
              <div class="kpi-label">Remaining Budget</div>
              <div style="font-size:20px;font-weight:700;" class="${budget.overallRemaining >= 0 ? 'text-income' : 'text-expense'}">${formatCurrency(budget.overallRemaining, currency)}</div>
            </div>
          </div>
          <div class="progress-track" style="height:12px;">
            <div class="progress-fill ${budget.overallStatus}" style="width:${Math.min(100, budget.overallUtilization)}%;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px;">
            <span style="color:var(--text-secondary);">${escapeHtml(budget.overallMessage || '')}</span>
            <strong>${budget.overallUtilization.toFixed(1)}%</strong>
          </div>`
      }
    </div>

    <!-- Category Budgets Grid -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Category Budgets</h3>
      </div>
      ${
        (budget.categoryBudgets || []).length === 0
          ? `<div class="empty-state"><h4>No category budgets set</h4><p>Click "${budget.exists ? 'Edit Budget' : '+ Set Monthly Budget'}" to assign limits per expense category.</p></div>`
          : `<div class="grid-2">
              ${budget.categoryBudgets
                .map(
                  (cb) => `
                  <div class="card" style="background:var(--bg-surface-2);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <strong>${escapeHtml(cb.category)}</strong>
                      ${statusBadge(cb.status)}
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">
                      <span>Spent: ${formatCurrency(cb.spent, currency)}</span>
                      <span>Limit: ${formatCurrency(cb.limit, currency)}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${cb.status}" style="width:${Math.min(100, cb.utilization)}%;"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:8px;">
                      <span style="color:var(--text-secondary);">${escapeHtml(cb.message || '')}</span>
                      <span class="${cb.remaining >= 0 ? 'text-income' : 'text-expense'}">
                        ${cb.remaining >= 0 ? `${formatCurrency(cb.remaining, currency)} left` : `Over by ${formatCurrency(Math.abs(cb.remaining), currency)}`}
                      </span>
                    </div>
                  </div>`
                )
                .join('')}
            </div>`
      }
    </div>
  `;

  container.querySelector('#bPrevMonth').addEventListener('click', () => {
    const m = state.month === 1 ? 12 : state.month - 1;
    const y = state.month === 1 ? state.year - 1 : state.year;
    setPeriod({ month: m, year: y });
  });
  container.querySelector('#bNextMonth').addEventListener('click', () => {
    const m = state.month === 12 ? 1 : state.month + 1;
    const y = state.month === 12 ? state.year + 1 : state.year;
    setPeriod({ month: m, year: y });
  });
  container.querySelector('#editBudgetBtn').addEventListener('click', openBudgetEditor);

  container.querySelector('#resetBudgetBtn')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Reset Monthly Budget',
      message: `Reset all overall and category budget limits for ${MONTH_NAMES[state.month - 1]} ${state.year}? Your transactions will not be affected.`,
      confirmLabel: 'Reset Budget',
    });
    if (!ok) return;
    try {
      await financeApi.del(`/budgets/${budget._id}`);
      toast('Monthly budget reset.', 'success');
      refreshActiveTab();
    } catch (err) {
      toast(err.message || 'Failed to reset budget.', 'error');
    }
  });
}
