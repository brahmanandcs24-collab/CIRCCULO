const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: { type: String, enum: ['product', 'user'], required: true },
    targetProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    targetUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: {
      type: String,
      enum: ['fake_listing', 'misleading', 'prohibited_item', 'harassment', 'fraud', 'damaged_item', 'other'],
      required: true,
    },
    details: { type: String, maxlength: 800 },
    status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open', index: true },
    adminNote: String,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

// Prevent the same person spamming duplicate open reports on one target.
reportSchema.index(
  { reporter: 1, targetProduct: 1, targetUser: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } }
);

module.exports = mongoose.model('Report', reportSchema);
