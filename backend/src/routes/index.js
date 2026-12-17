const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { protect, optionalAuth, restrictTo } = require('../middleware/auth');
const { validate, validateObjectId: oid, upload } = require('../middleware/common');

const auth = require('../controllers/auth.controller');
const user = require('../controllers/user.controller');
const category = require('../controllers/category.controller');
const product = require('../controllers/product.controller');
const rental = require('../controllers/rental.controller');
const purchase = require('../controllers/purchase.controller');
const review = require('../controllers/review.controller');
const misc = require('../controllers/misc.controller');
const admin = require('../controllers/admin.controller');
const payments = require('../services/payments');

// Brute-force protection on credential endpoints (relaxed in tests).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: process.env.NODE_ENV === 'test' ? 10000 : 30,
  standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts, try again later' },
});

router.get('/health', (_req, res) => res.json({ success: true, status: 'ok' }));

/* ---- Auth ---- */
router.post('/auth/register', authLimiter, validate(auth.schemas.register), auth.register);
router.post('/auth/login', authLimiter, validate(auth.schemas.login), auth.login);
router.post('/auth/forgot-password', authLimiter, validate(auth.schemas.forgot), auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(auth.schemas.reset), auth.resetPassword);
router.post('/auth/change-password', protect, validate(auth.schemas.change), auth.changePassword);
router.get('/auth/me', protect, auth.me);

/* ---- Users ---- */
router.patch('/users/me', protect, validate(user.schemas.update), user.updateMe);
router.post('/users/me/become-owner', protect, user.becomeOwner);
router.post('/users/me/push-token', protect, validate(misc.schemas.pushToken), misc.savePushToken);
router.get('/users/:id', oid('id'), user.getPublicProfile);

/* ---- Categories ---- */
router.get('/categories', optionalAuth, category.list);
router.post('/categories', protect, restrictTo('admin'), validate(category.schemas.create), category.create);
router.patch('/categories/:id', protect, restrictTo('admin'), oid('id'), validate(category.schemas.update), category.update);
router.delete('/categories/:id', protect, restrictTo('admin'), oid('id'), category.remove);

/* ---- Products ---- */
router.get('/products', product.list);
router.get('/products/home', product.home);
router.get('/products/mine', protect, restrictTo('owner', 'admin'), product.mine);
router.get('/products/mine/stats', protect, restrictTo('owner', 'admin'), product.ownerStats);
router.get('/products/:id', optionalAuth, oid('id'), product.getOne);
router.post('/products', protect, restrictTo('owner'), validate(product.schemas.create), product.create);
router.patch('/products/:id', protect, restrictTo('owner', 'admin'), oid('id'), validate(product.schemas.update), product.update);
router.patch('/products/:id/availability', protect, restrictTo('owner', 'admin'), oid('id'), product.setAvailability);
router.delete('/products/:id', protect, restrictTo('owner', 'admin'), oid('id'), product.remove);
router.get('/products/:productId/reviews', oid('productId'), review.forProduct);

/* ---- Rentals ---- */
router.post('/rentals/quote', protect, validate(rental.schemas.quote), rental.quote);
router.post('/rentals', protect, validate(rental.schemas.create), rental.create);
router.get('/rentals/mine', protect, rental.listMine);
router.get('/rentals/incoming', protect, restrictTo('owner'), rental.listIncoming);
router.get('/rentals/:id', protect, oid('id'), rental.getOne);
router.post('/rentals/:id/accept', protect, restrictTo('owner'), oid('id'), rental.accept);
router.post('/rentals/:id/reject', protect, restrictTo('owner'), oid('id'), validate(rental.schemas.optionalNote), rental.reject);
router.post('/rentals/:id/cancel', protect, oid('id'), validate(rental.schemas.optionalNote), rental.cancel);
router.post('/rentals/:id/handover', protect, restrictTo('owner'), oid('id'), rental.handover);
router.post('/rentals/:id/return-request', protect, oid('id'), rental.requestReturn);
router.post('/rentals/:id/confirm-return', protect, restrictTo('owner'), oid('id'), rental.confirmReturn);
router.post('/rentals/:id/dispute', protect, oid('id'), validate(rental.schemas.note), rental.dispute);

/* ---- Purchases ---- */
router.post('/purchases', protect, validate(purchase.schemas.create), purchase.create);
router.get('/purchases/mine', protect, purchase.listMine);
router.get('/purchases/incoming', protect, restrictTo('owner'), purchase.listIncoming);
router.get('/purchases/:id', protect, oid('id'), purchase.getOne);
router.post('/purchases/:id/accept', protect, restrictTo('owner'), oid('id'), purchase.accept);
router.post('/purchases/:id/reject', protect, restrictTo('owner'), oid('id'), validate(purchase.schemas.note), purchase.reject);
router.post('/purchases/:id/cancel', protect, oid('id'), validate(purchase.schemas.note), purchase.cancel);
router.post('/purchases/:id/complete', protect, restrictTo('owner'), oid('id'), purchase.complete);

/* ---- Payments (gateway not configured: reports status only) ---- */
router.get('/payments/status', (_req, res) => res.json({ success: true, enabled: payments.isConfigured(), note: 'Requires Razorpay merchant keys' }));
router.post('/payments/order', protect, async (_req, _res, next) => { try { await payments.createOrder(); } catch (e) { next(e); } });

/* ---- Reviews ---- */
router.post('/reviews', protect, validate(review.schemas.create), review.create);
router.get('/reviews/mine', protect, review.mine);

/* ---- Wishlist ---- */
router.get('/wishlist', protect, misc.wishlistList);
router.post('/wishlist/:productId', protect, oid('productId'), misc.wishlistAdd);
router.delete('/wishlist/:productId', protect, oid('productId'), misc.wishlistRemove);

/* ---- Notifications ---- */
router.get('/notifications', protect, misc.notificationsList);
router.post('/notifications/read-all', protect, misc.notificationReadAll);
router.post('/notifications/:id/read', protect, oid('id'), misc.notificationRead);

/* ---- Reports ---- */
router.post('/reports', protect, validate(misc.schemas.report), misc.createReport);
router.get('/reports/mine', protect, misc.myReports);

/* ---- Uploads ---- */
router.post('/uploads', protect, upload.array('images', 8), misc.uploadImages);

/* ---- Admin ---- */
const adminRouter = require('express').Router();
{
  const r = adminRouter;
  r.use(protect, restrictTo('admin'));
  r.get('/stats', admin.stats);
  r.get('/users', admin.listUsers);
  r.post('/users/:id/suspend', oid('id'), validate(admin.schemas.suspend), admin.suspendUser);
  r.post('/users/:id/reinstate', oid('id'), admin.reinstateUser);
  r.post('/users/:id/verify', oid('id'), admin.verifyUser);
  r.get('/products', admin.listProducts);
  r.patch('/products/:id/status', oid('id'), validate(admin.schemas.productStatus), admin.setProductStatus);
  r.patch('/products/:id/featured', oid('id'), admin.toggleFeatured);
  r.get('/reports', admin.listReports);
  r.post('/reports/:id/resolve', oid('id'), validate(admin.schemas.resolveReport), admin.resolveReport);
  r.get('/transactions', admin.listTransactions);
  r.post('/rentals/:id/resolve-dispute', oid('id'), validate(admin.schemas.resolveDispute), admin.resolveDispute);
}
router.use('/admin', adminRouter);

module.exports = router;
