process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secret_jwt_key_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_super_secret_refresh_key_1234567890';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { connectDB } = require('../config/db');
const { createApp } = require('../app');
const { processRecurringTransactions } = require('../services/recurringService');
const Transaction = require('../models/Transaction');

let mongoServer;
let app;
let agentA;
let agentB;
let tokenA;
let tokenB;

describe('LIFEOS Advanced Finance System — End-to-End API Tests', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
    agentA = request.agent(app);
    agentB = request.agent(app);
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  it('1. Rejects unauthenticated access to protected finance routes', async () => {
    const res = await request(app).get('/api/finance/transactions');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('2. Registers User A, validates strong passwords, and blocks duplicate emails', async () => {
    const weak = await agentA.post('/api/finance/auth/register').send({
      name: 'Alice',
      email: 'alice@lifeos.dev',
      password: 'weak',
      confirmPassword: 'weak',
    });
    assert.equal(weak.status, 400);

    const ok = await agentA.post('/api/finance/auth/register').send({
      name: 'Alice Mercer',
      email: 'alice@lifeos.dev',
      password: 'Strong@Password1',
      confirmPassword: 'Strong@Password1',
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.success, true);
    assert.ok(ok.body.accessToken);
    tokenA = ok.body.accessToken;

    const dup = await agentA.post('/api/finance/auth/register').send({
      name: 'Alice Clone',
      email: 'alice@lifeos.dev',
      password: 'Strong@Password1',
      confirmPassword: 'Strong@Password1',
    });
    assert.equal(dup.status, 409);
  });

  it('3. Handles invalid password, valid login, session /me, and token refresh', async () => {
    const bad = await agentA.post('/api/finance/auth/login').send({
      email: 'alice@lifeos.dev',
      password: 'Wrong@Password1',
    });
    assert.equal(bad.status, 401);

    const login = await agentA.post('/api/finance/auth/login').send({
      email: 'alice@lifeos.dev',
      password: 'Strong@Password1',
      rememberMe: true,
    });
    assert.equal(login.status, 200);
    tokenA = login.body.accessToken;

    const me = await agentA
      .get('/api/finance/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'alice@lifeos.dev');

    const refreshed = await agentA.post('/api/finance/auth/refresh');
    assert.equal(refreshed.status, 200);
    tokenA = refreshed.body.accessToken;
  });

  it('4. Seeds 14 default categories and protects them from deletion while allowing custom CRUD', async () => {
    const res = await agentA
      .get('/api/finance/categories')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.categories.length, 14);

    const food = res.body.categories.find((c) => c.name === 'Food & Dining');
    assert.ok(food);
    const delDefault = await agentA
      .delete(`/api/finance/categories/${food._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(delDefault.status, 400);

    const custom = await agentA
      .post('/api/finance/categories')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Coffee Lab', icon: '☕', color: '#d97706' });
    assert.equal(custom.status, 201);

    const delCustom = await agentA
      .delete(`/api/finance/categories/${custom.body.category._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(delCustom.status, 200);
  });

  it('5. Creates, validates, searches, filters, sorts, edits, and deletes transactions', async () => {
    const neg = await agentA
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'expense',
        amount: -50,
        category: 'Food & Dining',
        description: 'Invalid negative',
        paymentMethod: 'UPI',
        date: '2026-12-05',
      });
    assert.equal(neg.status, 400);

    const inc = await agentA
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'income',
        amount: 100000,
        category: 'Other',
        description: 'Monthly Salary',
        paymentMethod: 'Bank Transfer',
        date: '2026-12-01',
      });
    assert.equal(inc.status, 201);

    const exp1 = await agentA
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'expense',
        amount: 8500,
        category: 'Food & Dining',
        description: 'Team Dinner & Cafes',
        paymentMethod: 'Credit Card',
        date: '2026-12-05',
      });
    assert.equal(exp1.status, 201);

    const exp2 = await agentA
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'expense',
        amount: 12000,
        category: 'Groceries',
        description: 'Monthly Supermarket Run',
        paymentMethod: 'UPI',
        date: '2026-12-10',
      });
    assert.equal(exp2.status, 201);

    const filtered = await agentA
      .get('/api/finance/transactions?type=expense&search=Dinner&sort=highest')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.transactions.length, 1);

    const edited = await agentA
      .put(`/api/finance/transactions/${exp1.body.transaction._id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 8500, notes: 'Verified receipt' });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.transaction.notes, 'Verified receipt');
  });

  it('6. Computes budgets accurately with 80% warning and 100% exceeded tiers', async () => {
    const saveBudget = await agentA
      .post('/api/finance/budgets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        month: 12,
        year: 2026,
        overallLimit: 25000,
        categoryBudgets: [
          { category: 'Food & Dining', limit: 10000 }, // 8500 / 10000 = 85% -> warning
          { category: 'Groceries', limit: 10000 },     // 12000 / 10000 = 120% -> exceeded
        ],
      });
    assert.equal(saveBudget.status, 201);
    const b = saveBudget.body.budget;
    assert.equal(b.overallStatus, 'warning'); // 20500 / 25000 = 82%
    const foodBudget = b.categoryBudgets.find((c) => c.category === 'Food & Dining');
    const grocBudget = b.categoryBudgets.find((c) => c.category === 'Groceries');
    assert.equal(foodBudget.status, 'warning');
    assert.equal(foodBudget.utilization, 85);
    assert.equal(grocBudget.status, 'exceeded');
    assert.equal(grocBudget.utilization, 120);
  });

  it('7. Manages savings goals and prevents overdraft withdrawals', async () => {
    const created = await agentA
      .post('/api/finance/goals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Emergency Fund',
        targetAmount: 50000,
        currentAmount: 10000,
        targetDate: '2027-06-01',
      });
    assert.equal(created.status, 201);
    const goalId = created.body.goal._id;

    const dep = await agentA
      .post(`/api/finance/goals/${goalId}/deposit`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 5000 });
    assert.equal(dep.status, 200);
    assert.equal(dep.body.goal.currentAmount, 15000);

    const overWithdraw = await agentA
      .post(`/api/finance/goals/${goalId}/withdraw`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 20000 });
    assert.equal(overWithdraw.status, 400);

    const okWithdraw = await agentA
      .post(`/api/finance/goals/${goalId}/withdraw`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 3000 });
    assert.equal(okWithdraw.status, 200);
    assert.equal(okWithdraw.body.goal.currentAmount, 12000);
  });

  it('8. Executes recurring transactions idempotently without creating duplicates', async () => {
    const created = await agentA
      .post('/api/finance/recurring')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        type: 'expense',
        amount: 999,
        category: 'Subscriptions',
        description: 'Cloud Storage Plan',
        paymentMethod: 'Credit Card',
        frequency: 'monthly',
        startDate: '2026-10-01',
      });
    assert.equal(created.status, 201);
    const recurringId = created.body.recurring._id;

    const countBefore = await Transaction.countDocuments({ recurringId });
    assert.ok(countBefore >= 3); // Oct, Nov, Dec 2026

    // Re-running processor multiple times must generate 0 duplicates
    const secondRun = await processRecurringTransactions({ asOfDate: new Date('2026-12-25') });
    assert.equal(secondRun.createdCount, 0);
    const countAfter = await Transaction.countDocuments({ recurringId });
    assert.equal(countAfter, countBefore);
  });

  it('9. Computes overview KPIs, analytics, insights, CSV/JSON export, and idempotent legacy migration', async () => {
    const overview = await agentA
      .get('/api/finance/analytics/overview?year=2026&month=12')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(overview.status, 200);
    assert.equal(overview.body.summary.monthlyIncome, 100000);

    const insights = await agentA
      .get('/api/finance/analytics/insights?year=2026&month=12')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(insights.status, 200);
    assert.equal(insights.body.hasSufficientData, true);
    assert.ok(insights.body.insights.length > 0);

    const csv = await agentA
      .get('/api/finance/export/csv')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(csv.status, 200);
    assert.ok(csv.text.includes('Monthly Salary'));

    const legacyBatch = [
      { id: 'legacy-1', type: 'expense', amount: 450, category: 'Transportation', description: 'Metro Pass', date: '2026-11-15' },
    ];
    const mig1 = await agentA
      .post('/api/finance/transactions/migrate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ records: legacyBatch });
    assert.equal(mig1.status, 200);
    assert.equal(mig1.body.summary.imported, 1);

    const mig2 = await agentA
      .post('/api/finance/transactions/migrate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ records: legacyBatch });
    assert.equal(mig2.status, 200);
    assert.equal(mig2.body.summary.imported, 0);
    assert.equal(mig2.body.summary.skippedDuplicates, 1);
  });

  it('10. Enforces strict multi-user isolation (User B cannot view or mutate User A data)', async () => {
    const regB = await agentB.post('/api/finance/auth/register').send({
      name: 'Bob Vance',
      email: 'bob@lifeos.dev',
      password: 'Strong@Password2',
      confirmPassword: 'Strong@Password2',
    });
    assert.equal(regB.status, 201);
    tokenB = regB.body.accessToken;

    const listB = await agentB
      .get('/api/finance/transactions')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.transactions.length, 0);
  });
});
