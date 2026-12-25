const Category = require('../models/Category');
const { DEFAULT_CATEGORIES } = require('../constants/finance');

async function seedDefaultCategoriesForUser(userId) {
  const ops = DEFAULT_CATEGORIES.map((cat) => ({
    updateOne: {
      filter: { userId, name: cat.name },
      update: {
        $setOnInsert: {
          userId,
          name: cat.name,
          icon: cat.icon,
          color: cat.color,
          isDefault: true,
        },
      },
      upsert: true,
    },
  }));

  if (ops.length > 0) {
    await Category.bulkWrite(ops, { ordered: false });
  }
}

async function ensureUserCategories(userId) {
  const count = await Category.countDocuments({ userId });
  if (count === 0) {
    await seedDefaultCategoriesForUser(userId);
  }
  return Category.find({ userId }).sort({ isDefault: -1, name: 1 });
}

module.exports = {
  seedDefaultCategoriesForUser,
  ensureUserCategories,
};
