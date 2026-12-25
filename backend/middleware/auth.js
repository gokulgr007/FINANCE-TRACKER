const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || `${getJwtSecret()}_refresh`;
}

function signAccessToken(userId) {
  return jwt.sign({ sub: userId.toString(), type: 'access' }, getJwtSecret(), {
    expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
  });
}

function signRefreshToken(userId, rememberMe = false) {
  const expiresIn = rememberMe
    ? process.env.JWT_REFRESH_REMEMBER_EXPIRES || '30d'
    : process.env.JWT_REFRESH_EXPIRES || '7d';
  return jwt.sign({ sub: userId.toString(), type: 'refresh', rem: !!rememberMe }, getRefreshSecret(), {
    expiresIn,
  });
}

async function requireFinanceAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.lifeos_finance_access) {
      token = req.cookies.lifeos_finance_access;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'Authentication required to access Finance resources.',
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.type !== 'access' || !decoded.sub) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid authentication token.',
      });
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Account associated with this session no longer exists.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Session expired. Refreshing authentication.',
      });
    }
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Invalid or expired authentication token.',
    });
  }
}

module.exports = {
  getJwtSecret,
  getRefreshSecret,
  signAccessToken,
  signRefreshToken,
  requireFinanceAuth,
};
