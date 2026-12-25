const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { mongoSanitizeMiddleware } = require('./middleware/validate');
const { apiRateLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const goalRoutes = require('./routes/goalRoutes');
const recurringRoutes = require('./routes/recurringRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const exportRoutes = require('./routes/exportRoutes');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  // Helmet security headers (allow Chart.js CDN for integrated frontend)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()) : [])],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  // Strict CORS configuration with credentials support for HTTP-only cookies
  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / server-to-server / supertest requests with no Origin header
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use(mongoSanitizeMiddleware);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ success: true, service: 'FinVault Personal Finance API', status: 'ok' });
  });

  // Finance REST API
  app.use('/api/finance', apiRateLimiter);
  app.use('/api/finance/auth', authRoutes);
  app.use('/api/finance/transactions', transactionRoutes);
  app.use('/api/finance/categories', categoryRoutes);
  app.use('/api/finance/budgets', budgetRoutes);
  app.use('/api/finance/goals', goalRoutes);
  app.use('/api/finance/recurring', recurringRoutes);
  app.use('/api/finance/analytics', analyticsRoutes);
  app.use('/api/finance/export', exportRoutes);

  // Serve integrated LIFEOS frontend static assets
  const frontendDir = path.resolve(__dirname, '../frontend');
  app.use(express.static(frontendDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.join(frontendDir, 'index.html'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
