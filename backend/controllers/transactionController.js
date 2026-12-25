const crypto = require('crypto');
const Transaction = require('../models/Transaction');
const { PAYMENT_METHODS, TRANSACTION_TYPES } = require('../constants/finance');
const {
  isValidObjectId,
  parseValidDate,
  parsePositiveNumber,
} = require('../middleware/validate');

function buildSortOption(sort) {
  switch (sort) {
    case 'oldest':
    case 'date_asc':
      return { date: 1, createdAt: 1 };
    case 'highest':
    case 'amount_desc':
      return { amount: -1, date: -1 };
    case 'lowest':
    case 'amount_asc':
      return { amount: 1, date: -1 };
    case 'newest':
    case 'date_desc':
    default:
      return { date: -1, createdAt: -1 };
  }
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function listTransactions(req, res, next) {
  try {
    const {
      search,
      type,
      category,
      paymentMethod,
      startDate,
      endDate,
      sort = 'newest',
      page = 1,
      limit = 20,
    } = req.query;

    const filter = { userId: req.user._id };

    if (type && TRANSACTION_TYPES.includes(type)) {
      filter.type = type;
    }
    if (category && category !== 'all') {
      filter.category = String(category).trim();
    }
    if (paymentMethod && PAYMENT_METHODS.includes(paymentMethod)) {
      filter.paymentMethod = paymentMethod;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        const sd = parseValidDate(startDate);
        if (!sd) return res.status(400).json({ success: false, message: 'Invalid startDate.' });
        filter.date.$gte = sd;
      }
      if (endDate) {
        const ed = parseValidDate(endDate);
        if (!ed) return res.status(400).json({ success: false, message: 'Invalid endDate.' });
        ed.setUTCHours(23, 59, 59, 999);
        filter.date.$lte = ed;
      }
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [{ description: regex }, { notes: regex }, { category: regex }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Transaction.find(filter).sort(buildSortOption(sort)).skip(skip).limit(limitNum).lean(),
      Transaction.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      transactions: items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createTransaction(req, res, next) {
  try {
    const { type, amount, category, description, paymentMethod, date, notes } = req.body || {};

    if (!TRANSACTION_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Transaction type must be income or expense.' });
    }
    const parsedAmount = parsePositiveNumber(amount);
    if (parsedAmount === null) {
      return res.status(400).json({ success: false, message: 'Amount must be a positive number greater than 0.' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, message: 'Category is required.' });
    }
    if (!description || typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Description is required.' });
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Please select a valid payment method.' });
    }
    const parsedDate = parseValidDate(date);
    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'Please provide a valid transaction date.' });
    }

    const tx = await Transaction.create({
      userId: req.user._id,
      type,
      amount: parsedAmount,
      category: category.trim(),
      description: description.trim(),
      paymentMethod,
      date: parsedDate,
      notes: typeof notes === 'string' ? notes.trim() : '',
    });

    return res.status(201).json({
      success: true,
      message: 'Transaction added successfully.',
      transaction: tx,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const existing = await Transaction.findOne({ _id: id, userId: req.user._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    const { type, amount, category, description, paymentMethod, date, notes } = req.body || {};

    if (type !== undefined) {
      if (!TRANSACTION_TYPES.includes(type)) {
        return res.status(400).json({ success: false, message: 'Invalid transaction type.' });
      }
      existing.type = type;
    }
    if (amount !== undefined) {
      const parsedAmount = parsePositiveNumber(amount);
      if (parsedAmount === null) {
        return res.status(400).json({ success: false, message: 'Amount must be greater than 0.' });
      }
      existing.amount = parsedAmount;
    }
    if (category !== undefined) {
      if (!category || !String(category).trim()) {
        return res.status(400).json({ success: false, message: 'Category cannot be empty.' });
      }
      existing.category = String(category).trim();
    }
    if (description !== undefined) {
      if (!description || !String(description).trim()) {
        return res.status(400).json({ success: false, message: 'Description cannot be empty.' });
      }
      existing.description = String(description).trim();
    }
    if (paymentMethod !== undefined) {
      if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return res.status(400).json({ success: false, message: 'Invalid payment method.' });
      }
      existing.paymentMethod = paymentMethod;
    }
    if (date !== undefined) {
      const parsedDate = parseValidDate(date);
      if (!parsedDate) {
        return res.status(400).json({ success: false, message: 'Invalid date.' });
      }
      existing.date = parsedDate;
    }
    if (notes !== undefined) {
      existing.notes = String(notes || '').trim();
    }

    await existing.save();

    return res.json({
      success: true,
      message: 'Transaction updated.',
      transaction: existing,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const deleted = await Transaction.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    return res.json({
      success: true,
      message: 'Transaction deleted.',
      deletedId: id,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Idempotent migration endpoint for importing legacy LIFEOS localStorage records safely.
 * Never overwrites existing MongoDB transactions; duplicates are skipped using unique migrationId.
 */
async function migrateLegacyTransactions(req, res, next) {
  try {
    const { records } = req.body || {};
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No legacy finance records provided for migration.',
      });
    }

    if (records.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Please migrate up to 2,000 records per batch.',
      });
    }

    let imported = 0;
    let skippedDuplicates = 0;
    const errors = [];

    for (let i = 0; i < records.length; i += 1) {
      const raw = records[i] || {};
      const type = String(raw.type || 'expense').toLowerCase() === 'income' ? 'income' : 'expense';
      const amount = parsePositiveNumber(raw.amount);
      const parsedDate = parseValidDate(raw.date || raw.createdAt || new Date().toISOString());
      const description = String(raw.description || raw.title || raw.name || 'Migrated Transaction').trim().slice(0, 200);
      const category = String(raw.category || 'Other').trim().slice(0, 60) || 'Other';
      const paymentMethod = PAYMENT_METHODS.includes(raw.paymentMethod) ? raw.paymentMethod : 'UPI';
      const notes = String(raw.notes || 'Migrated from LIFEOS localStorage').trim().slice(0, 500);

      if (amount === null || !parsedDate) {
        errors.push({ index: i, reason: 'Invalid amount or date' });
        continue;
      }

      const deterministicKey = raw.migrationId
        ? String(raw.migrationId)
        : crypto
            .createHash('sha256')
            .update(
              JSON.stringify({
                legacyId: raw.id || raw._id || i,
                type,
                amount,
                date: parsedDate.toISOString().slice(0, 10),
                description,
                category,
              })
            )
            .digest('hex');

      try {
        await Transaction.create({
          userId: req.user._id,
          type,
          amount,
          category,
          description,
          paymentMethod,
          date: parsedDate,
          notes,
          migrationId: `legacy:${deterministicKey}`,
        });
        imported += 1;
      } catch (err) {
        if (err && err.code === 11000) {
          skippedDuplicates += 1;
        } else {
          errors.push({ index: i, reason: err.message || 'Insert error' });
        }
      }
    }

    return res.json({
      success: true,
      message: `Migration complete: ${imported} imported, ${skippedDuplicates} already migrated.`,
      summary: {
        totalReceived: records.length,
        imported,
        skippedDuplicates,
        failed: errors.length,
        errors: errors.slice(0, 20),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  migrateLegacyTransactions,
};
