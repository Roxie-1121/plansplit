/* Node 单测：本地 state schemaVersion / 迁移兼容 */
const assert = require('assert');
const store = {};
global.wx = {
  getStorageSync: function (k) { return store[k] === undefined ? '' : store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  removeStorageSync: function (k) { delete store[k]; }
};
const C = require('../miniprogram/utils/core');
let pass = 0;
function ok(name) { pass++; console.log('PASS ' + name); }

(function () {
  assert.strictEqual(C.STATE_VERSION, 1);
  assert.strictEqual(C.seedState().schemaVersion, 1);
  const old = { cycles: [] };
  assert.strictEqual(C.healthCheck(old), true);
  assert.strictEqual(old.schemaVersion, 1);
  ok('seed/旧 state 自动补 schemaVersion=1');
})();

(function () {
  const future = { cycles: [], schemaVersion: 99 };
  C.healthCheck(future);
  assert.strictEqual(future.schemaVersion, 99);
  assert.strictEqual(C.migrateState(future), future);
  const bad = { cycles: [], schemaVersion: 'x' };
  C.healthCheck(bad);
  assert.strictEqual(bad.schemaVersion, 1);
  ok('不降级更高版本；非法版本回退到当前版本');
})();

(function () {
  const st = C.seedState();
  C.setS(st);
  C.saveStateLocalOnly();
  const raw = store[C.STORE_KEY];
  assert.ok(raw && JSON.parse(raw).schemaVersion === 1);
  ok('saveStateLocalOnly 写回包含 schemaVersion 的本地状态');
})();

console.log('\nALL PASS (' + pass + ' groups)');
