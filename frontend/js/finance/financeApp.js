import { financeApi, clearAccessToken, setUnauthorizedHandler, escapeHtml } from './api.js';
import { renderAuthView } from './authView.js';
import { renderOverviewTab } from './overviewTab.js';
import { renderTransactionsTab, openTransactionModal } from './transactionsTab.js';
import { renderBudgetsTab } from './budgetsTab.js';
import { renderAnalyticsTab } from './analyticsTab.js';
import { renderGoalsTab } from './goalsTab.js';
import { renderRecurringTab } from './recurringTab.js';
import { renderInsightsTab } from './insightsTab.js';
import { renderSettingsTab } from './settingsTab.js';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: '◈', subtitle: 'Balances, cashflow summary, budgets, and goals at a glance.' },
  { id: 'transactions', label: 'Transactions', icon: '⇄', subtitle: 'Search, filter, sort, and manage all income and expenses.' },
  { id: 'budgets', label: 'Budgets', icon: '◫', subtitle: 'Monthly overall and category spending limits with live alerts.' },
  { id: 'analytics', label: 'Analytics', icon: '◔', subtitle: 'Interactive income, expense, savings, and budget charts.' },
  { id: 'goals', label: 'Savings Goals', icon: '◎', subtitle: 'Track progress toward your savings milestones.' },
  { id: 'recurring', label: 'Recurring', icon: '↻', subtitle: 'Automated weekly, monthly, and yearly schedules.' },
  { id: 'insights', label: 'Insights', icon: '✦', subtitle: 'Rule-based financial intelligence from your real transactions.' },
  { id: 'settings', label: 'Settings & Export', icon: '⚙', subtitle: 'Categories, currency preferences, CSV/JSON export, and import.' },
];

const VALID_TAB_IDS = new Set(NAV_ITEMS.map((item) => item.id));

function getInitialTabFromHash() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase();
  return VALID_TAB_IDS.has(hash) ? hash : 'overview';
}

const now = new Date();
const financeState = {
  user: null,
  activeTab: getInitialTabFromHash(),
  year: now.getFullYear(),
  month: now.getMonth() + 1,
  period: 'monthly',
  categories: [],
};

let activeContainer = null;
let activeHelpers = null;

async function loadCategories() {
  const res = await financeApi.get('/categories');
  financeState.categories = res.categories || [];
}

async function checkExistingSession() {
  try {
    const res = await financeApi.get('/auth/me');
    return res.user;
  } catch (_err) {
    const refreshed = await financeApi.tryRefreshToken();
    if (!refreshed) return null;
    try {
      const res = await financeApi.get('/auth/me');
      return res.user;
    } catch (_err2) {
      return null;
    }
  }
}

async function handleLogout() {
  try {
    await financeApi.post('/auth/logout', {});
  } catch (_ignore) {}
  clearAccessToken();
  financeState.user = null;
  financeState.categories = [];
  activeHelpers.toast('Signed out successfully.', 'info');
  renderAuthScreen();
}

function renderAuthScreen() {
  if (!activeContainer) return;
  renderAuthView(activeContainer, {
    toast: activeHelpers.toast,
    onAuthenticated: async (user) => {
      financeState.user = user;
      await loadCategories();
      renderStandaloneShell();
    },
  });
}

async function renderActiveTab() {
  const tabViewport = activeContainer?.querySelector('#financeTabViewport');
  if (!tabViewport) return;

  const currentNav = NAV_ITEMS.find((n) => n.id === financeState.activeTab) || NAV_ITEMS[0];
  const pageTitleEl = activeContainer.querySelector('#activeSectionTitle');
  const pageSubEl = activeContainer.querySelector('#activeSectionSubtitle');
  if (pageTitleEl) pageTitleEl.textContent = currentNav.label;
  if (pageSubEl) pageSubEl.textContent = currentNav.subtitle;

  activeContainer.querySelectorAll('[data-fin-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.finNav === financeState.activeTab);
  });

  const ctx = {
    state: financeState,
    ...activeHelpers,
    reloadCategories: loadCategories,
    refreshActiveTab: () => renderActiveTab(),
    switchTab: (tabId) => {
      if (!VALID_TAB_IDS.has(tabId)) return;
      financeState.activeTab = tabId;
      if (window.location.hash !== `#${tabId}`) {
        window.history.replaceState(null, '', `#${tabId}`);
      }
      renderActiveTab();
    },
    setPeriod: (patch) => {
      Object.assign(financeState, patch);
      renderActiveTab();
    },
    openAddTransaction: () => {
      openTransactionModal({
        categories: financeState.categories,
        openModal: activeHelpers.openModal,
        toast: activeHelpers.toast,
        onSaved: () => renderActiveTab(),
      });
    },
    logout: handleLogout,
  };

  tabViewport.innerHTML = `<div class="card" style="padding:36px;text-align:center;color:var(--text-secondary);">Loading...</div>`;

  try {
    switch (financeState.activeTab) {
      case 'overview':
        await renderOverviewTab(tabViewport, ctx);
        break;
      case 'transactions':
        await renderTransactionsTab(tabViewport, ctx);
        break;
      case 'budgets':
        await renderBudgetsTab(tabViewport, ctx);
        break;
      case 'analytics':
        await renderAnalyticsTab(tabViewport, ctx);
        break;
      case 'goals':
        await renderGoalsTab(tabViewport, ctx);
        break;
      case 'recurring':
        await renderRecurringTab(tabViewport, ctx);
        break;
      case 'insights':
        await renderInsightsTab(tabViewport, ctx);
        break;
      case 'settings':
        await renderSettingsTab(tabViewport, ctx);
        break;
      default:
        await renderOverviewTab(tabViewport, ctx);
    }
  } catch (err) {
    tabViewport.innerHTML = `
      <div class="card">
        <div class="auth-error">${escapeHtml(err.message || 'Failed to load view.')}</div>
        <button class="btn btn-secondary btn-sm" id="retryFinanceTabBtn">Retry</button>
      </div>
    `;
    tabViewport.querySelector('#retryFinanceTabBtn')?.addEventListener('click', renderActiveTab);
  }
}

