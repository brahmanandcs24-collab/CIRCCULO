const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { sendPasswordReset } = require('../services/mailer');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password needs a letter')
  .regex(/\d/, 'Password needs a number');

const schemas = {
  register: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password,
    phone: z.string().trim().max(20).optional(),
    city: z.string().trim().max(60).optional(),
    role: z.enum(['customer', 'owner']).default('customer'), // admin can never self-register
  }),
  login: z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }),
  forgot: z.object({ email: z.string().trim().toLowerCase().email() }),
  reset: z.object({ token: z.string().min(10), password }),
  change: z.object({ currentPassword: z.string().min(1), newPassword: password }),
};

const register = asyncHandler(async (req, res) => {
  const { password: pw, ...rest } = req.body;
  if (await User.exists({ email: rest.email })) throw ApiError.conflict('Email is already registered');
  const user = await User.create({ ...rest, passwordHash: await bcrypt.hash(pw, 12) });
  res.status(201).json({ success: true, token: signToken(user), user: user.toPrivate() });
});

const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  // Same message for unknown email / wrong password to avoid account enumeration.
  const ok = user && (await bcrypt.compare(req.body.password, user.passwordHash));
  if (!ok) throw ApiError.unauthorized('Invalid email or password');
  if (user.status === 'suspended') throw ApiError.forbidden('Your account has been suspended');
  res.json({ success: true, token: signToken(user), user: user.toPrivate() });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user && user.status === 'active') {
    const token = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
    user.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    await sendPasswordReset(user.email, token).catch((e) => console.error('mail failed:', e.message));
  }
  // Always the same response so emails can't be probed.
  res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
});

const resetPassword = asyncHandler(async (req, res) => {
  const hash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const user = await User.findOne({ resetTokenHash: hash, resetTokenExpires: { $gt: new Date() } }).select(
    '+resetTokenHash +resetTokenExpires'
  );
  if (!user) throw ApiError.badRequest('Reset link is invalid or has expired');
  user.passwordHash = await bcrypt.hash(req.body.password, 12);
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  await user.save();
  res.json({ success: true, message: 'Password updated. You can log in now.' });
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ success: true, message: 'Password changed' });
});

const me = asyncHandler(async (req, res) => res.json({ success: true, user: req.user.toPrivate() }));

module.exports = { schemas, register, login, forgotPassword, resetPassword, changePassword, me };
