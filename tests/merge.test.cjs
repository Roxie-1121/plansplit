/* 纯 Node 单测：小程序同步三方合并 */
const assert = require('assert');
const { mergeState, deepEqual } = require('../miniprogram/utils/merge');

function cycle(id, extra) { return Object.assign({ id: id, name: id, status: 'active', items: [], schedule: {} }, extra || {}); }
function item(id, title) { return { id: id, title: title, minutes: 30 }; }
let pass = 0;
function ok(name) { pass++; console.log('PASS ' + name); }

(function () {
  /* 1. 双方各加不同计划、任务数据互不丢失 */
  const base = { cycles: [cycle('c1', { items: [item('i1', 'A'), item('i2', 'B')] })], ts: { i1: { status: 'todo' }, i2: { status: 'todo' } }, notes: {}, activeId: 'c1' };
  const local = JSON.parse(JSON.stringify(base));
  local.cycles.push(cycle('cLocal'));
  local.cycles[0].items.push(item('i3', '本地新任务'));
  local.ts.i3 = { status: 'done', doneAt: '2026-12-25T01:00:00.000Z' };
  const remote = JSON.parse(JSON.stringify(base));
  remote.cycles.push(cycle('cRemote'));
  remote.cycles[0].items.push(item('i4', '云端新任务'));
  remote.ts.i4 = { status: 'done', doneAt: '2026-12-25T02:00:00.000Z' };
  const m = mergeState(base, local, remote);
  assert.ok(m.cycles.some(c => c.id === 'cLocal'));
  assert.ok(m.cycles.some(c => c.id === 'cRemote'));
  const c1 = m.cycles.find(c => c.id === 'c1');
  assert.ok(c1.items.some(i => i.id === 'i3'));
  assert.ok(c1.items.some(i => i.id === 'i4'));
  assert.strictEqual(m.ts.i3.status, 'done');
  assert.strictEqual(m.ts.i4.status, 'done');
  ok('双方新增计划/任务/完成记录均保留');
})();

(function () {
  /* 2. 同字段双方都改：本地优先；未冲突的云端改动保留 */
  const base = { cycles: [cycle('c1')], ts: { i1: { status: 'todo' }, i2: { status: 'todo' } }, notes: {} };
  const local = { cycles: [cycle('c1', { name: '本地名' })], ts: { i1: { status: 'done' }, i2: { status: 'todo' } }, notes: {} };
  const remote = { cycles: [cycle('c1', { name: '云端名' })], ts: { i1: { status: 'deferred' }, i2: { status: 'done' } }, notes: {} };
  const m = mergeState(base, local, remote);
  assert.strictEqual(m.cycles[0].name, '本地名');
  assert.strictEqual(m.ts.i1.status, 'done');
  assert.strictEqual(m.ts.i2.status, 'done');
  ok('真冲突本地优先，非冲突云端改动保留');
})();

(function () {
  /* 3. 删除与修改：本地删除优先；本地修改优先于云端删除 */
  const base = { cycles: [cycle('c1'), cycle('c2')], ts: {}, notes: {} };
  const local = { cycles: [cycle('c2', { name: '本地修改' })], ts: {}, notes: {} };
  const remote = { cycles: [cycle('c1', { name: '云端修改' }), cycle('c2')], ts: {}, notes: {} };
  const m = mergeState(base, local, remote);
  assert.ok(!m.cycles.some(c => c.id === 'c1'));
  assert.ok(m.cycles.some(c => c.id === 'c2' && c.name === '本地修改'));
  ok('本地删除优先；本地修改优先于云端删除');
})();

(function () {
  /* 4. 仅一方改动时直接取改动侧 */
  const base = { cycles: [], ts: {}, notes: { a: { today: 'base' } } };
  const local = { cycles: [], ts: {}, notes: { a: { today: 'local' } } };
  const remote = { cycles: [cycle('cR')], ts: {}, notes: { a: { today: 'base' } } };
  const m = mergeState(base, local, remote);
  assert.strictEqual(m.notes.a.today, 'local');
  assert.ok(m.cycles.some(c => c.id === 'cR'));
  ok('仅一侧改动时正确合并');
})();

(function () {
  /* 5. 无稳定主键数组冲突时本地优先；focus 按 date 合并 */
  const base = { cycles: [cycle('c1', { stacks: [{ name: 'S1' }] })], focus: [{ date: '2026-12-24', phases: [] }] };
  const local = { cycles: [cycle('c1', { stacks: [{ name: 'L' }] })], focus: [{ date: '2026-12-24', phases: [{ ms: 1 }] }] };
  const remote = { cycles: [cycle('c1', { stacks: [{ name: 'R' }] })], focus: [{ date: '2026-12-24', phases: [] }, { date: '2026-12-25', phases: [{ ms: 2 }] }] };
  const m = mergeState(base, local, remote);
  assert.strictEqual(m.cycles[0].stacks[0].name, 'L');
  const f24 = m.focus.find(x => x.date === '2026-12-24');
  assert.deepStrictEqual(f24.phases, [{ ms: 1 }]);
  assert.ok(m.focus.some(x => x.date === '2026-12-25'));
  ok('无主键数组本地优先；按 date 合并 focus 并保留新增日期');
})();

(function () {
  /* 6. deepEqual 与 base 缺字段 */
  assert.strictEqual(deepEqual({ a: 1, b: 2 }, { b: 2, a: 1 }), true);
  const m = mergeState({}, { x: 1 }, { y: 2 });
  assert.deepStrictEqual(m, { x: 1, y: 2 });
  ok('deepEqual 键顺序无关；空 base 合并键');
})();

console.log('\nALL PASS (' + pass + ' groups)');
