const { z } = require('zod');
const Product = require('../models/Product');
const RentalBooking = require('../models/RentalBooking');
const { BLOCKING } = require('../models/RentalBooking');
const { ApiError, asyncHandler, paginate, startOfDayUTC } = require('../utils/helpers');
const { quoteRental } = require('../services/pricing');
const { checkRangeAvailable, findOverlaps } = require('../services/availability');
const { transition, contactFor } = require('../services/transitions');
const { notify } = require('../services/notify');

const REVEAL = ['accepted', 'active', 'return_requested', 'overdue', 'disputed', 'completed', 'resolved'];
const CANCEL_FREE_HOURS = 24;

const schemas = {
  quote: z.object({ productId: z.string(), startDate: z.coerce.date(), endDate: z.coerce.date() }),
  create: z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    message: z.string().trim().max(500).optional(),
  }),
  note: z.object({ reason: z.string().trim().min(3, 'Please add a short reason').max(500) }),
  optionalNote: z.object({ reason: z.string().trim().max(500).optional() }),
};

const populateAll = (q) =>
  q.populate('product', 'title images status location listingType')
    .populate('customer', 'name avatar phone city isVerified')
    .populate('owner', 'name avatar phone city isVerified');

/** Shape a booking for a given viewer (hides phone numbers until accepted). */
function present(b, viewerId) {
  const o = b.toObject();
  const reveal = REVEAL.includes(b.status);
  o.customer = contactFor(b.customer, reveal && b.owner._id?.equals?.(viewerId));
  o.owner = contactFor(b.owner, reveal && b.customer._id?.equals?.(viewerId));
  o.viewerRole = b.customer._id.equals(viewerId) ? 'customer' : b.owner._id.equals(viewerId) ? 'owner' : 'admin';
  return o;
}

const quote = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.body.productId);
  if (!product || !product.isOpenForRequests() || !['rent', 'both'].includes(product.listingType)) {
    throw ApiError.badRequest('This product is not available for rent');
  }
  const q = quoteRental(product, req.body.startDate, req.body.endDate);
  const avail = await checkRangeAvailable(product, q.startDate, q.endDate);
  res.json({ success: true, quote: q, available: avail.ok, reason: avail.reason });
});

const create = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.body.productId);
  if (!product || product.status === 'removed') throw ApiError.notFound('Product not found');
  if (!product.isOpenForRequests()) throw ApiError.badRequest('This product is not accepting requests');
  if (!['rent', 'both'].includes(product.listingType)) throw ApiError.badRequest('This product is not listed for rent');
  if (product.owner.equals(req.user._id)) throw ApiError.forbidden('You cannot rent your own listing');

  const q = quoteRental(product, req.body.startDate, req.body.endDate);
  const avail = await checkRangeAvailable(product, q.startDate, q.endDate);
  if (!avail.ok) throw ApiError.conflict(avail.reason);

  const dup = await RentalBooking.exists({
    product: product._id, customer: req.user._id, status: 'pending',
    startDate: { $lte: q.endDate }, endDate: { $gte: q.startDate },
  });
  if (dup) throw ApiError.conflict('You already have a pending request for these dates');

  const booking = await RentalBooking.create({
    ...q,
    product: product._id,
    customer: req.user._id,
    owner: product.owner,
    message: req.body.message,
    productSnapshot: { title: product.title, image: product.images[0] },
    statusHistory: [{ status: 'pending', by: req.user._id, note: 'Request submitted' }],
  });
  await notify(product.owner, 'rental_request', 'New rental request',
    `${req.user.name} wants to rent "${product.title}" for ${q.days} day(s).`, { rentalId: booking._id, productId: product._id });
  res.status(201).json({ success: true, booking });
});

/** Customer's rentals (?status=a,b) or owner's incoming requests (/incoming). */
const listFor = (role) => asyncHandler(async (req, res) => {
  await markOverdue(); // keep statuses fresh without waiting for the scheduler
  const filter = { [role]: req.user._id };
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  const { page, limit, skip } = paginate(req.query, 30, 100);
  const [items, total] = await Promise.all([
    populateAll(RentalBooking.find(filter).sort('-createdAt').skip(skip).limit(limit)),
    RentalBooking.countDocuments(filter),
  ]);
  res.json({ success: true, items: items.map((b) => present(b, req.user._id)), page, total });
});

