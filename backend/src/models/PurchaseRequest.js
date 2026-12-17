const mongoose = require('mongoose');

const STATUSES = ['pending', 'accepted', 'completed', 'rejected', 'cancelled'];

const historySchema = new mongoose.Schema(
  {
    status: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const purchaseSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    price: { type: Number, required: true },
    message: { type: String, maxlength: 500 },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    statusHistory: [historySchema],
    productSnapshot: { title: String, image: String },
    completedAt: Date,
    payment: {
      status: { type: String, enum: ['unpaid', 'pending', 'paid', 'refunded'], default: 'unpaid' },
      gateway: String,
      orderId: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PurchaseRequest', purchaseSchema);
module.exports.STATUSES = STATUSES;
