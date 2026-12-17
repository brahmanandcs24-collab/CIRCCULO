const { z } = require('zod');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { ApiError, asyncHandler } = require('../utils/helpers');

const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const schemas = {
  create: z.object({ name: z.string().trim().min(2).max(60), icon: z.string().trim().max(40).optional() }),
  update: z.object({
    name: z.string().trim().min(2).max(60).optional(),
    icon: z.string().trim().max(40).optional(),
    isActive: z.boolean().optional(),
  }),
};

const list = asyncHandler(async (req, res) => {
  const filter = req.query.all === 'true' && req.user?.role === 'admin' ? {} : { isActive: true };
  const categories = await Category.find(filter).sort('name');
  res.json({ success: true, categories });
});

const create = asyncHandler(async (req, res) => {
  const category = await Category.create({ ...req.body, slug: slugify(req.body.name) });
  res.status(201).json({ success: true, category });
});

const update = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  if (req.body.name) { category.name = req.body.name; category.slug = slugify(req.body.name); }
  if (req.body.icon) category.icon = req.body.icon;
  if (typeof req.body.isActive === 'boolean') category.isActive = req.body.isActive;
  await category.save();
  res.json({ success: true, category });
});

const remove = asyncHandler(async (req, res) => {
  if (await Product.exists({ category: req.params.id, status: { $ne: 'removed' } })) {
    throw ApiError.conflict('Category has listings. Deactivate it instead of deleting.');
  }
  await Category.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

module.exports = { schemas, slugify, list, create, update, remove };
