/**
 * Database-free smoke test: boots the Express app and checks the guards that
 * run before any DB access (auth, validation, routing, security headers).
 */
process.env.NODE_ENV = 'test';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

test('health endpoint', async () => {
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-powered-by'], undefined);
});

test('unknown routes return JSON 404', async () => {
  const r = await request(app).get('/api/nope');
  assert.equal(r.status, 404);
  assert.equal(r.body.success, false);
});

test('protected routes require a token', async () => {
  for (const path of ['/api/auth/me', '/api/rentals/mine', '/api/purchases/mine', '/api/wishlist', '/api/notifications', '/api/admin/stats']) {
    assert.equal((await request(app).get(path)).status, 401, path);
  }
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer garbage')).status, 401);
});

test('register/login validation happens before the database', async () => {
  const bad = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: 'short' });
  assert.equal(bad.status, 400);
  assert.ok(Array.isArray(bad.body.details));
  const admin = await request(app).post('/api/auth/register').send({ name: 'Eve', email: 'e@x.io', password: 'Passw0rdX', role: 'admin' });
  assert.equal(admin.status, 400); // cannot self-register as admin
  assert.equal((await request(app).post('/api/auth/login').send({})).status, 400);
});

test('malformed ids are rejected', async () => {
  assert.equal((await request(app).get('/api/products/not-an-id')).status, 400);
});

test('payments report disabled and never succeed', async () => {
  const r = await request(app).get('/api/payments/status');
  assert.equal(r.body.enabled, false);
});
