const { z } = require('zod');
const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const User = require('../models/User');
const { uploadBuffer } = require('../services/cloudinary');
const { ApiError, asyncHandler, paginate } = require('../utils/helpers');

const schemas = {
  report: z.object({
    targetType: z.enum(['product', 'user']),
    targetId: z.string().regex(/^[a-f\d]{24}$/i),
    reason: z.enum(['fake_listing', 'misleading', 'prohibited_item', 'harassment', 'fraud', 'damaged_item', 'other']),
    details: z.string().trim().max(800).optional(),
  }),
  pushToken: z.object({ token: z.string().min(5).max(200) }),
};

/* ---------------- Wishlist ---------------- */
const wishlistList = asyncHandler(async (req, res) => {
  const rows = await Wishlist.find({ user: req.user._id }).sort('-createdAt').populate({
    path: 'product',
    select: 'title images condition location listingType rentPricePerDay salePrice status isAvailable ratingAvg ratingCount',
  });
  res.json({ success: true, items: rows.filter((r) => r.product && r.product.status !== 'removed').map((r) => r.product) });
});

const wishlistAdd = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);
  if (!product || product.status === 'removed') throw ApiError.notFound('Product not found');
  try {
    await Wishlist.create({ user: req.user._id, product: product._id });
  } catch (e) {
    if (e.code !== 11000) throw e; // already wishlisted: idempotent
  }
  res.status(201).json({ success: true });
});

const wishlistRemove = asyncHandler(async (req, res) => {
  await Wishlist.deleteOne({ user: req.user._id, product: req.params.productId });
  res.json({ success: true });
});

/* -------------- Notifications -------------- */
const notificationsList = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 30, 100);
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort('-createdAt').skip(skip).limit(limit),
    Notification.countDocuments({ user: req.user._id, isRead: false }),
  ]);
  res.json({ success: true, items, unread, page });
});

const notificationRead = asyncHandler(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { isRead: true });
  res.json({ success: true });
});

const notificationReadAll = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true });
});

const savePushToken = asyncHandler(async (req, res) => {
  req.user.pushToken = req.body.token;
  await req.user.save();
  res.json({ success: true });
});

/* ---------------- Reports ---------------- */
const createReport = asyncHandler(async (req, res) => {
  const { targetType, targetId, reason, details } = req.body;
  const doc = { reporter: req.user._id, targetType, reason, details };
  if (targetType === 'product') {
    const p = await Product.findById(targetId);
    if (!p || p.status === 'removed') throw ApiError.notFound('Product not found');
    if (p.owner.equals(req.user._id)) throw ApiError.badRequest('You cannot report your own listing');
    doc.targetProduct = p._id;
  } else {
    const u = await User.findById(targetId);
    if (!u) throw ApiError.notFound('User not found');
    if (u._id.equals(req.user._id)) throw ApiError.badRequest('You cannot report yourself');
    doc.targetUser = u._id;
  }
  try {
    const report = await Report.create(doc);
    res.status(201).json({ success: true, report: { _id: report._id, status: report.status } });
  } catch (e) {
    if (e.code === 11000) throw ApiError.conflict('You have already reported this');
    throw e;
  }
});

const myReports = asyncHandler(async (req, res) => {
  const items = await Report.find({ reporter: req.user._id }).sort('-createdAt').populate('targetProduct', 'title').populate('targetUser', 'name');
  res.json({ success: true, items });
});

/* ---------------- Uploads ---------------- */
/** POST /api/uploads (multipart, field "images") -> array of Cloudinary URLs. */
const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw ApiError.badRequest('Attach at least one image (field name: images)');
  const folder = `circulo/${req.query.kind === 'avatar' ? 'avatars' : 'products'}`;
  const results = await Promise.all(req.files.map((f) => uploadBuffer(f.buffer, folder)));
  res.status(201).json({ success: true, urls: results.map((r) => r.url) });
});

module.exports = {
  schemas,
  wishlistList, wishlistAdd, wishlistRemove,
  notificationsList, notificationRead, notificationReadAll, savePushToken,
  createReport, myReports, uploadImages,
};
