const { z } = require('zod');
const Product = require('../models/Product');
const Category = require('../models/Category');
const RentalBooking = require('../models/RentalBooking');
const PurchaseRequest = require('../models/PurchaseRequest');
const Review = require('../models/Review');
const Wishlist = require('../models/Wishlist');
const { BLOCKING } = require('../models/RentalBooking');
const { CONDITIONS } = require('../models/Product');
const { ApiError, asyncHandler, paginate, escapeRegex, startOfDayUTC } = require('../utils/helpers');
const { getUnavailableDates } = require('../services/availability');

const num = (v) => (v === undefined || v === '' ? undefined : Number(v));

const base = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10, 'Describe the item (min 10 characters)').max(2000),
  category: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid category'),
  images: z.array(z.string().url()).min(1, 'Add at least one image').max(8),
  conditionPhotos: z.array(z.string().url()).max(6).default([]),
  condition: z.enum(CONDITIONS),
  location: z.object({ city: z.string().trim().min(2), area: z.string().trim().optional() }),
  listingType: z.enum(['rent', 'buy', 'both']),
  rentPricePerDay: z.number().positive().optional(),
  salePrice: z.number().positive().optional(),
  deposit: z.number().min(0).default(0),
  minRentDays: z.number().int().min(1).default(1),
  maxRentDays: z.number().int().min(1).default(30),
  unavailableDates: z.array(z.coerce.date()).default([]),
  isAvailable: z.boolean().default(true),
});

const schemas = {
  create: base,
  update: base.partial(),
  listQuery: z.object({}).passthrough(),
};

/** Build the Mongo filter for the browse/search endpoint. */
async function buildFilter(q) {
  const filter = { status: 'active', isAvailable: true };
  const and = [];

  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q.trim()), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }] });
  }
  if (q.category) {
    if (/^[a-f\d]{24}$/i.test(q.category)) filter.category = q.category;
    else {
      const cat = await Category.findOne({ slug: q.category });
      filter.category = cat ? cat._id : null;
    }
  }
  if (q.type === 'rent') filter.listingType = { $in: ['rent', 'both'] };
  if (q.type === 'buy') filter.listingType = { $in: ['buy', 'both'] };
  if (q.condition) filter.condition = { $in: String(q.condition).split(',') };
  if (q.city) filter['location.city'] = new RegExp(`^${escapeRegex(q.city.trim())}$`, 'i');
  if (q.owner) filter.owner = q.owner;
  if (q.featured === 'true') filter.isFeatured = true;

  const min = num(q.minPrice);
  const max = num(q.maxPrice);
  if (min !== undefined || max !== undefined) {
    const range = {};
    if (min !== undefined) range.$gte = min;
    if (max !== undefined) range.$lte = max;
    const field = q.type === 'buy' ? 'salePrice' : q.type === 'rent' ? 'rentPricePerDay' : 'sortPrice';
    filter[field] = range;
  }

  // Availability window: hide products booked or blocked inside the range.
  if (q.availableFrom && q.availableTo) {
    const from = startOfDayUTC(q.availableFrom);
    const to = startOfDayUTC(q.availableTo);
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime())) {
      const busy = await RentalBooking.distinct('product', {
        status: { $in: BLOCKING }, startDate: { $lte: to }, endDate: { $gte: from },
      });
      if (busy.length) filter._id = { $nin: busy };
      filter.listingType = filter.listingType || { $in: ['rent', 'both'] };
      and.push({ unavailableDates: { $not: { $elemMatch: { $gte: from, $lte: to } } } });
    }
  }
  if (and.length) filter.$and = and;
  return filter;
}

const sortMap = (q) => {
  const priceField = q.type === 'buy' ? 'salePrice' : q.type === 'rent' ? 'rentPricePerDay' : 'sortPrice';
  switch (q.sort) {
    case 'price_asc': return { [priceField]: 1, _id: 1 };
    case 'price_desc': return { [priceField]: -1, _id: 1 };
    case 'rating': return { ratingAvg: -1, ratingCount: -1 };
    default: return { createdAt: -1 };
  }
};

const LIST_FIELDS = 'title images condition location listingType rentPricePerDay salePrice deposit ratingAvg ratingCount owner category createdAt isFeatured';

const list = asyncHandler(async (req, res) => {
  const filter = await buildFilter(req.query);
  const { page, limit, skip } = paginate(req.query, 20);
  const [items, total] = await Promise.all([
    Product.find(filter).sort(sortMap(req.query)).skip(skip).limit(limit)
      .select(LIST_FIELDS).populate('category', 'name slug icon').populate('owner', 'name avatar isVerified'),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, items, page, pages: Math.ceil(total / limit), total });
});

/** Home screen feeds in one call. */
const home = asyncHandler(async (_req, res) => {
  const open = { status: 'active', isAvailable: true };
  const pop = [['category', 'name slug icon'], ['owner', 'name avatar isVerified']];
  const q = (extra, sort, n = 10) => {
    let query = Product.find({ ...open, ...extra }).sort(sort).limit(n).select(LIST_FIELDS);
    pop.forEach(([p, s]) => { query = query.populate(p, s); });
    return query;
  };
  const [featured, recent, rent, buy, recommended] = await Promise.all([
    q({ isFeatured: true }, { createdAt: -1 }, 8),
    q({}, { createdAt: -1 }, 10),
    q({ listingType: { $in: ['rent', 'both'] } }, { createdAt: -1 }, 10),
    q({ listingType: { $in: ['buy', 'both'] } }, { createdAt: -1 }, 10),
    q({ ratingCount: { $gt: 0 } }, { ratingAvg: -1, ratingCount: -1 }, 10),
  ]);
  res.json({ success: true, featured, recent, rent, buy, recommended });
});

