const { z } = require('zod');
const User = require('../models/User');
const Product = require('../models/Product');
const { ApiError, asyncHandler } = require('../utils/helpers');

const schemas = {
  update: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(20).optional(),
    city: z.string().trim().max(60).optional(),
    bio: z.string().trim().max(300).optional(),
    avatar: z.string().url().optional(),
    pushToken: z.string().max(200).optional(),
  }),
};

const updateMe = asyncHandler(async (req, res) => {
  Object.assign(req.user, req.body);
  await req.user.save();
  res.json({ success: true, user: req.user.toPrivate() });
});

const becomeOwner = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') throw ApiError.badRequest('Admins cannot switch roles');
  req.user.role = 'owner';
  await req.user.save();
  res.json({ success: true, user: req.user.toPrivate() });
});

/** Public profile: no email/phone. Includes the owner's active listings. */
const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, status: 'active' });
  if (!user) throw ApiError.notFound('User not found');
  const listings = await Product.find({ owner: user._id, status: 'active', isAvailable: true })
    .sort('-createdAt').limit(12).select('title images rentPricePerDay salePrice listingType condition');
  res.json({ success: true, user: user.toPublic(), listings });
});

module.exports = { schemas, updateMe, becomeOwner, getPublicProfile };
