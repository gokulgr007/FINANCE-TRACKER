import {
  financeApi,
  PAYMENT_METHODS,
  formatCurrency,
  formatDate,
  escapeHtml,
} from './api.js';

const txFilters = {
  search: '',
  type: '',
  category: '',
  paymentMethod: '',
  startDate: '',
  endDate: '',
  sort: 'newest',
  page: 1,
  limit: 15,
};

export function openTransactionModal({ transaction = null, categories = [], openModal, toast, onSaved }) {
  const isEdit = Boolean(transaction);
  const today = new Date().toISOString().slice(0, 10);
  const categoryNames = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...(transaction?.category ? [transaction.category] : []),
      'Salary',
      'Freelance',
    ])
  );

  openModal({
    title: isEdit ? 'Edit Transaction' : 'Add Transaction',
    bodyHtml: `
      <form id="txModalForm" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="txType">Type</label>
            <select class="select" id="txType" required>
              <option value="expense" ${(!transaction || transaction.type === 'expense') ? 'selected' : ''}>Expense</option>
              <option value="income" ${transaction?.type === 'income' ? 'selected' : ''}>Income</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="txAmount">Amount</label>
            <input class="input" type="number" step="0.01" min="0.01" id="txAmount" value="${transaction ? transaction.amount : ''}" placeholder="0.00" required />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="txCategory">Category</label>
            <select class="select" id="txCategory" required>
              ${categoryNames
                .map(
                  (name) => `<option value="${escapeHtml(name)}" ${transaction?.category === name ? 'selected' : ''}>${escapeHtml(name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="txPayment">Payment Method</label>
            <select class="select" id="txPayment" required>
              ${PAYMENT_METHODS.map(
                (pm) => `<option value="${pm}" ${(transaction?.paymentMethod || 'UPI') === pm ? 'selected' : ''}>${pm}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="txDesc">Description</label>
            <input class="input" type="text" id="txDesc" maxlength="200" value="${escapeHtml(transaction?.description || '')}" placeholder="e.g., Grocery run, Monthly salary" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="txDate">Date</label>
            <input class="input" type="date" id="txDate" value="${transaction ? formatDate(transaction.date) : today}" required />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="txNotes">Notes (Optional)</label>
          <textarea class="textarea" id="txNotes" maxlength="500" placeholder="Additional context or receipt reference...">${escapeHtml(transaction?.notes || '')}</textarea>
        </div>

        <div id="txModalError" class="auth-error hidden"></div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
          <button type="button" class="btn btn-secondary" id="txCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="txSubmitBtn">${isEdit ? 'Save Changes' : 'Add Transaction'}</button>
        </div>
      </form>
    `,
    onMount(root, close) {
      root.querySelector('#txCancelBtn').addEventListener('click', close);
      root.querySelector('#txModalForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = root.querySelector('#txModalError');
        const submitBtn = root.querySelector('#txSubmitBtn');

        const payload = {
          type: root.querySelector('#txType').value,
          amount: Number(root.querySelector('#txAmount').value),
          category: root.querySelector('#txCategory').value,
          paymentMethod: root.querySelector('#txPayment').value,
          description: root.querySelector('#txDesc').value.trim(),
          date: root.querySelector('#txDate').value,
          notes: root.querySelector('#txNotes').value.trim(),
        };

        if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
          errBox.textContent = 'Amount must be a positive number greater than 0.';
          errBox.classList.remove('hidden');
          return;
        }
        if (!payload.description) {
          errBox.textContent = 'Description is required.';
          errBox.classList.remove('hidden');
          return;
        }
        if (!payload.date || Number.isNaN(new Date(payload.date).getTime())) {
          errBox.textContent = 'Please select a valid date.';
          errBox.classList.remove('hidden');
          return;
        }

        submitBtn.disabled = true;
        errBox.classList.add('hidden');
        try {
          if (isEdit) {
            await financeApi.put(`/transactions/${transaction._id}`, payload);
            toast('Transaction updated.', 'success');
          } else {
            await financeApi.post('/transactions', payload);
            toast('Transaction added.', 'success');
          }
          close();
          if (typeof onSaved === 'function') onSaved();
        } catch (err) {
          errBox.textContent = err.message || 'Failed to save transaction.';
          errBox.classList.remove('hidden');
          submitBtn.disabled = false;
        }
      });
    },
  });
}

export async function renderTransactionsTab(container, ctx) {
  const { state, openModal, confirmDialog, toast, refreshActiveTab } = ctx;
  const currency = state.user?.currency || 'INR';

  const params = new URLSearchParams();
  Object.entries(txFilters).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined) params.set(k, String(v));
  });

  const data = await financeApi.get(`/transactions?${params.toString()}`);
  const items = data.transactions || [];
  const pag = data.pagination || { page: 1, totalPages: 1, total: 0 };

  const catOptions = Array.from(new Set([...state.categories.map((c) => c.name), 'Salary', 'Freelance']));

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Transactions (${pag.total})</h3>
        </div>
        <button class="btn btn-primary btn-sm" id="txTabAddBtn">+ New Transaction</button>
      </div>

      <!-- Search & Filters -->
      <div class="filter-bar">
        <input class="input" id="fSearch" placeholder="Search description or notes..." value="${escapeHtml(txFilters.search)}" />
        <select class="select" id="fType">
          <option value="">All Types</option>
          <option value="income" ${txFilters.type === 'income' ? 'selected' : ''}>Income</option>
          <option value="expense" ${txFilters.type === 'expense' ? 'selected' : ''}>Expense</option>
        </select>
        <select class="select" id="fCategory">
          <option value="">All Categories</option>
          ${catOptions.map((c) => `<option value="${escapeHtml(c)}" ${txFilters.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select class="select" id="fPayment">
          <option value="">All Payments</option>
          ${PAYMENT_METHODS.map((pm) => `<option value="${pm}" ${txFilters.paymentMethod === pm ? 'selected' : ''}>${pm}</option>`).join('')}
        </select>
        <select class="select" id="fSort">
          <option value="newest" ${txFilters.sort === 'newest' ? 'selected' : ''}>Newest First</option>
          <option value="oldest" ${txFilters.sort === 'oldest' ? 'selected' : ''}>Oldest First</option>
          <option value="highest" ${txFilters.sort === 'highest' ? 'selected' : ''}>Highest Amount</option>
          <option value="lowest" ${txFilters.sort === 'lowest' ? 'selected' : ''}>Lowest Amount</option>
        </select>
      </div>

      <div class="filter-bar-row2">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <label class="form-label">From</label>
          <input type="date" class="input" id="fStartDate" style="width:auto;" value="${escapeHtml(txFilters.startDate)}" />
          <label class="form-label">To</label>
          <input type="date" class="input" id="fEndDate" style="width:auto;" value="${escapeHtml(txFilters.endDate)}" />
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary btn-sm" id="applyTxFilterBtn">Apply Filters</button>
          <button class="btn btn-ghost btn-sm" id="resetTxFilterBtn">Reset</button>
        </div>
      </div>

      ${
        items.length === 0
          ? `<div class="empty-state"><h4>No matching transactions</h4><p>Try adjusting your filters or add a new transaction.</p></div>`
          : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Payment</th>
                  <th>Amount</th>
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${items
                  .map(
                    (tx) => `
                    <tr>
                      <td style="white-space:nowrap;">${formatDate(tx.date)}</td>
                      <td>
                        <div style="font-weight:500;">${escapeHtml(tx.description)}</div>
                        ${tx.notes ? `<div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(tx.notes)}</div>` : ''}
                      </td>
                      <td><span class="badge badge-muted">${escapeHtml(tx.category)}</span></td>
                      <td>${escapeHtml(tx.paymentMethod)}</td>
                      <td style="font-weight:600;white-space:nowrap;" class="${tx.type === 'income' ? 'text-income' : 'text-expense'}">
                        ${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, currency)}
                      </td>
                      <td style="text-align:right;white-space:nowrap;">
                        <button class="btn btn-ghost btn-sm" data-edit-tx="${tx._id}">Edit</button>
                        <button class="btn btn-danger btn-sm" data-del-tx="${tx._id}">Delete</button>
                      </td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="pagination-bar">
            <span>Page ${pag.page} of ${pag.totalPages} (${pag.total} total)</span>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-secondary btn-sm" id="txPrevPage" ${pag.page <= 1 ? 'disabled' : ''}>← Previous</button>
              <button class="btn btn-secondary btn-sm" id="txNextPage" ${pag.page >= pag.totalPages ? 'disabled' : ''}>Next →</button>
            </div>
          </div>`
      }
    </div>
  `;

  const applyFilters = () => {
    txFilters.search = container.querySelector('#fSearch').value.trim();
    txFilters.type = container.querySelector('#fType').value;
    txFilters.category = container.querySelector('#fCategory').value;
    txFilters.paymentMethod = container.querySelector('#fPayment').value;
    txFilters.sort = container.querySelector('#fSort').value;
    txFilters.startDate = container.querySelector('#fStartDate').value;
    txFilters.endDate = container.querySelector('#fEndDate').value;
    txFilters.page = 1;
    refreshActiveTab();
  };

  container.querySelector('#txTabAddBtn').addEventListener('click', () => {
    openTransactionModal({
      categories: state.categories,
      openModal,
      toast,
      onSaved: refreshActiveTab,
    });
  });

  container.querySelector('#applyTxFilterBtn').addEventListener('click', applyFilters);
  container.querySelector('#fSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyFilters();
  });
  container.querySelector('#fSort').addEventListener('change', applyFilters);

  container.querySelector('#resetTxFilterBtn').addEventListener('click', () => {
    Object.assign(txFilters, {
      search: '', type: '', category: '', paymentMethod: '', startDate: '', endDate: '', sort: 'newest', page: 1,
    });
    refreshActiveTab();
  });

  container.querySelector('#txPrevPage')?.addEventListener('click', () => {
    txFilters.page = Math.max(1, pag.page - 1);
    refreshActiveTab();
  });
  container.querySelector('#txNextPage')?.addEventListener('click', () => {
    txFilters.page = Math.min(pag.totalPages, pag.page + 1);
    refreshActiveTab();
  });

  container.querySelectorAll('[data-edit-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tx = items.find((x) => x._id === btn.dataset.editTx);
      if (!tx) return;
      openTransactionModal({
        transaction: tx,
        categories: state.categories,
        openModal,
        toast,
        onSaved: refreshActiveTab,
      });
    });
  });

  container.querySelectorAll('[data-del-tx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tx = items.find((x) => x._id === btn.dataset.delTx);
      const ok = await confirmDialog({
        title: 'Delete Transaction',
        message: `Are you sure you want to delete "${escapeHtml(tx?.description || 'this transaction')}"? This action updates all analytics and budgets immediately.`,
        confirmLabel: 'Delete',
      });
      if (!ok) return;
      try {
        await financeApi.del(`/transactions/${btn.dataset.delTx}`);
        toast('Transaction deleted.', 'success');
        refreshActiveTab();
      } catch (err) {
        toast(err.message || 'Delete failed.', 'error');
      }
    });
  });
}
