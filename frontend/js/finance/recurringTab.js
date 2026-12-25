import { financeApi, PAYMENT_METHODS, formatCurrency, formatDate, escapeHtml } from './api.js';

export async function renderRecurringTab(container, ctx) {
  const { state, openModal, confirmDialog, toast, refreshActiveTab } = ctx;
  const currency = state.user?.currency || 'INR';

  const res = await financeApi.get('/recurring');
  const schedules = res.recurring || [];
  const catNames = Array.from(new Set([...state.categories.map((c) => c.name), 'Salary', 'Freelance']));

  const openRecurringModal = (item = null) => {
    const isEdit = Boolean(item);
    const today = new Date().toISOString().slice(0, 10);

    openModal({
      title: isEdit ? 'Edit Recurring Schedule' : 'Schedule Recurring Transaction',
      bodyHtml: `
        <form id="recModalForm">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="recType">Type</label>
              <select class="select" id="recType">
                <option value="expense" ${(!item || item.type === 'expense') ? 'selected' : ''}>Expense</option>
                <option value="income" ${item?.type === 'income' ? 'selected' : ''}>Income</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="recAmount">Amount</label>
              <input class="input" type="number" inputmode="decimal" step="0.01" min="0.01" id="recAmount" value="${item ? item.amount : ''}" required />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="recCategory">Category</label>
              <select class="select" id="recCategory">
                ${catNames.map((c) => `<option value="${escapeHtml(c)}" ${item?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="recPayment">Payment Method</label>
              <select class="select" id="recPayment">
                ${PAYMENT_METHODS.map((pm) => `<option value="${pm}" ${(item?.paymentMethod || 'Bank Transfer') === pm ? 'selected' : ''}>${pm}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="recDesc">Description</label>
              <input class="input" id="recDesc" value="${escapeHtml(item?.description || '')}" placeholder="e.g., Monthly Rent, Salary, Broadband" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="recFreq">Frequency</label>
              <select class="select" id="recFreq">
                <option value="weekly" ${item?.frequency === 'weekly' ? 'selected' : ''}>Weekly</option>
                <option value="monthly" ${(!item || item.frequency === 'monthly') ? 'selected' : ''}>Monthly</option>
                <option value="yearly" ${item?.frequency === 'yearly' ? 'selected' : ''}>Yearly</option>
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="recStart">Start Date</label>
              <input class="input" type="date" id="recStart" value="${item ? formatDate(item.startDate) : today}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="recEnd">End Date (Optional)</label>
              <input class="input" type="date" id="recEnd" value="${item?.endDate ? formatDate(item.endDate) : ''}" />
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
            <button type="button" class="btn btn-secondary" id="recCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Schedule'}</button>
          </div>
        </form>
      `,
      onMount(root, close) {
        root.querySelector('#recCancelBtn').addEventListener('click', close);
        root.querySelector('#recModalForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            type: root.querySelector('#recType').value,
            amount: Number(root.querySelector('#recAmount').value),
            category: root.querySelector('#recCategory').value,
            paymentMethod: root.querySelector('#recPayment').value,
            description: root.querySelector('#recDesc').value.trim(),
            frequency: root.querySelector('#recFreq').value,
            startDate: root.querySelector('#recStart').value,
            endDate: root.querySelector('#recEnd').value || null,
          };
          try {
            if (isEdit) {
              await financeApi.put(`/recurring/${item._id}`, payload);
              toast('Recurring schedule updated.', 'success');
            } else {
              await financeApi.post('/recurring', payload);
              toast('Recurring schedule created (idempotent processor active).', 'success');
            }
            close();
            refreshActiveTab();
          } catch (err) {
            toast(err.message || 'Failed to save schedule.', 'error');
          }
        });
      },
    });
  };

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Recurring Transactions (${schedules.length})</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
            Processed server-side with unique occurrence keys — refreshing or reopening LIFEOS will never create duplicates.
          </p>
        </div>
        <button class="btn btn-primary btn-sm" id="addRecBtn">+ Schedule Recurring</button>
      </div>

      ${
        schedules.length === 0
          ? `<div class="empty-state"><h4>No recurring schedules</h4><p>Automate monthly salary, rent, subscriptions, bills, or investments.</p></div>`
          : `
          <div class="table-wrap">
            <table class="data-table responsive-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Frequency</th>
                  <th>Amount</th>
                  <th>Next Run</th>
                  <th>Status</th>
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${schedules
                  .map(
                    (s) => `
                    <tr>
                      <td data-label="Schedule" class="cell-primary">
                        <div style="font-weight:500;">${escapeHtml(s.description)}</div>
                        <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(s.paymentMethod)} · Start ${formatDate(s.startDate)}${s.endDate ? ` → End ${formatDate(s.endDate)}` : ''}</div>
                      </td>
                      <td data-label="Category"><span class="badge badge-muted">${escapeHtml(s.category)}</span></td>
                      <td data-label="Frequency" style="text-transform:capitalize;">${escapeHtml(s.frequency)}</td>
                      <td data-label="Amount" class="cell-amount ${s.type === 'income' ? 'text-income' : 'text-expense'}" style="font-weight:600;">
                        ${s.type === 'income' ? '+' : '-'}${formatCurrency(s.amount, currency)}
                      </td>
                      <td data-label="Next Run">${formatDate(s.nextExecutionDate)}</td>
                      <td data-label="Status">
                        <span class="badge ${s.enabled ? 'badge-success' : 'badge-muted'}">${s.enabled ? 'Active' : 'Paused'}</span>
                      </td>
                      <td data-label="Actions" class="cell-actions">
                        <button class="btn btn-secondary btn-sm" data-toggle-rec="${s._id}">${s.enabled ? 'Pause' : 'Enable'}</button>
                        <button class="btn btn-ghost btn-sm" data-edit-rec="${s._id}">Edit</button>
                        <button class="btn btn-danger btn-sm" data-del-rec="${s._id}">Delete</button>
                      </td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
      }
    </div>
  `;

  container.querySelector('#addRecBtn').addEventListener('click', () => openRecurringModal(null));
  container.querySelectorAll('[data-toggle-rec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = schedules.find((x) => x._id === btn.dataset.toggleRec);
      if (!item) return;
      try {
        await financeApi.put(`/recurring/${item._id}`, { enabled: !item.enabled });
        toast(item.enabled ? 'Schedule paused.' : 'Schedule enabled.', 'info');
        refreshActiveTab();
      } catch (err) {
        toast(err.message || 'Update failed.', 'error');
      }
    });
  });
  container.querySelectorAll('[data-edit-rec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = schedules.find((x) => x._id === btn.dataset.editRec);
      if (item) openRecurringModal(item);
    });
  });
  container.querySelectorAll('[data-del-rec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = schedules.find((x) => x._id === btn.dataset.delRec);
      const ok = await confirmDialog({
        title: 'Delete Recurring Schedule',
        message: `Delete "${escapeHtml(item?.description || 'this schedule')}"? Already generated historical transactions remain intact.`,
        confirmLabel: 'Delete',
      });
      if (!ok) return;
      try {
        await financeApi.del(`/recurring/${btn.dataset.delRec}`);
        toast('Recurring schedule deleted.', 'success');
        refreshActiveTab();
      } catch (err) {
        toast(err.message || 'Delete failed.', 'error');
      }
    });
  });
}
