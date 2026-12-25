const mongoose = require('mongoose');
const { PAYMENT_METHODS, TRANSACTION_TYPES } = require('../constants/finance');

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: [true, 'Transaction type is required'],
      enum: {
        values: TRANSACTION_TYPES,
        message: 'Type must be either income or expense',
      },
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      validate: {
        validator: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        message: 'Amount must be a positive number greater than 0',
      },
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [60, 'Category name is too long'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [1, 'Description cannot be empty'],
      maxlength: [200, 'Description cannot exceed 200 characters'],
    },
    paymentMethod: {
      type: String,
      required: [true, 'Payment method is required'],
      enum: {
        values: PAYMENT_METHODS,
        message: 'Invalid payment method',
      },
      default: 'UPI',
    },
    date: {
      type: Date,
      required: [true, 'Transaction date is required'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    recurringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecurringTransaction',
      default: null,
    },
    occurrenceKey: {
      type: String,
      default: undefined,
    },
    migrationId: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1 });
transactionSchema.index({ userId: 1, category: 1, date: -1 });

// Idempotent recurring transaction guard: prevents duplicate occurrences per user
transactionSchema.index(
  { userId: 1, occurrenceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { occurrenceKey: { $type: 'string' } },
  }
);

// Idempotent localStorage migration guard: prevents duplicate legacy imports per user
transactionSchema.index(
  { userId: 1, migrationId: 1 },
  {
    unique: true,
    partialFilterExpression: { migrationId: { $type: 'string' } },
  }
);

module.exports = mongoose.model('Transaction', transactionSchema);