const getOne = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id)
    .populate('category', 'name slug icon')
    .populate('owner', 'name avatar city isVerified ratingAvg ratingCount createdAt');
  if (!product || product.status === 'removed') throw ApiError.notFound('Product not found');

  const isOwner = req.user && product.owner._id.equals(req.user._id);
  const isAdmin = req.user?.role === 'admin';
  // Under review / sold items are only visible to the owner and admins.
  if (!['active', 'sold'].includes(product.status) && !isOwner && !isAdmin) throw ApiError.notFound('Product not found');

  const [unavailable, reviews, wished] = await Promise.all([
    getUnavailableDates(product),
    Review.find({ product: product._id }).sort('-createdAt').limit(20).populate('reviewer', 'name avatar'),
    req.user ? Wishlist.exists({ user: req.user._id, product: product._id }) : null,
  ]);

  res.json({
    success: true,
    product: product.toObject(),
    unavailableDates: unavailable,
    reviews,
    isWishlisted: Boolean(wished),
    isOwner: Boolean(isOwner),
  });
});

const ensureCategory = async (id) => {
  const cat = await Category.findOne({ _id: id, isActive: true });
  if (!cat) throw ApiError.badRequest('Category does not exist');
};

const create = asyncHandler(async (req, res) => {
  await ensureCategory(req.body.category);
  const product = await Product.create({ ...req.body, owner: req.user._id });
  res.status(201).json({ success: true, product });
});

const loadOwned = async (req) => {
  const product = await Product.findById(req.params.id);
  if (!product || product.status === 'removed') throw ApiError.notFound('Product not found');
  if (!product.owner.equals(req.user._id) && req.user.role !== 'admin') throw ApiError.forbidden('This is not your listing');
  return product;
};

const update = asyncHandler(async (req, res) => {
  const product = await loadOwned(req);
  if (product.status === 'sold') throw ApiError.badRequest('Sold listings cannot be edited');
  if (req.body.category) await ensureCategory(req.body.category);
  Object.assign(product, req.body);
  await product.save();
  res.json({ success: true, product });
});

/** Owner toggles availability (pause / resume listing). */
const setAvailability = asyncHandler(async (req, res) => {
  const product = await loadOwned(req);
  product.isAvailable = Boolean(req.body.isAvailable);
  await product.save();
  res.json({ success: true, product });
});

/** Soft delete; blocked while there are live transactions on the listing. */
const remove = asyncHandler(async (req, res) => {
  const product = await loadOwned(req);
  const [liveRentals, liveSales] = await Promise.all([
    RentalBooking.exists({ product: product._id, status: { $in: ['pending', ...BLOCKING] } }),
    PurchaseRequest.exists({ product: product._id, status: { $in: ['pending', 'accepted'] } }),
  ]);
  if (liveRentals || liveSales) {
    throw ApiError.conflict('Resolve pending/active requests before deleting this listing');
  }
  product.status = 'removed';
  await product.save();
  await Wishlist.deleteMany({ product: product._id });
  res.json({ success: true });
});

const mine = asyncHandler(async (req, res) => {
  const items = await Product.find({ owner: req.user._id, status: { $ne: 'removed' } })
    .sort('-createdAt').populate('category', 'name slug icon');
  res.json({ success: true, items });
});

/** Owner dashboard numbers. */
const ownerStats = asyncHandler(async (req, res) => {
  const owner = req.user._id;
  const [totalListings, activeListings, rPending, rAccepted, pPending, pAccepted, rDone, pDone, rEarn, pEarn] = await Promise.all([
    Product.countDocuments({ owner, status: { $ne: 'removed' } }),
    Product.countDocuments({ owner, status: 'active', isAvailable: true }),
    RentalBooking.countDocuments({ owner, status: 'pending' }),
    RentalBooking.countDocuments({ owner, status: { $in: ['accepted', 'active', 'return_requested', 'overdue'] } }),
    PurchaseRequest.countDocuments({ owner, status: 'pending' }),
    PurchaseRequest.countDocuments({ owner, status: 'accepted' }),
    RentalBooking.countDocuments({ owner, status: { $in: ['completed', 'resolved'] } }),
    PurchaseRequest.countDocuments({ owner, status: 'completed' }),
    RentalBooking.aggregate([{ $match: { owner, status: { $in: ['completed', 'resolved'] } } }, { $group: { _id: null, t: { $sum: '$rentTotal' } } }]),
    PurchaseRequest.aggregate([{ $match: { owner, status: 'completed' } }, { $group: { _id: null, t: { $sum: '$price' } } }]),
  ]);
  const rentEarnings = rEarn[0]?.t || 0;
  const saleEarnings = pEarn[0]?.t || 0;
  res.json({
    success: true,
    stats: {
      totalListings, activeListings,
      pendingRequests: rPending + pPending,
      pendingRentals: rPending, pendingPurchases: pPending,
      acceptedRequests: rAccepted + pAccepted,
      completedTransactions: rDone + pDone,
      earnings: { rent: rentEarnings, sales: saleEarnings, total: rentEarnings + saleEarnings },
    },
  });
});

module.exports = { schemas, list, home, getOne, create, update, setAvailability, remove, mine, ownerStats };
