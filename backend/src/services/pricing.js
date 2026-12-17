const { ApiError, startOfDayUTC } = require('../utils/helpers');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Inclusive day count: renting Mon -> Wed = 3 days.
 * Dates are normalised to UTC midnight.
 */
function countDays(start, end) {
  return Math.round((startOfDayUTC(end) - startOfDayUTC(start)) / DAY_MS) + 1;
}

/** Validate dates against a product and compute the full cost breakdown. */
function quoteRental(product, startInput, endInput, now = new Date()) {
  const start = startOfDayUTC(startInput);
  const end = startOfDayUTC(endInput);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw ApiError.badRequest('Invalid dates');
  if (start < startOfDayUTC(now)) throw ApiError.badRequest('Start date cannot be in the past');
  if (end < start) throw ApiError.badRequest('End date must be on or after start date');

  const days = countDays(start, end);
  if (days < product.minRentDays) throw ApiError.badRequest(`Minimum rental is ${product.minRentDays} day(s)`);
  if (days > product.maxRentDays) throw ApiError.badRequest(`Maximum rental is ${product.maxRentDays} day(s)`);

  const rentTotal = days * product.rentPricePerDay;
  const deposit = product.deposit || 0;
  return {
    startDate: start,
    endDate: end,
    days,
    pricePerDay: product.rentPricePerDay,
    rentTotal,
    deposit,
    grandTotal: rentTotal + deposit,
  };
}

module.exports = { countDays, quoteRental, DAY_MS };
