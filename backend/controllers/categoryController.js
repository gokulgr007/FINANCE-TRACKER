const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');
const { ensureUserCategories } = require('../services/categoryService');
const { isValidObjectId } = require('../middleware/validate');

async function listCategories(req, res, next) {
  try {
    const categories = await ensureUserCategories(req.user._id);
    return res.json({ success: true, categories });
  } catch (err) {
    return next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    const { name, icon = '🏷️', color = '#6366f1' } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required.' });
    }
    const cleanName = name.trim();
    const existing = await Category.findOne({
      userId: req.user._id,
      name: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A category with that name already exists.' });
    }

    const category = await Category.create({
      userId: req.user._id,
      name: cleanName,
      icon: String(icon || '🏷️').trim().slice(0, 16),
      color: /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(color) ? color : '#6366f1',
      isDefault: false,
    });

    return res.status(201).json({ success: true, category });
  } catch (err) {
    return next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID.' });
    }

    const category = await Category.findOne({ _id: id, userId: req.user._id });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found.' });
    }

    const oldName = category.name;
    const { name, icon, color } = req.body || {};

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Category name cannot be empty.' });
      }
      if (cleanName !== oldName) {
        const dup = await Category.findOne({
          userId: req.user._id,
          _id: { $ne: category._id },
          name: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        });
        if (dup) {
          return res.status(409).json({ success: false, message: 'Another category already uses this name.' });
        }
        category.name = cleanName;
      }
    }

    if (icon !== undefined && String(icon).trim()) {
      category.icon = String(icon).trim().slice(0, 16);
    }
    if (color !== undefined && /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(color)) {
      category.color = color;
    }

    await category.save();

    // Cascade rename across historical transactions, recurring schedules, and budgets so no links break
    if (category.name !== oldName) {
      await Promise.all([
        Transaction.updateMany(
          { userId: req.user._id, category: oldName },
          { $set: { category: category.name } }
        ),
        RecurringTransaction.updateMany(
          { userId: req.user._id, category: oldName },
          { $set: { category: category.name } }
        ),
        Budget.updateMany(
          { userId: req.user._id, 'categoryBudgets.category': oldName },
          { $set: { 'categoryBudgets.$[elem].category': category.name } },
          { arrayFilters: [{ 'elem.category': oldName }] }
        ),
      ]);
    }

    return res.json({ success: true, category });
  } catch (err) {
    return next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID.' });
    }

    const category = await Category.findOne({ _id: id, userId: req.user._id });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found.' });
    }

    if (category.isDefault) {
      return res.status(400).json({
        success: false,
        message: 'Predefined categories cannot be deleted to preserve historical transaction integrity.',
      });
    }

    // Reassign any historical transactions referencing the deleted custom category safely to "Other"
    await Transaction.updateMany(
      { userId: req.user._id, category: category.name },
      { $set: { category: 'Other' } }
    );
    await RecurringTransaction.updateMany(
      { userId: req.user._id, category: category.name },
      { $set: { category: 'Other' } }
    );

    await Category.deleteOne({ _id: category._id, userId: req.user._id });

    return res.json({
      success: true,
      message: 'Custom category deleted. Existing transactions were safely moved to Other.',
      deletedId: id,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
