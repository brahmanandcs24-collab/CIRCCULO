/**
 * End-to-end workflow test (node:test + supertest).
 * Uses mongodb-memory-server, or a real database when TEST_MONGODB_URI is set
 * (WARNING: that database is wiped by the seed step; use a throwaway one).
 *
 *   npm test
 *   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/circulo_test npm test
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');

let mongod;
let app;
let seeded;

const iso = (offsetDays) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
const bearer = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri('circulo_test');
  }
  await mongoose.connect(uri);
  seeded = await require('../src/seed/seed').seed({ quiet: true });
  app = require('../src/app');
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

const api = () => request(app);

test('full marketplace workflow', async (t) => {
  const ctx = {};

  await t.test('1. register + login (validation, hashing, no duplicates)', async () => {
    const bad = await api().post('/api/auth/register').send({ name: 'X', email: 'nope', password: '123' });
    assert.equal(bad.status, 400);

    const reg = (name, email, role) => api().post('/api/auth/register').send({ name, email, password: 'Secret123', role });
    const o = await reg('Olivia Owner', 'olivia@test.dev', 'owner');
    const c = await reg('Carl Customer', 'carl@test.dev', 'customer');
    const c2 = await reg('Cara Customer', 'cara@test.dev', 'customer');
    assert.equal(o.status, 201);
    assert.ok(o.body.token);
    assert.equal(o.body.user.passwordHash, undefined);
    assert.equal((await reg('Dup', 'olivia@test.dev', 'customer')).status, 409);

    const login = await api().post('/api/auth/login').send({ email: 'carl@test.dev', password: 'Secret123' });
    assert.equal(login.status, 200);
    assert.equal((await api().post('/api/auth/login').send({ email: 'carl@test.dev', password: 'wrong' })).status, 401);

    // role escalation to admin must be rejected by validation
    const sneaky = await api().post('/api/auth/register').send({ name: 'Evil', email: 'evil@test.dev', password: 'Secret123', role: 'admin' });
    assert.equal(sneaky.status, 400);

    ctx.owner = o.body.token; ctx.ownerId = o.body.user._id;
    ctx.cust = login.body.token; ctx.custId = c.body.user._id;
    ctx.cust2 = c2.body.token;
  });

  await t.test('forgot/reset password does not reveal accounts', async () => {
    const known = await api().post('/api/auth/forgot-password').send({ email: 'carl@test.dev' });
    const unknown = await api().post('/api/auth/forgot-password').send({ email: 'ghost@test.dev' });
    assert.equal(known.status, 200);
    assert.deepEqual(known.body, unknown.body);
    assert.equal((await api().post('/api/auth/reset-password').send({ token: 'x'.repeat(20), password: 'NewPass123' })).status, 400);
  });

  await t.test('protected routes + RBAC', async () => {
    assert.equal((await api().get('/api/auth/me')).status, 401);
    assert.equal((await api().get('/api/admin/stats').set(bearer(ctx.cust))).status, 403);
    assert.equal((await api().get('/api/rentals/incoming').set(bearer(ctx.cust))).status, 403);
  });

  await t.test('2. owner creates a listing (customers cannot)', async () => {
    const cats = await api().get('/api/categories');
    assert.equal(cats.body.categories.length, 10);
    ctx.cat = cats.body.categories.find((c) => c.slug === 'cameras')._id;
    const body = {
      title: 'Test Fujifilm X-T30 Camera', description: 'Mirrorless camera in great condition, two batteries included.',
      category: ctx.cat, images: ['https://picsum.photos/seed/t1/800/600'], condition: 'like_new',
      location: { city: 'Bengaluru', area: 'Indiranagar' }, listingType: 'both', rentPricePerDay: 500, salePrice: 30000, deposit: 4000,
    };
    assert.equal((await api().post('/api/products').set(bearer(ctx.cust)).send(body)).status, 403);
    assert.equal((await api().post('/api/products').set(bearer(ctx.owner)).send({ ...body, images: [] })).status, 400);
    const ok = await api().post('/api/products').set(bearer(ctx.owner)).send(body);
    assert.equal(ok.status, 201);
    ctx.pid = ok.body.product._id;
  });

  await t.test('3. customer searches and filters', async () => {
    const q = await api().get('/api/products').query({ q: 'Fujifilm', type: 'rent' });
    assert.equal(q.body.items.length, 1);
    assert.equal((await api().get('/api/products').query({ q: 'Fujifilm', maxPrice: 100, type: 'rent' })).body.items.length, 0);
    assert.equal((await api().get('/api/products').query({ category: 'cameras', city: 'bengaluru', condition: 'like_new' })).body.items.some((p) => p._id === ctx.pid), true);
    const sorted = await api().get('/api/products').query({ type: 'rent', sort: 'price_asc' });
    const prices = sorted.body.items.map((p) => p.rentPricePerDay);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    const home = await api().get('/api/products/home');
    assert.ok(home.body.recent.length > 0 && home.body.rent.length > 0 && home.body.buy.length > 0);
  });

  await t.test('4. rental request: quote, validation, own-listing block', async () => {
    const dates = { productId: ctx.pid, startDate: iso(0), endDate: iso(2) };
    const quote = await api().post('/api/rentals/quote').set(bearer(ctx.cust)).send(dates);
    assert.equal(quote.body.quote.days, 3);
    assert.equal(quote.body.quote.rentTotal, 1500);
    assert.equal(quote.body.quote.grandTotal, 5500);

    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust)).send({ ...dates, startDate: iso(-3), endDate: iso(-1) })).status, 400);
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust)).send({ ...dates, startDate: iso(3), endDate: iso(1) })).status, 400);
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.owner)).send(dates)).status, 403);
    assert.equal((await api().post('/api/rentals').send(dates)).status, 401);

    const res = await api().post('/api/rentals').set(bearer(ctx.cust)).send(dates);
    assert.equal(res.status, 201);
    assert.equal(res.body.booking.status, 'pending');
    ctx.rid = res.body.booking._id;
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust)).send(dates)).status, 409); // duplicate pending
    ctx.dates = dates;

    const inbox = await api().get('/api/notifications').set(bearer(ctx.owner));
    assert.ok(inbox.body.items.some((n) => n.type === 'rental_request'));
  });

  await t.test('5. owner accepts; overlaps prevented; strangers blocked', async () => {
    // A second customer asks for overlapping dates while the first is still pending.
    const rival = await api().post('/api/rentals').set(bearer(ctx.cust2)).send({ ...ctx.dates, startDate: iso(1), endDate: iso(4) });
    assert.equal(rival.status, 201);

    assert.equal((await api().post(`/api/rentals/${ctx.rid}/accept`).set(bearer(ctx.cust))).status, 403); // renter can't accept
    const stranger = await api().post('/api/auth/register').send({ name: 'Stan Stranger', email: 'stan@test.dev', password: 'Secret123', role: 'owner' });
    assert.equal((await api().post(`/api/rentals/${ctx.rid}/accept`).set(bearer(stranger.body.token))).status, 403);
    assert.equal((await api().get(`/api/rentals/${ctx.rid}`).set(bearer(stranger.body.token))).status, 403);

    const before = await api().get(`/api/rentals/${ctx.rid}`).set(bearer(ctx.owner));
    assert.equal(before.body.booking.customer.phone, undefined); // private until accepted

    const acc = await api().post(`/api/rentals/${ctx.rid}/accept`).set(bearer(ctx.owner));
    assert.equal(acc.status, 200);
    assert.equal(acc.body.booking.status, 'accepted');

    // rival was auto-declined, and new overlapping requests are refused
    const rivalNow = await api().get(`/api/rentals/${rival.body.booking._id}`).set(bearer(ctx.cust2));
    assert.equal(rivalNow.body.booking.status, 'rejected');
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust2)).send({ ...ctx.dates, startDate: iso(2), endDate: iso(3) })).status, 409);
    // non-overlapping dates are fine
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust2)).send({ ...ctx.dates, startDate: iso(10), endDate: iso(11) })).status, 201);
  });

  await t.test('6. renter sees confirmation + calendar blocks dates', async () => {
    const mine = await api().get('/api/rentals/mine').set(bearer(ctx.cust));
    const b = mine.body.items.find((x) => x._id === ctx.rid);
    assert.equal(b.status, 'accepted');
    assert.ok(b.owner.phone); // revealed after acceptance
    const detail = await api().get(`/api/products/${ctx.pid}`).set(bearer(ctx.cust));
    assert.ok(detail.body.unavailableDates.includes(iso(1)));
    // availability-date filter hides the product for booked dates
    const hidden = await api().get('/api/products').query({ q: 'Fujifilm', availableFrom: iso(0), availableTo: iso(1) });
    assert.equal(hidden.body.items.length, 0);
    const free = await api().get('/api/products').query({ q: 'Fujifilm', availableFrom: iso(20), availableTo: iso(21) });
    assert.equal(free.body.items.length, 1);
  });

  await t.test('7. handover -> return -> completion -> review', async () => {
    assert.equal((await api().post(`/api/rentals/${ctx.rid}/confirm-return`).set(bearer(ctx.cust))).status, 403);
    assert.equal((await api().post(`/api/rentals/${ctx.rid}/return-request`).set(bearer(ctx.cust))).status, 409); // not active yet
    assert.equal((await api().post(`/api/rentals/${ctx.rid}/handover`).set(bearer(ctx.owner))).body.booking.status, 'active');
    assert.equal((await api().post(`/api/rentals/${ctx.rid}/return-request`).set(bearer(ctx.cust))).body.booking.status, 'return_requested');
    const done = await api().post(`/api/rentals/${ctx.rid}/confirm-return`).set(bearer(ctx.owner));
    assert.equal(done.body.booking.status, 'completed');
    assert.ok(done.body.booking.statusHistory.length >= 5); // audit trail

    const early = await api().post('/api/reviews').set(bearer(ctx.cust2)).send({ transactionType: 'rental', transactionId: ctx.rid, rating: 5 });
    assert.equal(early.status, 403); // not the renter
    const rev = await api().post('/api/reviews').set(bearer(ctx.cust)).send({ transactionType: 'rental', transactionId: ctx.rid, rating: 4, comment: 'Great camera' });
    assert.equal(rev.status, 201);
    assert.equal((await api().post('/api/reviews').set(bearer(ctx.cust)).send({ transactionType: 'rental', transactionId: ctx.rid, rating: 4 })).status, 409);
    const p = await api().get(`/api/products/${ctx.pid}`);
    assert.equal(p.body.product.ratingAvg, 4);
    assert.equal(p.body.reviews.length, 1);
  });

  await t.test('dispute + overdue flow', async () => {
    const dates = { productId: ctx.pid, startDate: iso(30), endDate: iso(31) };
    const r = await api().post('/api/rentals').set(bearer(ctx.cust)).send(dates);
    await api().post(`/api/rentals/${r.body.booking._id}/reject`).set(bearer(ctx.owner)).send({ reason: 'Not available' });
    const again = await api().get(`/api/rentals/${r.body.booking._id}`).set(bearer(ctx.cust));
    assert.equal(again.body.booking.status, 'rejected');
    assert.equal((await api().post(`/api/rentals/${r.body.booking._id}/dispute`).set(bearer(ctx.cust)).send({ reason: 'test reason' })).status, 409);

    // overdue: force an active booking into the past and run the job
    const RentalBooking = require('../src/models/RentalBooking');
    const { markOverdue } = require('../src/controllers/rental.controller');
    const b = await RentalBooking.create({
      product: ctx.pid, customer: ctx.custId, owner: ctx.ownerId, startDate: new Date('2020-01-01'), endDate: new Date('2020-01-02'),
      days: 2, pricePerDay: 500, rentTotal: 1000, deposit: 0, grandTotal: 1000, status: 'active', returnDueDate: new Date('2020-01-03'),
      productSnapshot: { title: 'x' }, statusHistory: [],
    });
    assert.ok((await markOverdue()) >= 1);
    assert.equal((await RentalBooking.findById(b._id)).status, 'overdue');
    const d = await api().post(`/api/rentals/${b._id}/dispute`).set(bearer(ctx.owner)).send({ reason: 'Item still missing' });
    assert.equal(d.body.booking.status, 'disputed');
    ctx.disputeId = b._id.toString();
  });

  await t.test('8-9. purchase request and owner handling', async () => {
    assert.equal((await api().post('/api/purchases').set(bearer(ctx.owner)).send({ productId: ctx.pid })).status, 403); // own listing
    const rentOnly = seeded.products.find((p) => p.listingType === 'rent');
    assert.equal((await api().post('/api/purchases').set(bearer(ctx.cust)).send({ productId: rentOnly._id.toString() })).status, 400);

    const a = await api().post('/api/purchases').set(bearer(ctx.cust)).send({ productId: ctx.pid, message: 'Interested!' });
    const b = await api().post('/api/purchases').set(bearer(ctx.cust2)).send({ productId: ctx.pid });
    assert.equal(a.status, 201);
    assert.equal(a.body.request.price, 30000);
    assert.equal((await api().post('/api/purchases').set(bearer(ctx.cust)).send({ productId: ctx.pid })).status, 409);

    assert.equal((await api().post(`/api/purchases/${a.body.request._id}/accept`).set(bearer(ctx.cust))).status, 403);
    const acc = await api().post(`/api/purchases/${a.body.request._id}/accept`).set(bearer(ctx.owner));
    assert.equal(acc.body.request.status, 'accepted');
    const other = await api().get(`/api/purchases/${b.body.request._id}`).set(bearer(ctx.cust2));
    assert.equal(other.body.request.status, 'rejected');

    const done = await api().post(`/api/purchases/${a.body.request._id}/complete`).set(bearer(ctx.owner));
    assert.equal(done.body.request.status, 'completed');
    const prod = await api().get(`/api/products/${ctx.pid}`);
    assert.equal(prod.body.product.status, 'sold');
    assert.equal((await api().post('/api/purchases').set(bearer(ctx.cust2)).send({ productId: ctx.pid })).status, 400); // sold
    assert.equal((await api().post('/api/rentals').set(bearer(ctx.cust2)).send({ ...ctx.dates, startDate: iso(40), endDate: iso(41) })).status, 400);
    const list = await api().get('/api/products').query({ q: 'Fujifilm' });
    assert.equal(list.body.items.length, 0); // sold items leave the marketplace

    const stats = await api().get('/api/products/mine/stats').set(bearer(ctx.owner));
    assert.equal(stats.body.stats.earnings.sales, 30000);
    assert.equal(stats.body.stats.earnings.rent, 1500);
  });

  await t.test('wishlist, listing management and deletion rules', async () => {
    const some = seeded.products[1]._id.toString();
    assert.equal((await api().post(`/api/wishlist/${some}`).set(bearer(ctx.cust))).status, 201);
    assert.equal((await api().post(`/api/wishlist/${some}`).set(bearer(ctx.cust))).status, 201); // idempotent
    assert.equal((await api().get('/api/wishlist').set(bearer(ctx.cust))).body.items.length, 1);
    assert.equal((await api().delete(`/api/wishlist/${some}`).set(bearer(ctx.cust))).status, 200);

    const priya = await api().post('/api/auth/login').send({ email: 'priya@circulo.app', password: 'Password@123' });
    const pt = priya.body.token;
    const mine = await api().get('/api/products/mine').set(bearer(pt));
    const target = mine.body.items[0]._id;
    assert.equal((await api().patch(`/api/products/${target}`).set(bearer(ctx.owner)).send({ title: 'Hijack' })).status, 403);
    const upd = await api().patch(`/api/products/${target}`).set(bearer(pt)).send({ deposit: 999 });
    assert.equal(upd.body.product.deposit, 999);
    const pause = await api().patch(`/api/products/${target}/availability`).set(bearer(pt)).send({ isAvailable: false });
    assert.equal(pause.body.product.isAvailable, false);
    assert.equal((await api().post('/api/purchases').set(bearer(ctx.cust)).send({ productId: target })).status, 400);
    await api().patch(`/api/products/${target}/availability`).set(bearer(pt)).send({ isAvailable: true });
  });

  await t.test('10. reports + admin moderation', async () => {
    const admin = await api().post('/api/auth/login').send({ email: 'admin@circulo.app', password: 'Admin@12345' });
    const at = admin.body.token;
    const target = seeded.products[8]._id.toString();

    assert.equal((await api().post('/api/reports').set(bearer(ctx.cust)).send({ targetType: 'product', targetId: ctx.pid, reason: 'fraud' })).status, 201);
    const rep = await api().post('/api/reports').set(bearer(ctx.cust)).send({ targetType: 'product', targetId: target, reason: 'fake_listing', details: 'Looks fake' });
    assert.equal(rep.status, 201);
    assert.equal((await api().post('/api/reports').set(bearer(ctx.cust)).send({ targetType: 'product', targetId: target, reason: 'fake_listing' })).status, 409);
    assert.equal((await api().post('/api/reports').set(bearer(ctx.owner)).send({ targetType: 'user', targetId: ctx.ownerId, reason: 'other' })).status, 400);

    const open = await api().get('/api/admin/reports').set(bearer(at));
    assert.ok(open.body.items.length >= 2);
    const res = await api().post(`/api/admin/reports/${rep.body.report._id}/resolve`).set(bearer(at)).send({ action: 'remove_listing', note: 'Confirmed fake' });
    assert.equal(res.body.report.status, 'resolved');
    assert.equal((await api().get(`/api/products/${target}`)).status, 404);

    // dispute resolution
    const dr = await api().post(`/api/admin/rentals/${ctx.disputeId}/resolve-dispute`).set(bearer(at)).send({ resolution: 'Deposit retained' });
    assert.equal(dr.body.booking.status, 'resolved');

    // user management
    const users = await api().get('/api/admin/users').set(bearer(at)).query({ q: 'carl' });
    const carl = users.body.items[0];
    assert.equal((await api().post(`/api/admin/users/${carl._id}/suspend`).set(bearer(at)).send({ reason: 'Suspicious activity' })).status, 200);
    assert.equal((await api().post('/api/auth/login').send({ email: 'carl@test.dev', password: 'Secret123' })).status, 403);
    assert.equal((await api().get('/api/auth/me').set(bearer(ctx.cust))).status, 403); // existing token revoked
    await api().post(`/api/admin/users/${carl._id}/reinstate`).set(bearer(at));
    assert.equal((await api().get('/api/auth/me').set(bearer(ctx.cust))).status, 200);

    // categories + stats + transactions
    const nc = await api().post('/api/categories').set(bearer(at)).send({ name: 'Musical Instruments', icon: 'musical-notes-outline' });
    assert.equal(nc.status, 201);
    assert.equal((await api().post('/api/categories').set(bearer(ctx.cust)).send({ name: 'Nope' })).status, 403);
    const stats = await api().get('/api/admin/stats').set(bearer(at));
    assert.ok(stats.body.stats.products > 0 && stats.body.stats.rentals > 0);
    assert.ok((await api().get('/api/admin/transactions').set(bearer(at)).query({ type: 'purchase' })).body.items.length >= 1);
    assert.equal((await api().post(`/api/admin/users/${admin.body.user._id}/suspend`).set(bearer(at)).send({ reason: 'self' })).status, 403);
  });

  await t.test('payments are never simulated', async () => {
    const s = await api().get('/api/payments/status');
    assert.equal(s.body.enabled, false);
    assert.equal((await api().post('/api/payments/order').set(bearer(ctx.cust))).status, 501);
  });
});
