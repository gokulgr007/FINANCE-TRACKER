const mongoose = require('mongoose');
const {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  RECURRING_FREQUENCIES,
} = require('../constants/finance');

const recurringTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: TRANSACTION_TYPES,
    },
    amount: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        message: 'Amount must be greater than 0',
      },
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: PAYMENT_METHODS,
      default: 'Bank Transfer',
    },
    frequency: {
      type: String,
      required: true,
      enum: RECURRING_FREQUENCIES,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      default: null,
    },
    nextExecutionDate: {
      type: Date,
      required: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

recurringTransactionSchema.index({ enabled: 1, nextExecutionDate: 1 });
recurringTransactionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('RecurringTransaction', recurringTransactionSchema);
