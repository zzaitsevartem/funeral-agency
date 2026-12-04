import assert from 'node:assert/strict';
import { createHash, scryptSync } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';
import { createApiRouter } from '../dist/src/api.js';

const digest = value => createHash('sha256').update(value).digest('hex');
const sid = 'a'.repeat(43);
const product = id => ({ id, active: true, price: 10, variants: [] });

test('login and cart limits protect independent clients and existing carts', async () => {
  process.env.ADMIN_JWT_SECRET = 'a'.repeat(64);
  process.env.ADMIN_ORIGIN = 'http://localhost';
  const salt = Buffer.alloc(16, 1);
  const password = 'correct synthetic password';
  const hash = scryptSync(password, salt, 64, { N: 1 << 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
  const keys = new Map([[`rate:admin-login-email:${digest('admin@example.test')}`, '12']]);
  const operations = [];
  let lookups = 0;
  let batchReads = 0;
  const redis = {
    async eval(script, { keys: [key] }) {
      operations.push(key);
      if (script.includes("redis.call('INCR'")) {
        const n = Number(keys.get(key) ?? 0) + 1;
        keys.set(key, String(n));
        return n;
      }
      keys.delete(key);
      return 1;
    },
    async expire(key) { operations.push(`expire:${key}`); },
    async get(key) { return keys.get(key) ?? null; },
    async del(key) { return Number(keys.delete(key)); },
    async setEx(key, _ttl, value) { keys.set(key, value); },
    async set(key, value) { if (keys.has(key)) return null; keys.set(key, value); return 'OK'; },
  };
  const prisma = {
    adminAccount: { async findUnique() { lookups++; return { id: 'primary', email: 'admin@example.test', passwordHash: `scrypt$131072$8$1$${salt.toString('base64url')}$${hash.toString('base64url')}` }; } },
    product: {
      async findFirst({ where }) { return product(where.id); },
      async findMany({ where }) { batchReads++; return where.id.in.map(product); },
    },
  };
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  app.use(createApiRouter(prisma, redis));
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.ADMIN_ORIGIN = base;
  const request = (path, method, body, ip = '192.0.2.1', cookie = '') => fetch(base + path, {
    method, headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(path.startsWith('/admin') ? { origin: base } : {}), ...(cookie ? { cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  try {
    let response = await request('/admin/login', 'POST', { email: 'admin@example.test', password });
    assert.equal(response.status, 200);
    assert.equal(lookups, 1);
    assert(!operations.some(key => key.startsWith('rate:admin-login-email:')));
    keys.set(`rate:admin-login-ip:${digest('192.0.2.2')}`, '25');
    response = await request('/admin/login', 'POST', { email: 'admin@example.test', password }, '192.0.2.2');
    assert.equal(response.status, 429);
    assert.equal(lookups, 1);
    response = await request('/admin/login', 'POST', { email: 'invalid', password }, '192.0.2.3');
    assert.equal(response.status, 401);
    assert.equal(lookups, 1);

    const cartKey = `cart:${digest(sid)}`;
    response = await request('/cart', 'GET', undefined, '192.0.2.1', `favorit_guest=${sid}`);
    assert.deepEqual(await response.json(), { items: [], count: 0 });
    assert.equal(batchReads, 0);
    response = await request('/cart/items', 'POST', { productId: 'first' }, '192.0.2.5', `favorit_guest=${sid}`);
    assert.equal(response.status, 200);
    assert.equal(keys.get(`rate:cart-create:${digest('192.0.2.5')}`), '1');
    keys.set(`rate:cart-create:${digest('192.0.2.5')}`, '30');
    response = await request('/cart/items', 'POST', { productId: 'second' }, '192.0.2.5', `favorit_guest=${sid}`);
    assert.equal(response.status, 200);
    assert.equal(keys.get(`rate:cart-create:${digest('192.0.2.5')}`), '30');
    const lastSid = 'c'.repeat(43);
    const lastKey = `cart:${digest(lastSid)}`;
    keys.set(lastKey, JSON.stringify([{ lineId: 'last', productId: 'first', quantity: 1 }]));
    response = await request('/cart/items/last', 'DELETE', undefined, '192.0.2.6', `favorit_guest=${lastSid}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: [], count: 0 });
    assert.equal(keys.has(lastKey), false);
    const newSid = 'b'.repeat(43);
    const beforeCreate = operations.length;
    response = await request('/cart/items', 'POST', { productId: 'first' }, '192.0.2.5', `favorit_guest=${newSid}`);
    assert.equal(response.status, 429);
    assert.equal(keys.has(`cart:${digest(newSid)}`), false);
    assert(!operations.slice(beforeCreate).includes(`expire:cart:${digest(newSid)}`));
    const entries = Array.from({ length: 101 }, (_, i) => ({ lineId: `line-${i}`, productId: `product-${i}`, quantity: 1 }));
    keys.set(cartKey, JSON.stringify(entries));
    const cookie = `favorit_guest=${sid}`;
    response = await request('/cart', 'GET', undefined, '192.0.2.1', cookie);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).items.length, 101);
    assert.equal(batchReads, 3);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.match(response.headers.get('vary'), /Cookie/i);
    response = await request('/cart/items', 'POST', { productId: 'new-product' }, '192.0.2.1', cookie);
    assert.equal(response.status, 400);
    assert.equal(JSON.parse(keys.get(cartKey)).length, 101);
    response = await request('/cart/items', 'POST', { productId: 'product-0' }, '192.0.2.1', cookie);
    assert.equal(response.status, 200);
    assert.equal(JSON.parse(keys.get(cartKey))[0].quantity, 2);
    keys.set(`rate:cart-write:${digest('192.0.2.4')}`, '300');
    const before = operations.length;
    response = await request('/cart/items', 'POST', { productId: 'new-product' }, '192.0.2.4');
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(operations.length, before + 1);
    response = await request('/cart', 'GET', undefined, '192.0.2.4', cookie);
    assert.equal(response.status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
    delete process.env.ADMIN_JWT_SECRET;
    delete process.env.ADMIN_ORIGIN;
  }
});
