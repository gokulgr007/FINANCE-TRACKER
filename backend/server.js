const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { startRecurringScheduler, stopRecurringScheduler } = require('./services/recurringService');

const PORT = parseInt(process.env.PORT, 10) || 5000;

async function start() {
  try {
    await connectDB();
    console.log('[LIFEOS] Connected to MongoDB Atlas.');

    const app = createApp();
    startRecurringScheduler(15 * 60 * 1000);

    const server = app.listen(PORT, () => {
      console.log(`[LIFEOS] Server running at http://localhost:${PORT}`);
    });

    const shutdown = () => {
      console.log('[LIFEOS] Shutting down gracefully...');
      stopRecurringScheduler();
      server.close(() => process.exit(0));
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[LIFEOS] Fatal startup error:', err.message);
    process.exit(1);
  }
}

start();
