/* Node 单测：投入曲线今日竖线几何 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const store = {};
global.wx = {
  getStorageSync: function (k) { return store[k] === undefined ? '' : store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  removeStorageSync: function (k) { delete store[k]; }
};
const C = require('../miniprogram/utils/core');
const prog = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/progress/progress.js'), 'utf8');
const start = prog.indexOf('function buildCumulativeChart');
const end = prog.indexOf('\nPage({', start);
assert.ok(start >= 0 && end > start, 'chart function found');
const buildCumulativeChart = new Function('C', prog.slice(start, end) + '; return buildCumulativeChart;')(C);
const D = C.D;
const today = D.todayKey();
const startKey = D.key(D.addDays(D.date(today), -5));
const cyc = {
  id: 'c1', name: '测试', goal: '测试', status: 'active', start: startKey, days: 11, minutes: 60, restDays: [],
  items: [{ id: 'i1', title: '任务', minutes: 30, topic: '知识点', stack: '知识栈', order: 1 }],
  schedule: { [today]: ['i1'] }, stacks: [], topics: []
};
const S = { cycles: [cyc], activeId: 'c1', ts: {}, notes: {}, focus: [], trash: [], seenBadges: {}, tour: {} };
assert.strictEqual(C.healthCheck(S), true);
C.setS(S);
const c = C.getCycle('c1');
const ch = buildCumulativeChart(c, c.items, c.start, C.cycleEndKey(c));
assert.ok(ch.today, 'today line should exist when today is inside scope');
const n = 11, W = 380, PL = 9, PR = 9, H = 124, PB = 26;
const expectLeft = PL + (W - PL - PR) * 5 / (n - 1);
assert.strictEqual(ch.today.left, +expectLeft.toFixed(1));
assert.strictEqual(ch.today.top, 0);
assert.strictEqual(ch.today.height, H - PB);
assert.strictEqual(ch.today.labelTop, H - PB + 2);
const noToday = buildCumulativeChart(c, c.items, C.D.key(C.D.addDays(C.D.date(today), 20)), C.D.key(C.D.addDays(C.D.date(today), 30)));
assert.strictEqual(noToday.today, null);
console.log('ALL PASS (2 groups)');
