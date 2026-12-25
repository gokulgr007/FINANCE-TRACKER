import { mountFinanceApp } from './finance/financeApp.js';

const appRoot = document.getElementById('appRoot');
const modalRoot = document.getElementById('modalRoot');
const toastRoot = document.getElementById('toastRoot');

export function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

export function openModal({ title, bodyHtml, footerHtml = '', onMount }) {
  modalRoot.innerHTML = `
    <div class="modal-panel">
      <div class="modal-handle mobile-only" aria-hidden="true"></div>
      <div class="modal-header">
        <h3 class="card-title">${title}</h3>
        <button class="icon-btn" id="modalCloseBtn" aria-label="Close">✕</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.body.classList.add('modal-open');

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
  };

  const close = () => {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    window.removeEventListener('keydown', onKeyDown);
  };

  window.addEventListener('keydown', onKeyDown);
  modalRoot.querySelector('#modalCloseBtn')?.addEventListener('click', close);
  modalRoot.onclick = (e) => {
    if (e.target === modalRoot) close();
  };

  if (typeof onMount === 'function') {
    onMount(modalRoot, close);
  }
  return close;
}

export function confirmDialog({ title = 'Confirm Action', message, confirmLabel = 'Delete', danger = true }) {
  return new Promise((resolve) => {
    openModal({
      title,
      bodyHtml: `<p style="color:var(--text-secondary);">${message}</p>`,
      footerHtml: `
        <button class="btn btn-secondary" id="confirmCancelBtn">Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmOkBtn">${confirmLabel}</button>
      `,
      onMount(root, close) {
        root.querySelector('#confirmCancelBtn').addEventListener('click', () => {
          close();
          resolve(false);
        });
        root.querySelector('#confirmOkBtn').addEventListener('click', () => {
          close();
          resolve(true);
        });
      },
    });
  });
}

mountFinanceApp(appRoot, { toast, openModal, confirmDialog });
