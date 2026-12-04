import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';
import { createApiRouter } from '../dist/src/api.js';

test('public catalog, cart, order and payment omit exact prices', async () => {
  const sid = 'a'.repeat(43);
  const sessionHash = createHash('sha256').update(sid).digest('hex');
  const product = { id: 'p', categoryId: 'c', slug: 'p', path: '/p/', name: 'Synthetic', sku: 'sku', price: 12345, description: '', images: [], attributes: { color: 'blue' }, active: true, variants: [{ id: 'v', name: 'Variant', sku: 'v', price: 23456, attributes: {}, active: true }] };
  const order = { id: 'o', number: '1', status: 'new', paymentStatus: 'pending', total: 12345, sessionHash };
  const queries = [];
  const prisma = {
    product: {
      async count(query) { queries.push(query); return 1; },
      async findMany(query) { queries.push(query); return [product]; },
      async findFirst() { return product; },
    },
    order: { async findFirst() { return order; } },
    payment: { async findUnique() { return { orderId: 'o', amount: 12345, status: 'pending', order }; } },
  };
  const redis = { async expire() {}, async get() { return JSON.stringify([{ lineId: 'l', productId: 'p', variantId: 'v', quantity: 1 }]); } };
  const app = express();
  app.use(createApiRouter(prisma, redis));
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async path => {
    const response = await fetch(base + path, { headers: { cookie: `favorit_guest=${sid}` } });
    assert.equal(response.status, 200);
    return response.json();
  };
  const assertProduct = p => { assert.equal(p.name, 'Synthetic'); assert.equal('price' in p, false); assert.equal('price' in p.variants[0], false); };
  try {
    const list = await request('/catalog/products?facets=1&minPrice=1&maxPrice=999&sort=price_asc');
    assertProduct(list.items[0]);
    assert.deepEqual(list.facets.attributes[0].values, [{ value: 'blue', count: 1 }]);
    assert.equal('minPrice' in list.facets, false);
    assert.equal('maxPrice' in list.facets, false);
    assert(!JSON.stringify(queries).includes('price'));
    assertProduct(await request('/catalog/product?id=p'));
    const cart = await request('/cart');
    assertProduct(cart.items[0].product);
    for (const key of ['subtotal', 'total']) assert.equal(key in cart, false);
    for (const key of ['unitPrice', 'total']) assert.equal(key in cart.items[0], false);
    assert.equal('total' in await request('/orders/o'), false);
    process.env.PAYMENT_MODE = 'test';
    const payment = await request('/payments/test/ref');
    assert.equal(payment.status, 'pending');
    assert.equal('amount' in payment, false);
  } finally {
    delete process.env.PAYMENT_MODE;
    await new Promise(resolve => server.close(resolve));
  }
});
