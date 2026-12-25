# FinVault — Standalone Personal Finance Website

FinVault is a standalone, dark-themed personal finance management web application powered by **Node.js**, **Express**, and **MongoDB Atlas**.

---

## Features

- **Secure Authentication**: Email/password registration with strong password validation, login with Remember Me, Forgot/Reset password flow, `bcryptjs` hashing, short-lived JWT access tokens, and HTTP-only refresh cookies.
- **Overview Dashboard**: 8 real-time KPI cards (Total Balance, Total Income, Total Expenses, Total Savings, Monthly Income, Monthly Expenses, Monthly Savings Rate, Average Daily Spending), month switcher, Weekly/Monthly/Yearly selector, recent transactions, budget progress, savings goals, and top insights.
- **Transaction Management**: Full CRUD modal, 5 payment methods (`Cash`, `UPI`, `Credit Card`, `Debit Card`, `Bank Transfer`), search, multi-facet filters, sorting, pagination, and delete confirmations.
- **Categories**: 14 predefined categories auto-seeded per user and protected from breaking deletion, plus custom categories with icons, colors, and cascading renames.
- **Budgets**: Monthly overall and per-category budgets with `<80%` Normal, `80–99%` Warning, and `>=100%` Exceeded alerts.
- **Interactive Analytics**: 6 Chart.js visualizations backed by MongoDB aggregations (Income vs Expenses, Expense Breakdown Donut, Daily Spending Trend, Monthly Savings Trend, Budget vs Actual, Top 5 Expense Categories).
- **Savings Goals**: Active and Completed sections with deposits, edits, deletions, and atomic overdraft protection on withdrawals.
- **Recurring Transactions**: Weekly, monthly, and yearly schedules processed idempotently on the backend with unique `(userId, occurrenceKey)` indexing to prevent duplicates.
- **Financial Insights**: Rule-based analytics computed strictly from real data with insufficient-data protection.
- **Export & Import**: Date-range CSV and JSON exports, plus idempotent JSON backup import.

---

## 1. Prerequisites

- **Node.js** v18+ (`node -v`)
- **npm** v9+ (`npm -v`)
- A **MongoDB Atlas** cluster (free M0 tier supported)

---

## 2. MongoDB Atlas Setup

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, add a database user with **Read and write to any database** permissions.
3. Under **Network Access**, whitelist your IP address (or `0.0.0.0/0` for dynamic cloud deployments).
4. Under **Database → Connect → Drivers (Node.js)**, copy your URI and set the database name (e.g., `finvault`):
   ```text
   mongodb+srv://<username>:<password>@<cluster-url>/finvault?retryWrites=true&w=majority
   ```

---

## 3. Installation & Configuration

```bash
cd finance-website
npm run install:backend
cp .env.example .env
```

Generate strong secrets for `.env`:
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

Update `.env` with your `MONGODB_URI`, `JWT_SECRET`, and `JWT_REFRESH_SECRET`.

---

## 4. Running Locally

```bash
# Production / standard run
npm start

# Development auto-reload
npm run dev
```

Open **http://localhost:5000** and click **Create account** to set up your finance account.

---

## 5. Running Automated Tests

```bash
npm test
```

*(Uses `mongodb-memory-server`, so tests run without connecting to your Atlas cluster.)*

---

## 6. Deployment (Render / Railway / VPS)

1. Push `finance-website/` to GitHub.
2. Create a Web Service with:
   - **Build Command:** `npm run install:backend`
   - **Start Command:** `npm start`
3. Set environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGINS=https://your-domain.com`.