function renderStandaloneShell() {
  if (!activeContainer || !financeState.user) return;

  const initials = (financeState.user.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  activeContainer.innerHTML = `
    <div class="lifeos-shell">
      <!-- Mobile Header -->
      <header class="mobile-header">
        <button id="mobileMenuBtn" class="icon-btn" aria-label="Toggle navigation">☰</button>
        <div class="brand-inline">
          <span class="brand-dot"></span>
          <span>FinVault</span>
        </div>
        <button id="mobileQuickAddBtn" class="btn btn-primary btn-sm">+ Add</button>
      </header>

      <!-- Standalone Finance Sidebar -->
      <aside id="finSidebar" class="sidebar" aria-label="Finance Navigation">
        <div class="sidebar-header">
          <div class="brand">
            <div class="brand-mark">₹</div>
            <div>
              <div class="brand-title">FinVault</div>
              <div class="brand-sub">Personal Finance</div>
            </div>
          </div>
          <button id="closeSidebarBtn" class="icon-btn mobile-only" aria-label="Close sidebar">✕</button>
        </div>

        <div class="sidebar-cta-wrap">
          <button class="btn btn-primary" id="sidebarQuickAddBtn" style="width:100%;">+ Add Transaction</button>
        </div>

        <nav class="sidebar-nav">
          ${NAV_ITEMS.map(
            (item) => `
              <button class="nav-item ${financeState.activeTab === item.id ? 'active' : ''}" data-fin-nav="${item.id}">
                <span class="nav-icon">${item.icon}</span>
                <span>${item.label}</span>
              </button>`
          ).join('')}
        </nav>

        <div class="sidebar-footer">
          <div class="sidebar-user-box">
            <span class="user-avatar">${escapeHtml(initials)}</span>
            <div class="sidebar-user-meta">
              <div class="sidebar-user-name">${escapeHtml(financeState.user.name)}</div>
              <div class="sidebar-user-email">${escapeHtml(financeState.user.email)}</div>
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" id="sidebarLogoutBtn" style="width:100%;justify-content:center;">Sign Out</button>
        </div>
      </aside>

      <div id="sidebarOverlay" class="sidebar-overlay hidden"></div>

      <!-- Main Finance Viewport -->
      <main class="main-content" tabindex="-1">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="activeSectionTitle">Overview</h1>
            <p class="page-subtitle" id="activeSectionSubtitle"></p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <button class="btn btn-primary btn-sm" id="topbarQuickAddBtn">+ Add Transaction</button>
          </div>
        </div>

        <div id="financeTabViewport"></div>
      </main>
    </div>
  `;

  const sidebar = activeContainer.querySelector('#finSidebar');
  const overlay = activeContainer.querySelector('#sidebarOverlay');

  const closeDrawer = () => {
    sidebar.classList.remove('open');
    overlay.classList.add('hidden');
  };

  activeContainer.querySelector('#mobileMenuBtn')?.addEventListener('click', () => {
    sidebar.classList.add('open');
    overlay.classList.remove('hidden');
  });
  activeContainer.querySelector('#closeSidebarBtn')?.addEventListener('click', closeDrawer);
  overlay?.addEventListener('click', closeDrawer);

  const openQuickAdd = () => {
    closeDrawer();
    openTransactionModal({
      categories: financeState.categories,
      openModal: activeHelpers.openModal,
      toast: activeHelpers.toast,
      onSaved: () => renderActiveTab(),
    });
  };

  activeContainer.querySelector('#sidebarQuickAddBtn')?.addEventListener('click', openQuickAdd);
  activeContainer.querySelector('#topbarQuickAddBtn')?.addEventListener('click', openQuickAdd);
  activeContainer.querySelector('#mobileQuickAddBtn')?.addEventListener('click', openQuickAdd);
  activeContainer.querySelector('#sidebarLogoutBtn')?.addEventListener('click', handleLogout);

  activeContainer.querySelectorAll('[data-fin-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      financeState.activeTab = btn.dataset.finNav;
      window.history.replaceState(null, '', `#${financeState.activeTab}`);
      closeDrawer();
      renderActiveTab();
    });
  });

  renderActiveTab();
}

export async function mountFinanceApp(container, helpers) {
  activeContainer = container;
  activeHelpers = helpers;

  window.addEventListener('hashchange', () => {
    if (!financeState.user) return;
    const target = getInitialTabFromHash();
    if (target !== financeState.activeTab) {
      financeState.activeTab = target;
      renderActiveTab();
    }
  });

  setUnauthorizedHandler(() => {
    financeState.user = null;
    renderAuthScreen();
  });

  container.innerHTML = `
    <div class="standalone-auth-screen">
      <div class="card" style="padding:32px 44px;text-align:center;color:var(--text-secondary);">
        Verifying your session...
      </div>
    </div>
  `;

  if (!financeState.user) {
    financeState.user = await checkExistingSession();
  }

  if (!financeState.user) {
    renderAuthScreen();
    return;
  }

  await loadCategories();
  renderStandaloneShell();
}
