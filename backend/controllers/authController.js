const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const {
  getRefreshSecret,
  signAccessToken,
  signRefreshToken,
} = require('../middleware/auth');
const { isStrongPassword, isValidEmail } = require('../middleware/validate');
const { seedDefaultCategoriesForUser } = require('../services/categoryService');

const SALT_ROUNDS = 12;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function getCookieOptions(maxAgeMs) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/finance',
    maxAge: maxAgeMs,
  };
}

function setAuthCookies(res, accessToken, refreshToken, rememberMe) {
  res.cookie('lifeos_finance_access', accessToken, getCookieOptions(15 * 60 * 1000));
  const refreshMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  res.cookie('lifeos_finance_refresh', refreshToken, getCookieOptions(refreshMs));
}

function clearAuthCookies(res) {
  const opts = getCookieOptions(0);
  res.clearCookie('lifeos_finance_access', opts);
  res.clearCookie('lifeos_finance_refresh', opts);
}

async function register(req, res, next) {
  try {
    const { name, email, password, confirmPassword, currency } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.',
      });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      currency: ['INR', 'USD', 'EUR', 'GBP'].includes(currency) ? currency : 'INR',
    });

    await seedDefaultCategoriesForUser(user._id);

    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id, false);
    user.refreshTokenHash = hashToken(refreshToken);
    await user.save();

    setAuthCookies(res, accessToken, refreshToken, false);

    return res.status(201).json({
      success: true,
      message: 'Finance account created successfully.',
      accessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password, rememberMe = false } = req.body || {};

    if (!isValidEmail(email) || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash +refreshTokenHash');

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id, !!rememberMe);
    user.refreshTokenHash = hashToken(refreshToken);
    await user.save();

    setAuthCookies(res, accessToken, refreshToken, !!rememberMe);

    return res.json({
      success: true,
      message: 'Signed in successfully.',
      accessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const rawRefresh = req.cookies && req.cookies.lifeos_finance_refresh;
    if (!rawRefresh) {
      return res.status(401).json({ success: false, message: 'Refresh token missing.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(rawRefresh, getRefreshSecret());
    } catch (_err) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
    }

    if (decoded.type !== 'refresh' || !decoded.sub) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Invalid refresh token.' });
    }

    const user = await User.findById(decoded.sub).select('+refreshTokenHash');
    if (!user || !user.refreshTokenHash || user.refreshTokenHash !== hashToken(rawRefresh)) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Session has been revoked. Please log in again.' });
    }

    const rememberMe = !!decoded.rem;
    const newAccessToken = signAccessToken(user._id);
    const newRefreshToken = signRefreshToken(user._id, rememberMe);
    user.refreshTokenHash = hashToken(newRefreshToken);
    await user.save();

    setAuthCookies(res, newAccessToken, newRefreshToken, rememberMe);

    return res.json({
      success: true,
      accessToken: newAccessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const rawRefresh = req.cookies && req.cookies.lifeos_finance_refresh;
    if (rawRefresh) {
      try {
        const decoded = jwt.verify(rawRefresh, getRefreshSecret());
        if (decoded && decoded.sub) {
          await User.findByIdAndUpdate(decoded.sub, { $set: { refreshTokenHash: null } });
        }
      } catch (_ignore) {
        // Ignore expired tokens during logout
      }
    }
    if (req.user && req.user._id) {
      await User.findByIdAndUpdate(req.user._id, { $set: { refreshTokenHash: null } });
    }

    clearAuthCookies(res);
    return res.json({ success: true, message: 'Logged out of Finance successfully.' });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
}

async function updateProfile(req, res, next) {
  try {
    const { name, currency } = req.body || {};
    const updates = {};
    if (typeof name === 'string' && name.trim().length >= 2) {
      updates.name = name.trim();
    }
    if (['INR', 'USD', 'EUR', 'GBP'].includes(currency)) {
      updates.currency = currency;
    }
    const updated = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true });
    return res.json({ success: true, user: updated.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Always return generic message to prevent email enumeration
    const responsePayload = {
      success: true,
      message: 'If an account exists for that email, a password reset token has been generated.',
    };

    if (user) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      user.resetPasswordTokenHash = hashToken(resetToken);
      user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
      await user.save();

      // In local/dev mode without SMTP configured, log token on server console only (or return dev preview if explicitly enabled)
      if (process.env.NODE_ENV !== 'production') {
        console.info(`[LIFEOS Finance Password Reset] Email: ${normalizedEmail} | Token: ${resetToken}`);
        if (process.env.EXPOSE_DEV_RESET_TOKEN === 'true') {
          responsePayload.devResetToken = resetToken;
        }
      }
    }

    return res.json(responsePayload);
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, newPassword, confirmPassword } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: 'Reset token is required.' });
    }
    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters with uppercase, lowercase, number, and special character.',
      });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    const tokenHash = hashToken(token.trim());
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+passwordHash +refreshTokenHash +resetPasswordTokenHash +resetPasswordExpires');

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpires = null;
    user.refreshTokenHash = null;
    await user.save();

    clearAuthCookies(res);
    return res.json({ success: true, message: 'Password reset successful. Please sign in with your new password.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  updateProfile,
  forgotPassword,
  resetPassword,
};
