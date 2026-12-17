/**
 * Payment gateway boundary (Razorpay).
 *
 * NOT ACTIVE: needs a Razorpay merchant account and RAZORPAY_KEY_ID /
 * RAZORPAY_KEY_SECRET in .env. Until then every booking stays `unpaid`
 * ("pay owner at handover") and no payment is ever marked successful here.
 *
 * To enable later: `npm i razorpay`, create an order in createOrder(),
 * verify the HMAC signature in verifyPayment(), and flip booking.payment.status
 * from the verified webhook only.
 */
const env = require('../config/env');
const { ApiError } = require('../utils/helpers');

const isConfigured = () => Boolean(env.razorpay.keyId && env.razorpay.keySecret);

async function createOrder() {
  if (!isConfigured()) throw new ApiError(501, 'Online payments are not configured. Add Razorpay merchant keys.');
  throw new ApiError(501, 'Razorpay integration is not implemented yet.');
}

async function verifyPayment() {
  throw new ApiError(501, 'Razorpay verification is not implemented yet.');
}

module.exports = { isConfigured, createOrder, verifyPayment };
