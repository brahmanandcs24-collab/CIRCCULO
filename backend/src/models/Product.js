const mongoose = require('mongoose');

const CONDITIONS = ['new', 'like_new', 'good', 'fair'];

const productSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    images: {
      type: [String],
      validate: [(v) => v.length >= 1 && v.length <= 8, 'Provide 1 to 8 images'],
    },
    conditionPhotos: { type: [String], default: [] }, // close-ups of wear/damage for trust
    condition: { type: String, enum: CONDITIONS, required: true, index: true },
    location: {
      city: { type: String, required: true, trim: true, index: true },
      area: { type: String, trim: true },
    },
    listingType: { type: String, enum: ['rent', 'buy', 'both'], required: true, index: true },
    rentPricePerDay: { type: Number, min: 0 },
    salePrice: { type: Number, min: 0 },
    sortPrice: { type: Number, index: true },
    deposit: { type: Number, min: 0, default: 0 },
    minRentDays: { type: Number, min: 1, default: 1 },
    maxRentDays: { type: Number, min: 1, default: 30 },
    unavailableDates: { type: [Date], default: [] }, // owner-blocked days
    isAvailable: { type: Boolean, default: true }, // owner toggle
    status: {
      type: String,
      enum: ['active', 'sold', 'removed', 'under_review'],
      default: 'active',
      index: true,
    },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.index({ title: 'text', description: 'text' });
productSchema.index({ createdAt: -1 });

// Pricing must match the listing type.
productSchema.pre('validate', function check(next) {
  const rents = this.listingType === 'rent' || this.listingType === 'both';
  const sells = this.listingType === 'buy' || this.listingType === 'both';
  if (rents && !(this.rentPricePerDay > 0)) this.invalidate('rentPricePerDay', 'Rental price required');
  if (sells && !(this.salePrice > 0)) this.invalidate('salePrice', 'Sale price required');
  if (this.maxRentDays < this.minRentDays) this.invalidate('maxRentDays', 'Max days must be >= min days');
  // Single sortable price used when the list mixes rent and buy listings.
  this.sortPrice = rents ? this.rentPricePerDay : this.salePrice;
  if (!rents) this.rentPricePerDay = undefined;
  if (!sells) this.salePrice = undefined;
  next();
});

/** True when the product can receive new requests. */
productSchema.methods.isOpenForRequests = function isOpen() {
  return this.status === 'active' && this.isAvailable;
};

module.exports = mongoose.model('Product', productSchema);
module.exports.CONDITIONS = CONDITIONS;
