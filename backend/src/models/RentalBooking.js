const mongoose = require('mongoose');

const STATUSES = [
  'pending', 'accepted', 'active', 'return_requested', 'completed',
  'rejected', 'cancelled', 'overdue', 'disputed', 'resolved',
];

// Statuses that occupy the product's calendar.
const BLOCKING = ['accepted', 'active', 'return_requested', 'overdue', 'disputed'];

const historySchema = new mongoose.Schema(
  {
    status: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const rentalSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true }, // inclusive last day
    days: { type: Number, required: true, min: 1 },
    pricePerDay: { type: Number, required: true },
    rentTotal: { type: Number, required: true },
    deposit: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true }, // rentTotal + deposit (deposit refundable)
    message: { type: String, maxlength: 500 },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    statusHistory: [historySchema],
    // Snapshot of the product for history screens even if the listing changes later.
    productSnapshot: { title: String, image: String },
    returnDueDate: { type: Date },
    returnedAt: { type: Date },
    cancellation: { reason: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } },
    dispute: {
      reason: String,
      raisedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      resolution: String,
    },
    // Online payment is NOT active. Needs Razorpay merchant keys (see services/payments.js).
    payment: {
      status: { type: String, enum: ['unpaid', 'pending', 'paid', 'refunded'], default: 'unpaid' },
      gateway: { type: String },
      orderId: { type: String },
    },
    reminders: { startSent: { type: Boolean, default: false }, returnSent: { type: Boolean, default: false } },
  },
  { timestamps: true }
);

rentalSchema.index({ product: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('RentalBooking', rentalSchema);
module.exports.STATUSES = STATUSES;
module.exports.BLOCKING = BLOCKING;
