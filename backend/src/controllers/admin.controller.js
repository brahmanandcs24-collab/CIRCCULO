const { z } = require('zod');
const User = require('../models/User');
const Product = require('../models/Product');
const Report = require('../models/Report');
const RentalBooking = require('../models/RentalBooking');
const PurchaseRequest = require('../models/PurchaseRequest');
const { ApiError, asyncHandler, paginate, escapeRegex } = require('../utils/helpers');
const { transition } = require('../services/transitions');
const { notify } = require('../services/notify');

const schemas = {
  suspend: z.object({ reason: z.string().trim().min(3).max(300) }),
  resolveReport: z.object({
    action: z.enum(['dismiss', 'remove_listing', 'flag_listing', 'suspend_user', 'resolve']),
    note: z.string().trim().max(500).optional(),
  }),
  productStatus: z.object({ status: z.enum(['active', 'under_review', 'removed']), note: z.string().trim().max(300).optional() }),
  resolveDispute: z.object({ resolution: z.string().trim().min(3).max(500) }),
};

const stats = asyncHandler(async (_req, res) => {
  const [users, suspended, products, activeProducts, openReports, rentals, purchases, activeRentals, disputes, gmvR, gmvP] = await Promise.all([
    User.countDocuments({ role: { $ne: 'admin' } }),
    User.countDocuments({ status: 'suspended' }),
    Product.countDocuments({ status: { $ne: 'removed' } }),
    Product.countDocuments({ status: 'active' }),
    Report.countDocuments({ status: 'open' }),
    RentalBooking.countDocuments(),
    PurchaseRequest.countDocuments(),
    RentalBooking.countDocuments({ status: { $in: ['active', 'overdue'] } }),
    RentalBooking.countDocuments({ status: 'disputed' }),
    RentalBooking.aggregate([{ $match: { status: { $in: ['completed', 'resolved'] } } }, { $group: { _id: null, t: { $sum: '$rentTotal' } } }]),
    PurchaseRequest.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: null, t: { $sum: '$price' } } }]),
  ]);
  res.json({
    success: true,
    stats: {
      users, suspended, products, activeProducts, openReports, rentals, purchases, activeRentals, disputes,
      completedValue: (gmvR[0]?.t || 0) + (gmvP[0]?.t || 0),
    },
  });
});

/* ---- Users ---- */
const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const { page, limit, skip } = paginate(req.query, 25, 100);
  const [items, total] = await Promise.all([User.find(filter).sort('-createdAt').skip(skip).limit(limit), User.countDocuments(filter)]);
  res.json({ success: true, items: items.map((u) => ({ ...u.toPrivate(), createdAt: u.createdAt, suspensionReason: u.suspensionReason })), total, page });
});

const loadTargetUser = async (id) => {
  const u = await User.findById(id);
  if (!u) throw ApiError.notFound('User not found');
  if (u.role === 'admin') throw ApiError.forbidden('Admin accounts cannot be modified here');
  return u;
};

const suspendUser = asyncHandler(async (req, res) => {
  const u = await loadTargetUser(req.params.id);
  u.status = 'suspended';
  u.suspensionReason = req.body.reason;
  await u.save();
  // Take their listings off the marketplace while suspended.
  await Product.updateMany({ owner: u._id, status: 'active' }, { status: 'under_review' });
  res.json({ success: true, user: u.toPrivate() });
});

const reinstateUser = asyncHandler(async (req, res) => {
  const u = await loadTargetUser(req.params.id);
  u.status = 'active';
  u.suspensionReason = undefined;
  await u.save();
  res.json({ success: true, user: u.toPrivate() });
});

const verifyUser = asyncHandler(async (req, res) => {
  const u = await loadTargetUser(req.params.id);
  u.isVerified = req.body.isVerified !== false;
  await u.save();
  await notify(u._id, 'account', u.isVerified ? 'You are verified ✅' : 'Verification removed',
    u.isVerified ? 'Your profile now shows a verified badge.' : 'Your verified badge was removed.');
  res.json({ success: true, user: u.toPrivate() });
});

/* ---- Listings ---- */
const listProducts = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) filter.title = new RegExp(escapeRegex(req.query.q), 'i');
  const { page, limit, skip } = paginate(req.query, 25, 100);
  const [items, total] = await Promise.all([
    Product.find(filter).sort('-createdAt').skip(skip).limit(limit)
      .populate('owner', 'name email status').populate('category', 'name'),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, items, total, page });
});

