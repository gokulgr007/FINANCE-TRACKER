const RecurringTransaction = require('../models/RecurringTransaction');
const {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  RECURRING_FREQUENCIES,
} = require('../constants/finance');
const {
  isValidObjectId,
  parsePositiveNumber,
  parseValidDate,
} = require('../middleware/validate');
const {
  toUTCDateOnly,
  processRecurringTransactions,
} = require('../services/recurringService');

async function listRecurring(req, res, next) {
  try {
    const items = await RecurringTransaction.find({ userId: req.user._id }).sort({
      enabled: -1,
      nextExecutionDate: 1,
    });
    return res.json({ success: true, recurring: items });
  } catch (err) {
    return next(err);
  }
}

async function createRecurring(req, res, next) {
  try {
    const {
      type,
      amount,
      category,
      description,
      paymentMethod,
      frequency,
      startDate,
      endDate,
      enabled = true,
    } = req.body || {};

    if (!TRANSACTION_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Type must be income or expense.' });
    }
    const parsedAmount = parsePositiveNumber(amount);
    if (parsedAmount === null) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than 0.' });
    }
    if (!category || !String(category).trim()) {
      return res.status(400).json({ success: false, message: 'Category is required.' });
    }
    if (!description || !String(description).trim()) {
      return res.status(400).json({ success: false, message: 'Description is required.' });
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Invalid payment method.' });
    }
    if (!RECURRING_FREQUENCIES.includes(frequency)) {
      return res.status(400).json({ success: false, message: 'Frequency must be weekly, monthly, or yearly.' });
    }
    const parsedStart = parseValidDate(startDate);
    if (!parsedStart) {
      return res.status(400).json({ success: false, message: 'Valid start date is required.' });
    }

    let parsedEnd = null;
    if (endDate) {
      parsedEnd = parseValidDate(endDate);
      if (!parsedEnd) {
        return res.status(400).json({ success: false, message: 'Invalid end date.' });
      }
      if (toUTCDateOnly(parsedEnd) < toUTCDateOnly(parsedStart)) {
        return res.status(400).json({ success: false, message: 'End date cannot be earlier than start date.' });
      }
    }

    const startUTC = toUTCDateOnly(parsedStart);

    const schedule = await RecurringTransaction.create({
      userId: req.user._id,
      type,
      amount: parsedAmount,
      category: String(category).trim(),
      description: String(description).trim(),
      paymentMethod,
      frequency,
      startDate: startUTC,
      endDate: parsedEnd ? toUTCDateOnly(parsedEnd) : null,
      nextExecutionDate: startUTC,
      enabled: Boolean(enabled),
    });

    // Process immediately on the backend if startDate <= today (idempotent via unique occurrenceKey)
    const runResult = await processRecurringTransactions({ userId: req.user._id });
    const refreshed = await RecurringTransaction.findById(schedule._id);

    return res.status(201).json({
      success: true,
      message: 'Recurring schedule created.',
      recurring: refreshed,
      processed: runResult,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateRecurring(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID.' });
    }

    const schedule = await RecurringTransaction.findOne({ _id: id, userId: req.user._id });
    if (!schedule) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found.' });
    }

    const {
      type,
      amount,
      category,
      description,
      paymentMethod,
      frequency,
      startDate,
      endDate,
      nextExecutionDate,
      enabled,
    } = req.body || {};

    if (type !== undefined) {
      if (!TRANSACTION_TYPES.includes(type)) return res.status(400).json({ success: false, message: 'Invalid type.' });
      schedule.type = type;
    }
    if (amount !== undefined) {
      const parsedAmount = parsePositiveNumber(amount);
      if (parsedAmount === null) return res.status(400).json({ success: false, message: 'Invalid amount.' });
      schedule.amount = parsedAmount;
    }
    if (category !== undefined && String(category).trim()) {
      schedule.category = String(category).trim();
    }
    if (description !== undefined && String(description).trim()) {
      schedule.description = String(description).trim();
    }
    if (paymentMethod !== undefined) {
      if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return res.status(400).json({ success: false, message: 'Invalid payment method.' });
      }
      schedule.paymentMethod = paymentMethod;
    }
    if (frequency !== undefined) {
      if (!RECURRING_FREQUENCIES.includes(frequency)) {
        return res.status(400).json({ success: false, message: 'Invalid frequency.' });
      }
      schedule.frequency = frequency;
    }
    if (startDate !== undefined) {
      const parsedStart = parseValidDate(startDate);
      if (!parsedStart) return res.status(400).json({ success: false, message: 'Invalid start date.' });
      schedule.startDate = toUTCDateOnly(parsedStart);
    }
    if (endDate !== undefined) {
      if (!endDate) {
        schedule.endDate = null;
      } else {
        const parsedEnd = parseValidDate(endDate);
        if (!parsedEnd) return res.status(400).json({ success: false, message: 'Invalid end date.' });
        if (toUTCDateOnly(parsedEnd) < toUTCDateOnly(schedule.startDate)) {
          return res.status(400).json({ success: false, message: 'End date cannot precede start date.' });
        }
        schedule.endDate = toUTCDateOnly(parsedEnd);
      }
    }
    if (nextExecutionDate !== undefined) {
      const parsedNext = parseValidDate(nextExecutionDate);
      if (!parsedNext) return res.status(400).json({ success: false, message: 'Invalid next execution date.' });
      schedule.nextExecutionDate = toUTCDateOnly(parsedNext);
    }
    if (enabled !== undefined) {
      schedule.enabled = Boolean(enabled);
    }

    await schedule.save();
    return res.json({ success: true, message: 'Recurring schedule updated.', recurring: schedule });
  } catch (err) {
    return next(err);
  }
}

async function deleteRecurring(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID.' });
    }

    const deleted = await RecurringTransaction.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found.' });
    }

    return res.json({ success: true, message: 'Recurring schedule deleted.', deletedId: id });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
};
