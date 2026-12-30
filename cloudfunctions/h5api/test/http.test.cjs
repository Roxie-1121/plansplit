const test = require('node:test');
const assert = require('node:assert/strict');
process.env.GLM_KEY = 'test-key-not-real';
const mod = require('../index.js');
const main = mod.main;

test('GET health check returns 200 and JSON', async () => {
  const res = await main({ httpMethod: 'GET', headers: {} });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.model, 'glm-4-flash');
});

test('OPTIONS preflight returns 204 with CORS headers', async () => {
  const res = await main({ httpMethod: 'OPTIONS', headers: { origin: 'https://example.com' } });
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['Access-Control-Allow-Methods'], 'GET,POST,OPTIONS');
});

test('invalid JSON is rejected without calling the model', async () => {
  mod._private.buckets.clear();
  const res = await main({ httpMethod: 'POST', headers: { 'x-forwarded-for': '10.0.0.1' }, body: '{bad' });
  assert.equal(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error.message, /JSON/);
});

test('missing user is rejected', async () => {
  mod._private.buckets.clear();
  const res = await main({ httpMethod: 'POST', headers: { 'x-forwarded-for': '10.0.0.2' }, body: JSON.stringify({ system: 's' }) });
  assert.equal(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error.message, /user/);
});

test('rate limiter blocks after the per-minute limit', () => {
  mod._private.buckets.clear();
  for (let i = 0; i < 30; i++) assert.equal(mod._private.checkLimit('10.0.0.3').ok, true);
  const blocked = mod._private.checkLimit('10.0.0.3');
  assert.equal(blocked.ok, false);
});

test('input parser enforces field and length rules', () => {
  assert.match(mod._private.parseInput({ body: JSON.stringify({ system: 's', user: 'u' }) }).error || '', /^$/);
  assert.match(mod._private.parseInput({ body: JSON.stringify({ system: 's', user: '' }) }).error, /user/);
  assert.match(mod._private.parseInput({ body: JSON.stringify({ system: 's'.repeat(32001), user: 'u' }) }).error, /过长/);
});
