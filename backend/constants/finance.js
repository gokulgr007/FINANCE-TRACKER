const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Bank Transfer',
];

const TRANSACTION_TYPES = ['income', 'expense'];

const RECURRING_FREQUENCIES = ['weekly', 'monthly', 'yearly'];

const DEFAULT_CATEGORIES = [
  { name: 'Food & Dining', icon: '🍽️', color: '#f97316' },
  { name: 'Groceries', icon: '🛒', color: '#22c55e' },
  { name: 'Transportation', icon: '🚗', color: '#3b82f6' },
  { name: 'Shopping', icon: '🛍️', color: '#ec4899' },
  { name: 'Entertainment', icon: '🎬', color: '#a855f7' },
  { name: 'Education', icon: '📚', color: '#06b6d4' },
  { name: 'Health', icon: '🏥', color: '#ef4444' },
  { name: 'Rent & Housing', icon: '🏠', color: '#6366f1' },
  { name: 'Bills & Utilities', icon: '⚡', color: '#eab308' },
  { name: 'Subscriptions', icon: '🔄', color: '#8b5cf6' },
  { name: 'Travel', icon: '✈️', color: '#0ea5e9' },
  { name: 'Personal Care', icon: '🧴', color: '#f43f5e' },
  { name: 'Investments', icon: '📈', color: '#10b981' },
  { name: 'Other', icon: '📦', color: '#64748b' },
];

const INCOME_SUGGESTED_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Dividends',
  'Bonus',
  'Gift',
  'Other',
];

module.exports = {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  RECURRING_FREQUENCIES,
  DEFAULT_CATEGORIES,
  INCOME_SUGGESTED_CATEGORIES,
};
