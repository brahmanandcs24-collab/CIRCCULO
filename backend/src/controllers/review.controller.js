const { z } = require('zod');
const mongoose = require('mongoose');
const Review = require('../models/Review');
const Product = require('../models/Product');
const User = require('../models/User');
const RentalBooking = require('../models/RentalBooking');
const PurchaseRequest = require('../models/PurchaseRequest');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { notify } = require('../services/notify');

const schemas = {
  create: z.object({
    transactionType: z.enum(['rental', 'purchase']),
    transactionId: z.string().regex(/^[a-f\d]{24}$/i),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(600).optional(),
  }),
};

/** Recompute cached rating averages for a product and its owner. */
async function refreshRatings(productId, ownerId) {
  const agg = (match) => Review.aggregate([
    { $match: match },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  const [p, u] = await Promise.all([agg({ product: new mongoose.Types.ObjectId(productId) }), agg({ reviewee: new mongoose.Types.ObjectId(ownerId) })]);
  await Product.updateOne({ _id: productId }, { ratingAvg: Math.round((p[0]?.avg || 0) * 10) / 10, ratingCount: p[0]?.n || 0 });
  await User.updateOne({ _id: ownerId }, { ratingAvg: Math.round((u[0]?.avg || 0) * 10) / 10, ratingCount: u[0]?.n || 0 });
}

/** Only the renter/buyer of a completed transaction may review. */
const create = asyncHandler(async (req, res) => {
  const { transactionType, transactionId, rating, comment } = req.body;
  let tx;
  let doneStatuses;
  let reviewerId;
  if (transactionType === 'rental') {
    tx = await RentalBooking.findById(transactionId);
    doneStatuses = ['completed', 'resolved'];
    reviewerId = tx?.customer;
  } else {
    tx = await PurchaseRequest.findById(transactionId);
    doneStatuses = ['completed'];
    reviewerId = tx?.buyer;
  }
  if (!tx) throw ApiError.notFound('Transaction not found');
  if (!reviewerId.equals(req.user._id)) throw ApiError.forbidden('Only the renter/buyer can review');
  if (!doneStatuses.includes(tx.status)) throw ApiError.badRequest('You can review after the transaction is completed');

  const review = await Review.create({
    product: tx.product, reviewer: req.user._id, reviewee: tx.owner,
    transactionType, transaction: tx._id, rating, comment,
  });
  await refreshRatings(tx.product, tx.owner);
  await notify(tx.owner, 'listing_update', 'New review', `${req.user.name} left you ${rating}★.`, { productId: tx.product });
  res.status(201).json({ success: true, review });
});

const forProduct = asyncHandler(async (req, res) => {
  const items = await Review.find({ product: req.params.productId }).sort('-createdAt').limit(50).populate('reviewer', 'name avatar');
  res.json({ success: true, items });
});

const mine = asyncHandler(async (req, res) => {
  const items = await Review.find({ reviewer: req.user._id }).sort('-createdAt').populate('product', 'title images');
  res.json({ success: true, items });
});

module.exports = { schemas, create, forProduct, mine };