async function load(req) {
  const b = await populateAll(RentalBooking.findById(req.params.id));
  if (!b) throw ApiError.notFound('Booking not found');
  const id = req.user._id;
  const involved = b.customer._id.equals(id) || b.owner._id.equals(id);
  if (!involved && req.user.role !== 'admin') throw ApiError.forbidden('Not your booking');
  return b;
}
const asOwner = (b, req) => { if (!b.owner._id.equals(req.user._id)) throw ApiError.forbidden('Only the owner can do this'); };
const asCustomer = (b, req) => { if (!b.customer._id.equals(req.user._id)) throw ApiError.forbidden('Only the renter can do this'); };

const getOne = asyncHandler(async (req, res) => {
  const b = await load(req);
  res.json({ success: true, booking: present(b, req.user._id) });
});

const accept = asyncHandler(async (req, res) => {
  const b = await load(req);
  asOwner(b, req);
  if (b.status !== 'pending') throw ApiError.conflict(`Cannot change status from "${b.status}" to "accepted"`);
  const product = await Product.findById(b.product._id);
  if (!product || !product.isOpenForRequests()) throw ApiError.conflict('Listing is no longer available');

  // Re-validate right now: another booking may have been accepted since the request was made.
  const avail = await checkRangeAvailable(product, b.startDate, b.endDate, b._id);
  if (!avail.ok) throw ApiError.conflict(avail.reason);

  transition(b, 'accepted', { from: ['pending'], by: req.user._id, note: 'Accepted by owner' });
  b.returnDueDate = new Date(b.endDate.getTime() + 24 * 60 * 60 * 1000 - 1); // end of last rental day
  await b.save();

  // Competing pending requests for the same dates can no longer be honoured.
  const clashing = await RentalBooking.find({
    product: product._id, status: 'pending', _id: { $ne: b._id },
    startDate: { $lte: b.endDate }, endDate: { $gte: b.startDate },
  });
  for (const other of clashing) {
    transition(other, 'rejected', { from: ['pending'], by: req.user._id, note: 'Dates were booked by another request' });
    await other.save();
    await notify(other.customer, 'rental_update', 'Request declined',
      `"${product.title}" was booked for those dates.`, { rentalId: other._id });
  }
  await notify(b.customer._id, 'rental_update', 'Rental accepted 🎉',
    `Your request for "${product.title}" was accepted. Contact details are now visible.`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

const reject = asyncHandler(async (req, res) => {
  const b = await load(req);
  asOwner(b, req);
  transition(b, 'rejected', { from: ['pending'], by: req.user._id, note: req.body.reason });
  await b.save();
  await notify(b.customer._id, 'rental_update', 'Request declined',
    `Your request for "${b.productSnapshot.title}" was declined.${req.body.reason ? ` Reason: ${req.body.reason}` : ''}`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

/**
 * Cancellation policy:
 *  - Renter: any time while pending; once accepted, free until 24h before start.
 *  - Owner: may cancel an accepted booking (renter is notified, reason required).
 */
const cancel = asyncHandler(async (req, res) => {
  const b = await load(req);
  const isCustomer = b.customer._id.equals(req.user._id);
  const isOwner = b.owner._id.equals(req.user._id);
  if (!isCustomer && !isOwner) throw ApiError.forbidden();

  if (isCustomer) {
    if (b.status === 'accepted') {
      const hoursLeft = (b.startDate.getTime() - Date.now()) / 36e5;
      if (hoursLeft < CANCEL_FREE_HOURS) {
        throw ApiError.badRequest(`Free cancellation ends ${CANCEL_FREE_HOURS}h before the start date. Please contact the owner.`);
      }
    }
    transition(b, 'cancelled', { from: ['pending', 'accepted'], by: req.user._id, note: req.body.reason || 'Cancelled by renter' });
  } else {
    if (!req.body.reason) throw ApiError.badRequest('Please give a reason for cancelling');
    transition(b, 'cancelled', { from: ['accepted'], by: req.user._id, note: req.body.reason });
  }
  b.cancellation = { reason: req.body.reason, by: req.user._id };
  await b.save();
  const other = isCustomer ? b.owner._id : b.customer._id;
  await notify(other, 'rental_update', 'Booking cancelled',
    `The booking for "${b.productSnapshot.title}" was cancelled.`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

/** Owner confirms the item was handed over on/after the start date. */
const handover = asyncHandler(async (req, res) => {
  const b = await load(req);
  asOwner(b, req);
  if (b.status === 'accepted' && b.startDate > new Date()) throw ApiError.badRequest('Rental has not started yet');
  transition(b, 'active', { from: ['accepted'], by: req.user._id, note: 'Item handed over' });
  await b.save();
  await notify(b.customer._id, 'rental_update', 'Rental started',
    `Enjoy "${b.productSnapshot.title}"! Return by ${b.endDate.toDateString()}.`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

/** Renter says they've returned (or are returning) the item. */
const requestReturn = asyncHandler(async (req, res) => {
  const b = await load(req);
  asCustomer(b, req);
  transition(b, 'return_requested', { from: ['active', 'overdue'], by: req.user._id, note: 'Renter marked item as returned' });
  await b.save();
  await notify(b.owner._id, 'rental_update', 'Return requested',
    `${b.customer.name} says "${b.productSnapshot.title}" was returned. Please confirm.`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

/** Owner confirms the item came back OK -> rental complete (reviews unlock). */
const confirmReturn = asyncHandler(async (req, res) => {
  const b = await load(req);
  asOwner(b, req);
  transition(b, 'completed', { from: ['return_requested', 'active', 'overdue'], by: req.user._id, note: 'Return confirmed by owner' });
  b.returnedAt = new Date();
  await b.save();
  await notify(b.customer._id, 'rental_update', 'Rental completed',
    `Return of "${b.productSnapshot.title}" confirmed. Please leave a review!`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

const dispute = asyncHandler(async (req, res) => {
  const b = await load(req);
  if (b.customer._id.equals(req.user._id) === false && b.owner._id.equals(req.user._id) === false) throw ApiError.forbidden();
  transition(b, 'disputed', { from: ['active', 'overdue', 'return_requested'], by: req.user._id, note: req.body.reason });
  b.dispute = { reason: req.body.reason, raisedBy: req.user._id };
  await b.save();
  const other = b.customer._id.equals(req.user._id) ? b.owner._id : b.customer._id;
  await notify(other, 'rental_update', 'Dispute raised',
    `A dispute was opened for "${b.productSnapshot.title}". Our team will review it.`, { rentalId: b._id });
  res.json({ success: true, booking: present(b, req.user._id) });
});

/** Flip overdue bookings. Called by the scheduler and lazily on list calls. */
async function markOverdue(now = new Date()) {
  const late = await RentalBooking.find({ status: 'active', returnDueDate: { $lt: now } });
  for (const b of late) {
    transition(b, 'overdue', { from: ['active'], by: undefined, note: 'Return deadline passed' });
    await b.save();
    await notify(b.customer, 'return_reminder', 'Return overdue', `"${b.productSnapshot.title}" was due back. Please return it now.`, { rentalId: b._id });
    await notify(b.owner, 'rental_update', 'Rental overdue', `"${b.productSnapshot.title}" has not been returned yet.`, { rentalId: b._id });
  }
  return late.length;
}

/** Booking-start and return reminders (24h ahead). */
async function sendReminders(now = new Date()) {
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const starting = await RentalBooking.find({ status: 'accepted', 'reminders.startSent': false, startDate: { $lte: soon } });
  for (const b of starting) {
    b.reminders.startSent = true;
    await b.save();
    await notify(b.customer, 'rental_reminder', 'Rental starts soon', `"${b.productSnapshot.title}" starts ${b.startDate.toDateString()}.`, { rentalId: b._id });
  }
  const ending = await RentalBooking.find({ status: 'active', 'reminders.returnSent': false, returnDueDate: { $lte: soon, $gte: now } });
  for (const b of ending) {
    b.reminders.returnSent = true;
    await b.save();
    await notify(b.customer, 'return_reminder', 'Return reminder', `Please return "${b.productSnapshot.title}" by ${b.endDate.toDateString()}.`, { rentalId: b._id });
  }
  return { starting: starting.length, ending: ending.length };
}

module.exports = {
  schemas, quote, create, listMine: listFor('customer'), listIncoming: listFor('owner'),
  getOne, accept, reject, cancel, handover, requestReturn, confirmReturn, dispute,
  markOverdue, sendReminders,
};
