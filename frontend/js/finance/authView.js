import { financeApi, setAccessToken } from './api.js';

function evaluatePasswordStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-Z]/.test(pwd)) score += 1;
  if (/[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
  return score;
}

export function renderAuthView(container, { onAuthenticated, toast }) {
  let mode = 'login'; // 'login' | 'register' | 'forgot' | 'reset'
  let errorMsg = '';
  let successMsg = '';
  let loading = false;

  const render = () => {
    let formHtml = '';

    if (mode === 'login') {
      formHtml = `
        <div class="auth-badge">🔒 Encrypted Personal Vault</div>
        <h2 class="auth-title">Sign in to your account</h2>
        <p class="auth-sub">Track transactions, budgets, savings goals, and live financial insights.</p>
        ${errorMsg ? `<div class="auth-error">${errorMsg}</div>` : ''}
        ${successMsg ? `<div class="auth-success">${successMsg}</div>` : ''}
        <form id="financeLoginForm" novalidate>
          <div class="form-group">
            <label class="form-label" for="loginEmail">Email Address</label>
            <input class="input" type="email" id="loginEmail" autocomplete="email" placeholder="you@example.com" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="loginPassword">Password</label>
            <div class="password-wrap">
              <input class="input" type="password" id="loginPassword" autocomplete="current-password" placeholder="Enter your password" required />
              <button type="button" class="password-toggle" data-toggle-pwd="loginPassword">Show</button>
            </div>
          </div>
          <div class="auth-meta-row">
            <label class="checkbox-label">
              <input type="checkbox" id="loginRemember" />
              <span>Remember me (30 days)</span>
            </label>
            <button type="button" class="link-btn" id="goForgotBtn">Forgot password?</button>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" ${loading ? 'disabled' : ''}>
            ${loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p style="text-align:center;margin-top:18px;font-size:13px;color:var(--text-secondary);">
          Don't have an account? <button type="button" class="link-btn" id="goRegisterBtn">Create account</button>
        </p>
      `;
    } else if (mode === 'register') {
      formHtml = `
        <div class="auth-badge">✨ Get Started</div>
        <h2 class="auth-title">Create your Finance account</h2>
        <p class="auth-sub">Your financial records are privately isolated and backed by MongoDB Atlas.</p>
        ${errorMsg ? `<div class="auth-error">${errorMsg}</div>` : ''}
        <form id="financeRegisterForm" novalidate>
          <div class="form-group">
            <label class="form-label" for="regName">Full Name</label>
            <input class="input" type="text" id="regName" autocomplete="name" placeholder="Alex Morgan" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="regEmail">Email Address</label>
            <input class="input" type="email" id="regEmail" autocomplete="email" placeholder="you@example.com" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="regPassword">Password</label>
            <div class="password-wrap">
              <input class="input" type="password" id="regPassword" autocomplete="new-password" placeholder="Min 8 chars, upper, lower, number & symbol" required />
              <button type="button" class="password-toggle" data-toggle-pwd="regPassword">Show</button>
            </div>
            <div class="strength-bar"><div id="pwdStrengthFill" class="strength-fill" style="width:0%;"></div></div>
            <div id="pwdStrengthLabel" style="font-size:11px;color:var(--text-muted);margin-top:3px;">Use uppercase, lowercase, number, and symbol</div>
          </div>
          <div class="form-group">
            <label class="form-label" for="regConfirm">Confirm Password</label>
            <div class="password-wrap">
              <input class="input" type="password" id="regConfirm" autocomplete="new-password" placeholder="Re-enter password" required />
              <button type="button" class="password-toggle" data-toggle-pwd="regConfirm">Show</button>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" ${loading ? 'disabled' : ''}>
            ${loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>
        <p style="text-align:center;margin-top:18px;font-size:13px;color:var(--text-secondary);">
          Already have an account? <button type="button" class="link-btn" id="goLoginBtn">Sign in</button>
        </p>
      `;
    } else if (mode === 'forgot') {
      formHtml = `
        <div class="auth-badge">🔑 Account Recovery</div>
        <h2 class="auth-title">Reset your password</h2>
        <p class="auth-sub">Enter your email address to generate a password reset token.</p>
        ${errorMsg ? `<div class="auth-error">${errorMsg}</div>` : ''}
        ${successMsg ? `<div class="auth-success">${successMsg}</div>` : ''}
        <form id="financeForgotForm" novalidate>
          <div class="form-group">
            <label class="form-label" for="forgotEmail">Email Address</label>
            <input class="input" type="email" id="forgotEmail" placeholder="you@example.com" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" ${loading ? 'disabled' : ''}>
            ${loading ? 'Sending...' : 'Request Reset Token'}
          </button>
        </form>
        <div style="display:flex;justify-content:space-between;margin-top:18px;font-size:13px;">
          <button type="button" class="link-btn" id="goLoginBtn">← Back to Sign In</button>
          <button type="button" class="link-btn" id="goResetBtn">Have a token?</button>
        </div>
      `;
    } else if (mode === 'reset') {
      formHtml = `
        <div class="auth-badge">🔑 New Password</div>
        <h2 class="auth-title">Set a new password</h2>
        <p class="auth-sub">Paste your reset token and choose a strong new password.</p>
        ${errorMsg ? `<div class="auth-error">${errorMsg}</div>` : ''}
        <form id="financeResetForm" novalidate>
          <div class="form-group">
            <label class="form-label" for="resetToken">Reset Token</label>
            <input class="input" type="text" id="resetToken" placeholder="Paste reset token" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="resetNewPwd">New Password</label>
            <div class="password-wrap">
              <input class="input" type="password" id="resetNewPwd" placeholder="Strong new password" required />
              <button type="button" class="password-toggle" data-toggle-pwd="resetNewPwd">Show</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="resetConfirmPwd">Confirm New Password</label>
            <input class="input" type="password" id="resetConfirmPwd" placeholder="Confirm new password" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" ${loading ? 'disabled' : ''}>
            ${loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
        <p style="text-align:center;margin-top:18px;font-size:13px;">
          <button type="button" class="link-btn" id="goLoginBtn">← Back to Sign In</button>
        </p>
      `;
    }

    container.innerHTML = `
      <div class="standalone-auth-screen">
        <div class="auth-brand-header">
          <div class="brand-mark">₹</div>
          <div>
            <div class="auth-brand-name">FinVault</div>
            <div class="auth-brand-tag">Personal Finance Management</div>
          </div>
        </div>
        <div class="finance-auth-card">${formHtml}</div>
        <p class="auth-footer-note">Protected with bcrypt hashing, JWT sessions &amp; HTTP-only secure cookies.</p>
      </div>
    `;

    container.querySelectorAll('[data-toggle-pwd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = container.querySelector(`#${btn.dataset.togglePwd}`);
        if (!input) return;
        const hidden = input.type === 'password';
        input.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? 'Hide' : 'Show';
      });
    });

    container.querySelector('#goRegisterBtn')?.addEventListener('click', () => {
      mode = 'register'; errorMsg = ''; successMsg = ''; render();
    });
    container.querySelector('#goLoginBtn')?.addEventListener('click', () => {
      mode = 'login'; errorMsg = ''; successMsg = ''; render();
    });
    container.querySelector('#goForgotBtn')?.addEventListener('click', () => {
      mode = 'forgot'; errorMsg = ''; successMsg = ''; render();
    });
    container.querySelector('#goResetBtn')?.addEventListener('click', () => {
      mode = 'reset'; errorMsg = ''; successMsg = ''; render();
    });

    const regPwd = container.querySelector('#regPassword');
    if (regPwd) {
      regPwd.addEventListener('input', () => {
        const score = evaluatePasswordStrength(regPwd.value);
        const fill = container.querySelector('#pwdStrengthFill');
        const label = container.querySelector('#pwdStrengthLabel');
        const widths = ['0%', '25%', '45%', '65%', '85%', '100%'];
        const colors = ['#ef4444', '#ef4444', '#f59e0b', '#f59e0b', '#10b981', '#10b981'];
        const texts = ['Enter a password', 'Weak', 'Fair', 'Almost there', 'Good', 'Strong password'];
        fill.style.width = widths[score];
        fill.style.background = colors[score];
        label.textContent = texts[score];
      });
    }

    container.querySelector('#financeLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = container.querySelector('#loginEmail').value.trim();
      const password = container.querySelector('#loginPassword').value;
      const rememberMe = container.querySelector('#loginRemember').checked;

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorMsg = 'Please enter a valid email address.';
        return render();
      }
      if (!password) {
        errorMsg = 'Please enter your password.';
        return render();
      }

      loading = true; errorMsg = ''; render();
      try {
        const res = await financeApi.post('/auth/login', { email, password, rememberMe });
        setAccessToken(res.accessToken);
        toast(`Welcome back, ${res.user.name}!`, 'success');
        onAuthenticated(res.user);
      } catch (err) {
        loading = false;
        errorMsg = err.message || 'Sign in failed.';
        render();
      }
    });

    container.querySelector('#financeRegisterForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = container.querySelector('#regName').value.trim();
      const email = container.querySelector('#regEmail').value.trim();
      const password = container.querySelector('#regPassword').value;
      const confirmPassword = container.querySelector('#regConfirm').value;

      if (name.length < 2) {
        errorMsg = 'Please enter your full name (at least 2 characters).';
        return render();
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorMsg = 'Please enter a valid email address.';
        return render();
      }
      if (evaluatePasswordStrength(password) < 5) {
        errorMsg = 'Password must be at least 8 characters with uppercase, lowercase, a number, and a special character.';
        return render();
      }
      if (password !== confirmPassword) {
        errorMsg = 'Passwords do not match.';
        return render();
      }

      loading = true; errorMsg = ''; render();
      try {
        const res = await financeApi.post('/auth/register', { name, email, password, confirmPassword });
        setAccessToken(res.accessToken);
        toast('Account created successfully!', 'success');
        onAuthenticated(res.user);
      } catch (err) {
        loading = false;
        errorMsg = err.message || 'Registration failed.';
        render();
      }
    });

    container.querySelector('#financeForgotForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = container.querySelector('#forgotEmail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorMsg = 'Please enter a valid email address.';
        return render();
      }
      loading = true; errorMsg = ''; successMsg = ''; render();
      try {
        const res = await financeApi.post('/auth/forgot-password', { email });
        loading = false;
        successMsg = res.devResetToken
          ? `${res.message} Dev Token: ${res.devResetToken}`
          : `${res.message} (Check your backend server console in local development.)`;
        render();
      } catch (err) {
        loading = false;
        errorMsg = err.message || 'Unable to process request.';
        render();
      }
    });

    container.querySelector('#financeResetForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const token = container.querySelector('#resetToken').value.trim();
      const newPassword = container.querySelector('#resetNewPwd').value;
      const confirmPassword = container.querySelector('#resetConfirmPwd').value;
      if (!token) {
        errorMsg = 'Reset token is required.';
        return render();
      }
      if (evaluatePasswordStrength(newPassword) < 5) {
        errorMsg = 'New password must be at least 8 characters with uppercase, lowercase, number, and symbol.';
        return render();
      }
      if (newPassword !== confirmPassword) {
        errorMsg = 'Passwords do not match.';
        return render();
      }

      loading = true; errorMsg = ''; render();
      try {
        await financeApi.post('/auth/reset-password', { token, newPassword, confirmPassword });
        loading = false;
        mode = 'login';
        successMsg = 'Password updated successfully. Please sign in.';
        render();
      } catch (err) {
        loading = false;
        errorMsg = err.message || 'Password reset failed.';
        render();
      }
    });
  };

  render();
}
