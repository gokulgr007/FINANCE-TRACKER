import { financeApi, formatCurrency, formatDate, escapeHtml } from './api.js';

export async function renderGoalsTab(container, ctx) {
  const { state, openModal, confirmDialog, toast, refreshActiveTab } = ctx;
  const currency = state.user?.currency || 'INR';

  const res = await financeApi.get('/goals');
  const activeGoals = res.activeGoals || [];
  const completedGoals = res.completedGoals || [];
  const allGoals = res.goals || [];

  const openGoalModal = (goal = null) => {
    const isEdit = Boolean(goal);
    const defaultTargetDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    openModal({
      title: isEdit ? 'Edit Savings Goal' : 'Create Savings Goal',
      bodyHtml: `
        <form id="goalModalForm">
          <div class="form-group">
            <label class="form-label" for="goalName">Goal Name</label>
            <input class="input" id="goalName" value="${escapeHtml(goal?.name || '')}" placeholder="e.g., Emergency Fund, Japan Trip" required />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="goalTarget">Target Amount</label>
              <input class="input" type="number" step="0.01" min="1" id="goalTarget" value="${goal ? goal.targetAmount : ''}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="goalCurrent">${isEdit ? 'Current Saved' : 'Initial Saved Amount'}</label>
              <input class="input" type="number" step="0.01" min="0" id="goalCurrent" value="${goal ? goal.currentAmount : 0}" required />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="goalDate">Target Date</label>
            <input class="input" type="date" id="goalDate" value="${goal ? formatDate(goal.targetDate) : defaultTargetDate}" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
            <button type="button" class="btn btn-secondary" id="goalCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Update Goal' : 'Create Goal'}</button>
          </div>
        </form>
      `,
      onMount(root, close) {
        root.querySelector('#goalCancelBtn').addEventListener('click', close);
        root.querySelector('#goalModalForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            name: root.querySelector('#goalName').value.trim(),
            targetAmount: Number(root.querySelector('#goalTarget').value),
            currentAmount: Number(root.querySelector('#goalCurrent').value || 0),
            targetDate: root.querySelector('#goalDate').value,
          };
          try {
            if (isEdit) {
              await financeApi.put(`/goals/${goal._id}`, payload);
              toast('Savings goal updated.', 'success');
            } else {
              await financeApi.post('/goals', payload);
              toast('Savings goal created.', 'success');
            }
            close();
            refreshActiveTab();
          } catch (err) {
            toast(err.message || 'Failed to save goal.', 'error');
          }
        });
      },
    });
  };

  const openTransferModal = (goal, mode) => {
    const isWithdraw = mode === 'withdraw';
    openModal({
      title: `${isWithdraw ? 'Withdraw from' : 'Add Money to'} ${escapeHtml(goal.name)}`,
      bodyHtml: `
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;">
          Current saved balance: <strong>${formatCurrency(goal.currentAmount, currency)}</strong> of ${formatCurrency(goal.targetAmount, currency)}
        </p>
        <form id="goalTransferForm">
          <div class="form-group">
            <label class="form-label" for="transferAmt">Amount</label>
            <input class="input" type="number" step="0.01" min="0.01" ${isWithdraw ? `max="${goal.currentAmount}"` : ''} id="transferAmt" placeholder="0.00" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
            <button type="button" class="btn btn-secondary" id="trCancelBtn">Cancel</button>
            <button type="submit" class="btn ${isWithdraw ? 'btn-danger' : 'btn-primary'}">${isWithdraw ? 'Withdraw' : 'Add Funds'}</button>
          </div>
        </form>
      `,
      onMount(root, close) {
        root.querySelector('#trCancelBtn').addEventListener('click', close);
        root.querySelector('#goalTransferForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const amount = Number(root.querySelector('#transferAmt').value);
          if (!Number.isFinite(amount) || amount <= 0) {
            toast('Enter a valid positive amount.', 'error');
            return;
          }
          if (isWithdraw && amount > goal.currentAmount) {
            toast('Withdrawal cannot exceed current saved amount.', 'error');
            return;
          }
          try {
            await financeApi.post(`/goals/${goal._id}/${mode}`, { amount });
            toast(isWithdraw ? 'Withdrawal recorded.' : 'Deposit added to goal!', 'success');
            close();
            refreshActiveTab();
          } catch (err) {
            toast(err.message || 'Action failed.', 'error');
          }
        });
      },
    });
  };

  const renderGoalCard = (g) => `
    <div class="card" style="background:var(--bg-surface-2);">
      <div class="card-header" style="margin-bottom:10px;">
        <div>
          <h4 style="font-size:15px;font-weight:600;">${escapeHtml(g.name)}</h4>
          <span style="font-size:11.5px;color:var(--text-muted);">Target Date: ${formatDate(g.targetDate)}</span>
        </div>
        ${g.completed ? '<span class="badge badge-success">Completed ✓</span>' : `<span class="badge badge-accent">${g.percentage}%</span>`}
      </div>

      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
        <span>Saved: <strong class="text-income">${formatCurrency(g.currentAmount, currency)}</strong></span>
        <span>Target: ${formatCurrency(g.targetAmount, currency)}</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill ${g.completed ? 'normal' : 'accent'}" style="width:${g.percentage}%;"></div>
      </div>
      <div style="font-size:12px;color:var(--text-secondary);margin-top:6px;">
        ${g.completed ? 'Goal reached!' : `Remaining: ${formatCurrency(g.remaining, currency)}`}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
        <button class="btn btn-primary btn-sm" data-deposit="${g._id}">+ Add Money</button>
        <button class="btn btn-secondary btn-sm" data-withdraw="${g._id}" ${g.currentAmount <= 0 ? 'disabled' : ''}>− Withdraw</button>
        <button class="btn btn-ghost btn-sm" data-edit-goal="${g._id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-goal="${g._id}">Delete</button>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div class="card" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Active Savings Goals (${activeGoals.length})</h3>
        </div>
        <button class="btn btn-primary btn-sm" id="addGoalBtn">+ New Savings Goal</button>
      </div>
      ${
        activeGoals.length === 0
          ? `<div class="empty-state"><h4>No active savings goals</h4><p>Create a goal to start tracking your progress.</p></div>`
          : `<div class="grid-2">${activeGoals.map(renderGoalCard).join('')}</div>`
      }
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Completed Goals (${completedGoals.length})</h3>
      </div>
      ${
        completedGoals.length === 0
          ? `<div class="empty-state"><h4>No completed goals yet</h4><p>Completed goals will appear here separately once 100% funded.</p></div>`
          : `<div class="grid-2">${completedGoals.map(renderGoalCard).join('')}</div>`
      }
    </div>
  `;

  container.querySelector('#addGoalBtn').addEventListener('click', () => openGoalModal(null));
  container.querySelectorAll('[data-deposit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = allGoals.find((x) => x._id === btn.dataset.deposit);
      if (g) openTransferModal(g, 'deposit');
    });
  });
  container.querySelectorAll('[data-withdraw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = allGoals.find((x) => x._id === btn.dataset.withdraw);
      if (g) openTransferModal(g, 'withdraw');
    });
  });
  container.querySelectorAll('[data-edit-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = allGoals.find((x) => x._id === btn.dataset.editGoal);
      if (g) openGoalModal(g);
    });
  });
  container.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const g = allGoals.find((x) => x._id === btn.dataset.delGoal);
      const ok = await confirmDialog({
        title: 'Delete Savings Goal',
        message: `Delete "${escapeHtml(g?.name || 'this goal')}"?`,
        confirmLabel: 'Delete',
      });
      if (!ok) return;
      try {
        await financeApi.del(`/goals/${btn.dataset.delGoal}`);
        toast('Savings goal deleted.', 'success');
        refreshActiveTab();
      } catch (err) {
        toast(err.message || 'Delete failed.', 'error');
      }
    });
  });
}
