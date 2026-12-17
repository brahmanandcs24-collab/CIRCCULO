const RentalBooking = require('../models/RentalBooking');
const { BLOCKING } = require('../models/RentalBooking');
const { startOfDayUTC } = require('../utils/helpers');
const { DAY_MS } = require('./pricing');

/** Bookings that occupy the calendar and overlap [start, end] (inclusive). */
function findOverlaps(productId, start, end, excludeId) {
  const q = {
    product: productId,
    status: { $in: BLOCKING },
    startDate: { $lte: end },
    endDate: { $gte: start },
  };
  if (excludeId) q._id = { $ne: excludeId };
  return RentalBooking.find(q);
}

/** Owner-blocked days that fall inside the range. */
function blockedDaysInRange(product, start, end) {
  return (product.unavailableDates || []).filter((d) => {
    const x = startOfDayUTC(d);
    return x >= start && x <= end;
  });
}

/** Throws-free check used by both request creation and acceptance. */
async function checkRangeAvailable(product, start, end, excludeBookingId) {
  const blocked = blockedDaysInRange(product, start, end);
  if (blocked.length) return { ok: false, reason: 'Owner has blocked some of these dates' };
  const overlaps = await findOverlaps(product._id, start, end, excludeBookingId);
  if (overlaps.length) return { ok: false, reason: 'Product is already booked for some of these dates' };
  return { ok: true };
}

/** Calendar for the product screen: every unavailable ISO date from today on. */
async function getUnavailableDates(product) {
  const bookings = await RentalBooking.find({
    product: product._id,
    status: { $in: BLOCKING },
    endDate: { $gte: startOfDayUTC(new Date()) },
  }).select('startDate endDate');

  const set = new Set();
  for (const b of bookings) {
    for (let t = startOfDayUTC(b.startDate).getTime(); t <= startOfDayUTC(b.endDate).getTime(); t += DAY_MS) {
      set.add(new Date(t).toISOString().slice(0, 10));
    }
  }
  for (const d of product.unavailableDates || []) set.add(startOfDayUTC(d).toISOString().slice(0, 10));
  return [...set].sort();
}

module.exports = { findOverlaps, checkRangeAvailable, getUnavailableDates };
