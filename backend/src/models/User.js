const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['customer', 'owner', 'admin'], default: 'customer', index: true },
    phone: { type: String, trim: true },
    city: { type: String, trim: true },
    avatar: { type: String },
    bio: { type: String, maxlength: 300 },
    isVerified: { type: Boolean, default: false }, // set by admin after checking the user
    status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
    suspensionReason: { type: String },
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    pushToken: { type: String },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/** Public-safe projection: never leaks email/phone/city-level private data. */
userSchema.methods.toPublic = function toPublic() {
  return {
    _id: this._id,
    name: this.name,
    avatar: this.avatar,
    city: this.city,
    isVerified: this.isVerified,
    ratingAvg: this.ratingAvg,
    ratingCount: this.ratingCount,
    createdAt: this.createdAt,
  };
};

/** Owner's own view of their account. */
userSchema.methods.toPrivate = function toPrivate() {
  return {
    ...this.toPublic(),
    email: this.email,
    phone: this.phone,
    role: this.role,
    bio: this.bio,
    status: this.status,
  };
};

module.exports = mongoose.model('User', userSchema);
