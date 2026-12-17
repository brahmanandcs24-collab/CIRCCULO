const { z } = require('zod');
const Product = require('../models/Product');
const PurchaseRequest = require('../models/PurchaseRequest');
const RentalBooking = require('../models/RentalBooking');
const { ApiError, asyncHandler, paginate } = require('../utils/helpers');
const { transition, contactFor } = require('../services/transitions');
const { notify } = require('../services/notify');

const REVEAL = ['accepted', 'completed'];

const schemas = {
  create: z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    message: z.string().trim().max(500).optional(),
  }),
  note: z.object({ reason: z.string().trim().max(500).optional() }),
};

const populateAll = (q) =>
  q.populate('product', 'title images status location listingType salePrice')
    .populate('buyer', 'name avatar phone city isVerified')
    .populate('owner', 'name avatar phone city isVerified');

function present(p, viewerId) {
  const o = p.toObject();
  const reveal = REVEAL.includes(p.status);
  o.buyer = contactFor(p.buyer, reveal && p.owner._id.equals(viewerId));
  o.owner = contactFor(p.owner, reveal && p.buyer._id.equals(viewerId));
  o.viewerRole = p.buyer._id.equals(viewerId) ? 'buyer' : p.owner._id.equals(viewerId) ? 'owner' : 'admin';
  return o;
}

async function load(req) {
  const p = await populateAll(PurchaseRequest.findById(req.params.id));
  if (!p) throw ApiError.notFound('Purchase request not found');
  const id = req.user._id;
  if (!p.buyer._id.equals(id) && !p.owner._id.equals(id) && req.user.role !== 'admin') throw ApiError.forbidden('Not your request');
  return p;
}
const asOwner = (p, req) => { if (!p.owner._id.equals(req.user._id)) throw ApiError.forbidden('Only the seller can do this'); };

const create = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.body.productId);
  if (!product || product.status === 'removed') throw ApiError.notFound('Product not found');
  if (!product.isOpenForRequests()) throw ApiError.badRequest('This product is not accepting requests');
  if (!['buy', 'both'].includes(product.listingType)) throw ApiError.badRequest('This product is not for sale');
  if (product.owner.equals(req.user._id)) throw ApiError.forbidden('You cannot buy your own listing');

  if (await PurchaseRequest.exists({ product: product._id, status: 'accepted' })) {
    throw ApiError.conflict('This item is already reserved for another buyer');
  }
  if (await PurchaseRequest.exists({ product: product._id, buyer: req.user._id, status: { $in: ['pending', 'accepted'] } })) {
    throw ApiError.conflict('You already have an open request for this item');
  }

  const request = await PurchaseRequest.create({
    product: product._id,
    buyer: req.user._id,
    owner: product.owner,
    price: product.salePrice,
    message: req.body.message,
    productSnapshot: { title: product.title, image: product.images[0] },
    statusHistory: [{ status: 'pending', by: req.user._id, note: 'Request submitted' }],
  });
  await notify(product.owner, 'purchase_request', 'New purchase request',
    `${req.user.name} wants to buy "${product.title}" for ₹${product.salePrice}.`, { purchaseId: request._id, productId: product._id });
  res.status(201).json({ success: true, request });
});

const listFor = (role) => asyncHandler(async (req, res) => {
  const filter = { [role]: req.user._id };
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  const { page, limit, skip } = paginate(req.query, 30, 100);
  const [items, total] = await Promise.all([
    populateAll(PurchaseRequest.find(filter).sort('-createdAt').skip(skip).limit(limit)),
    PurchaseRequest.countDocuments(filter),
  ]);
  res.json({ success: true, items: items.map((p) => present(p, req.user._id)), page, total });
});

const getOne = asyncHandler(async (req, res) => {
  const p = await load(req);
  res.json({ success: true, request: present(p, req.user._id) });
});

/** Accepting reserves the item: competing pending offers are declined. */
const accept = asyncHandler(async (req, res) => {
  const p = await load(req);
  asOwner(p, req);
  const product = await Product.findById(p.product._id);
  if (!product || !product.isOpenForRequests()) throw ApiError.conflict('Listing is no longer available');
  if (await PurchaseRequest.exists({ product: product._id, status: 'accepted', _id: { $ne: p._id } })) {
    throw ApiError.conflict('Another request is already accepted for this item');
  }
  transition(p, 'accepted', { from: ['pending'], by: req.user._id, note: 'Accepted by seller' });
  await p.save();

  const others = await PurchaseRequest.find({ product: product._id, status: 'pending', _id: { $ne: p._id } });
  for (const o of others) {
    transition(o, 'rejected', { from: ['pending'], by: req.user._id, note: 'Item reserved for another buyer' });
    await o.save();
    await notify(o.buyer, 'purchase_update', 'Request declined', `"${product.title}" was reserved for another buyer.`, { purchaseId: o._id });
  }
  await notify(p.buyer._id, 'purchase_update', 'Purchase accepted 🎉',
    `The seller accepted your request for "${product.title}". Contact details are now visible.`, { purchaseId: p._id });
  res.json({ success: true, request: present(p, req.user._id) });
});

const reject = asyncHandler(async (req, res) => {
  const p = await load(req);
  asOwner(p, req);
  transition(p, 'rejected', { from: ['pending'], by: req.user._id, note: req.body.reason });
  await p.save();
  await notify(p.buyer._id, 'purchase_update', 'Request declined',
    `Your request for "${p.productSnapshot.title}" was declined.`, { purchaseId: p._id });
  res.json({ success: true, request: present(p, req.user._id) });
});

/** Buyer can withdraw while pending; either side can cancel after acceptance (before handover). */
const cancel = asyncHandler(async (req, res) => {
  const p = await load(req);
  const isBuyer = p.buyer._id.equals(req.user._id);
  const isOwner = p.owner._id.equals(req.user._id);
  if (!isBuyer && !isOwner) throw ApiError.forbidden();
  if (isOwner && p.status === 'pending') throw ApiError.badRequest('Use reject for pending requests');
  transition(p, 'cancelled', { from: ['pending', 'accepted'], by: req.user._id, note: req.body.reason || 'Cancelled' });
  await p.save();
  await notify(isBuyer ? p.owner._id : p.buyer._id, 'purchase_update', 'Purchase cancelled',
    `The purchase of "${p.productSnapshot.title}" was cancelled.`, { purchaseId: p._id });
  res.json({ success: true, request: present(p, req.user._id) });
});

/** Seller confirms handover + payment received in person -> sale complete, listing closes. */
const complete = asyncHandler(async (req, res) => {
  const p = await load(req);
  asOwner(p, req);
  transition(p, 'completed', { from: ['accepted'], by: req.user._id, note: 'Handover confirmed' });
  p.completedAt = new Date();
  await p.save();

  await Product.updateOne({ _id: p.product._id }, { status: 'sold' });
  // No new rentals on a sold item; decline pending ones.
  const pending = await RentalBooking.find({ product: p.product._id, status: 'pending' });
  for (const r of pending) {
    transition(r, 'rejected', { from: ['pending'], by: req.user._id, note: 'Item was sold' });
    await r.save();
    await notify(r.customer, 'rental_update', 'Request declined', `"${p.productSnapshot.title}" has been sold.`, { rentalId: r._id });
  }
  await notify(p.buyer._id, 'purchase_update', 'Purchase completed',
    `"${p.productSnapshot.title}" is yours. Please leave a review!`, { purchaseId: p._id });
  res.json({ success: true, request: present(p, req.user._id) });
});

module.exports = { schemas, create, listMine: listFor('buyer'), listIncoming: listFor('owner'), getOne, accept, reject, cancel, complete };