const setProductStatus = asyncHandler(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) throw ApiError.notFound('Product not found');
  p.status = req.body.status;
  await p.save();
  await notify(p.owner, 'listing_update', 'Listing updated by moderators',
    `"${p.title}" is now ${req.body.status.replace('_', ' ')}.${req.body.note ? ` ${req.body.note}` : ''}`, { productId: p._id });
  res.json({ success: true, product: p });
});

const toggleFeatured = asyncHandler(async (req, res) => {
  const p = await Product.findByIdAndUpdate(req.params.id, { isFeatured: Boolean(req.body.isFeatured) }, { new: true });
  if (!p) throw ApiError.notFound('Product not found');
  res.json({ success: true, product: p });
});

/* ---- Reports ---- */
const listReports = asyncHandler(async (req, res) => {
  const filter = { status: req.query.status || 'open' };
  if (req.query.status === 'all') delete filter.status;
  const { page, limit, skip } = paginate(req.query, 25, 100);
  const [items, total] = await Promise.all([
    Report.find(filter).sort('-createdAt').skip(skip).limit(limit)
      .populate('reporter', 'name email').populate('targetProduct', 'title status images owner').populate('targetUser', 'name email status'),
    Report.countDocuments(filter),
  ]);
  res.json({ success: true, items, total, page });
});

const resolveReport = asyncHandler(async (req, res) => {
  const report = await Report.findById(req.params.id).populate('targetProduct');
  if (!report) throw ApiError.notFound('Report not found');
  if (report.status !== 'open') throw ApiError.conflict('Report is already closed');
  const { action, note } = req.body;

  if (action === 'remove_listing' || action === 'flag_listing') {
    if (!report.targetProduct) throw ApiError.badRequest('This report has no listing');
    report.targetProduct.status = action === 'remove_listing' ? 'removed' : 'under_review';
    await report.targetProduct.save();
    await notify(report.targetProduct.owner, 'listing_update', 'Listing action taken',
      `"${report.targetProduct.title}" was ${action === 'remove_listing' ? 'removed' : 'placed under review'} after a report.`, { productId: report.targetProduct._id });
  }
  if (action === 'suspend_user') {
    const uid = report.targetUser || report.targetProduct?.owner;
    const u = uid && (await User.findById(uid));
    if (!u || u.role === 'admin') throw ApiError.badRequest('No suspendable user on this report');
    u.status = 'suspended';
    u.suspensionReason = note || 'Suspended after a user report';
    await u.save();
    await Product.updateMany({ owner: u._id, status: 'active' }, { status: 'under_review' });
  }

  report.status = action === 'dismiss' ? 'dismissed' : 'resolved';
  report.adminNote = note;
  report.resolvedBy = req.user._id;
  report.resolvedAt = new Date();
  await report.save();
  await notify(report.reporter, 'report_update', 'Report reviewed', 'Thanks for helping keep Circulo safe. Our team reviewed your report.', { reportId: report._id });
  res.json({ success: true, report });
});

/* ---- Transactions ---- */
const listTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 25, 100);
  const type = req.query.type || 'rental';
  const filter = req.query.status ? { status: req.query.status } : {};
  if (type === 'purchase') {
    const [items, total] = await Promise.all([
      PurchaseRequest.find(filter).sort('-createdAt').skip(skip).limit(limit).populate('buyer owner', 'name email'),
      PurchaseRequest.countDocuments(filter),
    ]);
    return res.json({ success: true, items, total, page });
  }
  const [items, total] = await Promise.all([
    RentalBooking.find(filter).sort('-createdAt').skip(skip).limit(limit).populate('customer owner', 'name email'),
    RentalBooking.countDocuments(filter),
  ]);
  res.json({ success: true, items, total, page });
});

const resolveDispute = asyncHandler(async (req, res) => {
  const b = await RentalBooking.findById(req.params.id);
  if (!b) throw ApiError.notFound('Booking not found');
  transition(b, 'resolved', { from: ['disputed'], by: req.user._id, note: req.body.resolution });
  b.set('dispute.resolution', req.body.resolution);
  await b.save();
  for (const uid of [b.customer, b.owner]) {
    await notify(uid, 'rental_update', 'Dispute resolved', `Admin decision: ${req.body.resolution}`, { rentalId: b._id });
  }
  res.json({ success: true, booking: b });
});

module.exports = {
  schemas, stats, listUsers, suspendUser, reinstateUser, verifyUser,
  listProducts, setProductStatus, toggleFeatured, listReports, resolveReport, listTransactions, resolveDispute,

};
