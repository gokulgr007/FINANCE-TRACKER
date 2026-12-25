import { financeApi, escapeHtml } from './api.js';

export async function renderSettingsTab(container, ctx) {
  const { state, openModal, confirmDialog, toast, reloadCategories, refreshActiveTab, logout } = ctx;

  const openCategoryModal = (cat = null) => {
    const isEdit = Boolean(cat);
    openModal({
      title: isEdit ? 'Edit Category' : 'Create Custom Category',
      bodyHtml: `
        <form id="catModalForm">
          <div class="form-group">
            <label class="form-label" for="catName">Category Name</label>
            <input class="input" id="catName" value="${escapeHtml(cat?.name || '')}" placeholder="e.g., Pet Care, Fitness" required />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="catIcon">Icon (Emoji)</label>
              <input class="input" id="catIcon" maxlength="8" value="${escapeHtml(cat?.icon || '🏷️')}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="catColor">Color</label>
              <input class="input" type="color" id="catColor" value="${escapeHtml(cat?.color || '#6366f1')}" style="height:40px;padding:4px;" />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
            <button type="button" class="btn btn-secondary" id="catCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Category'}</button>
          </div>
        </form>
      `,
      onMount(root, close) {
        root.querySelector('#catCancelBtn').addEventListener('click', close);
        root.querySelector('#catModalForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            name: root.querySelector('#catName').value.trim(),
            icon: root.querySelector('#catIcon').value.trim() || '🏷️',
            color: root.querySelector('#catColor').value,
          };
          try {
            if (isEdit) {
              await financeApi.put(`/categories/${cat._id}`, payload);
              toast('Category updated (historical records synced).', 'success');
            } else {
              await financeApi.post('/categories', payload);
              toast('Custom category created.', 'success');
            }
            await reloadCategories();
            close();
            refreshActiveTab();
          } catch (err) {
            toast(err.message || 'Category operation failed.', 'error');
          }
        });
      },
    });
  };

  container.innerHTML = `
    <div class="grid-2" style="margin-bottom:16px;">
      <!-- Profile & Currency -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Account &amp; Currency</h3>
        </div>
        <form id="profileForm">
          <div class="form-group">
            <label class="form-label">Full Name</label>
            <input class="input" id="profName" value="${escapeHtml(state.user?.name || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="input" value="${escapeHtml(state.user?.email || '')}" disabled />
          </div>
          <div class="form-group">
            <label class="form-label">Display Currency</label>
            <select class="select" id="profCurrency">
              ${['INR', 'USD', 'EUR', 'GBP']
                .map((cur) => `<option value="${cur}" ${state.user?.currency === cur ? 'selected' : ''}>${cur}</option>`)
                .join('')}
            </select>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
            <button type="submit" class="btn btn-primary btn-sm">Save Preferences</button>
            <button type="button" class="btn btn-danger btn-sm" id="settingsLogoutBtn">Sign Out</button>
          </div>
        </form>
      </div>

      <!-- Export Data -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Export Financial Data</h3>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:14px;">
          Download your transactions as CSV or export a complete JSON backup (transactions, categories, budgets, savings goals, and recurring schedules).
        </p>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="expStart">Start Date (Optional)</label>
            <input class="input" type="date" id="expStart" />
          </div>
          <div class="form-group">
            <label class="form-label" for="expEnd">End Date (Optional)</label>
            <input class="input" type="date" id="expEnd" />
          </div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="exportCsvBtn">Export Transactions (CSV)</button>
          <button class="btn btn-secondary btn-sm" id="exportJsonBtn">Export Full Backup (JSON)</button>
        </div>
      </div>
    </div>

    <!-- Import / Restore JSON Backup -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Import Transactions from JSON Backup</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
            Safely import transactions from a previously exported FinVault JSON backup. Duplicates are skipped automatically and existing MongoDB records are never overwritten.
          </p>
        </div>
      </div>

      <div id="importProgressWrap" class="hidden" style="margin-bottom:14px;">
        <div class="progress-track"><div id="importProgressFill" class="progress-fill accent" style="width:0%;"></div></div>
        <div id="importStatusText" style="font-size:12px;color:var(--text-secondary);margin-top:6px;"></div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <input type="file" id="importJsonFile" accept="application/json" class="input" style="max-width:340px;" />
        <button class="btn btn-primary btn-sm" id="runImportBtn">Import JSON Transactions</button>
      </div>
    </div>

    <!-- Category Management -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Expense &amp; Income Categories (${state.categories.length})</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
            Predefined categories are protected from deletion; custom categories can be added, renamed, or safely removed.
          </p>
        </div>
        <button class="btn btn-primary btn-sm" id="addCatBtn">+ Add Custom Category</button>
      </div>

      <div class="grid-3">
        ${state.categories
          .map(
            (c) => `
            <div class="card" style="background:var(--bg-surface-2);padding:14px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;background:${escapeHtml(c.color)}22;border:1px solid ${escapeHtml(c.color)}66;">${escapeHtml(c.icon)}</span>
                  <strong>${escapeHtml(c.name)}</strong>
                </div>
                <span class="badge ${c.isDefault ? 'badge-muted' : 'badge-accent'}">${c.isDefault ? 'Default' : 'Custom'}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-ghost btn-sm" data-edit-cat="${c._id}">Rename / Style</button>
                ${!c.isDefault ? `<button class="btn btn-danger btn-sm" data-del-cat="${c._id}">Delete</button>` : ''}
              </div>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  // Profile Save
  container.querySelector('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await financeApi.put('/auth/me', {
        name: container.querySelector('#profName').value.trim(),
        currency: container.querySelector('#profCurrency').value,
      });
      state.user = res.user;
      toast('Profile preferences updated.', 'success');
      refreshActiveTab();
    } catch (err) {
      toast(err.message || 'Update failed.', 'error');
    }
  });

  container.querySelector('#settingsLogoutBtn').addEventListener('click', logout);

  // Exports
  const getExportQuery = () => {
    const p = new URLSearchParams();
    const s = container.querySelector('#expStart').value;
    const e = container.querySelector('#expEnd').value;
    if (s) p.set('startDate', s);
    if (e) p.set('endDate', e);
    return p.toString() ? `?${p.toString()}` : '';
  };

  container.querySelector('#exportCsvBtn').addEventListener('click', async () => {
    try {
      await financeApi.download(`/export/csv${getExportQuery()}`, 'finvault-transactions.csv');
      toast('CSV exported successfully.', 'success');
    } catch (err) {
      toast(err.message || 'CSV export failed.', 'error');
    }
  });

  container.querySelector('#exportJsonBtn').addEventListener('click', async () => {
    try {
      await financeApi.download(`/export/json${getExportQuery()}`, 'finvault-backup.json');
      toast('JSON backup exported successfully.', 'success');
    } catch (err) {
      toast(err.message || 'JSON export failed.', 'error');
    }
  });

  // Safe JSON Import
  container.querySelector('#runImportBtn').addEventListener('click', async () => {
    const fileInput = container.querySelector('#importJsonFile');
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      toast('Please choose a JSON backup file first.', 'warning');
      return;
    }

    const wrap = container.querySelector('#importProgressWrap');
    const fill = container.querySelector('#importProgressFill');
    const status = container.querySelector('#importStatusText');
    const btn = container.querySelector('#runImportBtn');

    wrap.classList.remove('hidden');
    btn.disabled = true;
    fill.className = 'progress-fill accent';
    fill.style.width = '30%';
    status.textContent = 'Reading backup file...';

    try {
      const parsed = JSON.parse(await file.text());
      let records = [];
      if (Array.isArray(parsed)) {
        records = parsed;
      } else if (Array.isArray(parsed.transactions)) {
        records = parsed.transactions;
      } else if (parsed.advancedFinance && Array.isArray(parsed.advancedFinance.transactions)) {
        records = parsed.advancedFinance.transactions;
      } else if (parsed.finance && Array.isArray(parsed.finance.transactions)) {
        records = parsed.finance.transactions;
      }

      if (records.length === 0) {
        throw new Error('No transaction records found in this JSON file.');
      }

      fill.style.width = '65%';
      status.textContent = `Importing ${records.length} record(s) safely...`;

      const res = await financeApi.post('/transactions/migrate', { records });
      fill.style.width = '100%';
      fill.className = 'progress-fill normal';
      status.textContent = `${res.message} (Failed: ${res.summary.failed}).`;
      toast(res.message, 'success');
    } catch (err) {
      fill.style.width = '100%';
      fill.className = 'progress-fill exceeded';
      status.textContent = `Import failed: ${err.message}`;
      toast(err.message || 'Import failed.', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Categories
  container.querySelector('#addCatBtn').addEventListener('click', () => openCategoryModal(null));
  container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = state.categories.find((c) => c._id === btn.dataset.editCat);
      if (cat) openCategoryModal(cat);
    });
  });
  container.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cat = state.categories.find((c) => c._id === btn.dataset.delCat);
      const ok = await confirmDialog({
        title: 'Delete Custom Category',
        message: `Delete "${escapeHtml(cat?.name || '')}"? Existing transactions in this category will be safely reassigned to "Other".`,
        confirmLabel: 'Delete Category',
      });
      if (!ok) return;
      try {
        await financeApi.del(`/categories/${btn.dataset.delCat}`);
        await reloadCategories();
        toast('Custom category deleted.', 'success');
        refreshActiveTab();
      } catch (err) {
        toast(err.message || 'Delete failed.', 'error');
      }
    });
  });
}
