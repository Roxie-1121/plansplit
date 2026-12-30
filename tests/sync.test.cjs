/* Node 集成测试：小程序同步（内存云函数 + 内存本地存储） */
const assert = require('assert');
const clone = function (v) { return JSON.parse(JSON.stringify(v)); };

const store = {};
const cloud = { rev: 0, state: null, toasts: [], modals: [], modalChoice: 'cancel' };
global.wx = {
  getStorageSync: function (k) { return store[k] === undefined ? '' : clone(store[k]); },
  setStorageSync: function (k, v) { store[k] = clone(v); },
  removeStorageSync: function (k) { delete store[k]; },
  showToast: function (o) { cloud.toasts.push(o && o.title); },
  showModal: function (o) {
    cloud.modals.push(o || {});
    if (o && o.success && cloud.modalChoice === 'confirm') o.success({ confirm: true, cancel: false });
    if (o && o.complete) o.complete();
  },
  cloud: {
    callFunction: async function (opts) {
      const d = opts && opts.data || {};
      if (d.action === 'state.get') return { result: { ok: true, rev: cloud.rev, state: cloud.state ? clone(cloud.state) : null, updatedAt: 0, schemaVersion: 1 } };
      if (d.action === 'state.save') {
        if (Number(d.rev) !== cloud.rev) return { result: { ok: false, error: 'REV_CONFLICT', rev: cloud.rev } };
        cloud.rev += 1;
        cloud.state = clone(d.state);
        return { result: { ok: true, rev: cloud.rev, updatedAt: Date.now(), size: 0 } };
      }
      return { result: { ok: false, error: 'UNKNOWN_ACTION' } };
    }
  }
};
let appConfig = null;
global.App = function (cfg) { appConfig = cfg; };
const C = require('../miniprogram/utils/core');
require('../miniprogram/app.js');
const Merge = require('../miniprogram/utils/merge');
let pass = 0;
function ok(name) { pass++; console.log('PASS ' + name); }

function makeApp() {
  const app = Object.assign({}, appConfig);
  app.globalData = { openid: 'oTest', cloudRev: 0, cloudError: '', stateVersion: 0 };
  app._booted = true;
  return app;
}
function item(id, title) { return { id: id, title: title, minutes: 30, topic: '知识点', stack: '知识栈', order: 1 }; }
function cycle(id, name) {
  return { id: id, name: name, goal: name, status: 'active', start: '2026-12-20', days: 10, minutes: 60, restDays: [], restOverride: {},
    stacks: [], items: [item(id + '-i1', '任务')], schedule: {}, topics: [], bookColor: 'c-cream', bookW: 64, bookH: 236 };
}
function stateWith(label) {
  const s = { cycles: [cycle('c1', label)], activeId: 'c1', ts: {}, notes: {}, focus: [], trash: [], seenBadges: {}, tour: {} };
  C.healthCheck(s);
  return s;
}
function resetStore() {
  Object.keys(store).forEach(function (k) { delete store[k]; });
  cloud.rev = 0; cloud.state = null; cloud.toasts = []; cloud.modals = []; cloud.modalChoice = 'cancel';
}
function localSet(s) { C.setS(s); C.saveStateLocalOnly(); }

(async function () {
  /* 1. 启动：本地/云端各改不同内容 → 三方合并并标记补推 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    const local = clone(base); local.cycles.push(cycle('cLocal', '本地')); localSet(local);
    const remote = clone(base); remote.cycles.push(cycle('cRemote', '云端'));
    cloud.rev = 2; cloud.state = clone(remote);
    app._writeSyncBase(1, base);
    await app.loadCloudState();
    const s = C.getS();
    assert.ok(s.cycles.some(c => c.id === 'cLocal'));
    assert.ok(s.cycles.some(c => c.id === 'cRemote'));
    assert.strictEqual(app._dirtyBeforeBoot, true);
    assert.strictEqual(app.globalData.cloudRev, 2);
    ok('启动合并：本地/云端新增计划同时保留，并标记补推');
  }
  /* 2. 启动：云端有更新、本地未变 → 直接载入云端并持久化 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    localSet(clone(base));
    const remote = clone(base); remote.cycles.push(cycle('cRemote', '云端'));
    cloud.rev = 2; cloud.state = clone(remote);
    app._writeSyncBase(1, base);
    await app.loadCloudState();
    assert.ok(C.getS().cycles.some(c => c.id === 'cRemote'));
    assert.strictEqual(app._dirtyBeforeBoot, undefined);
    const saved = JSON.parse(store[C.STORE_KEY]);
    assert.ok(saved.cycles.some(c => c.id === 'cRemote'));
    ok('启动载入云端后同步写入本地，避免下次被旧本地覆盖');
  }
  /* 3. 启动：本地有未推送改动、云端无新变化 → 保留本地并补推 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    const local = clone(base); local.cycles.push(cycle('cLocal', '本地')); localSet(local);
    cloud.rev = 1; cloud.state = clone(base);
    app._writeSyncBase(1, base);
    await app.loadCloudState();
    assert.ok(C.getS().cycles.some(c => c.id === 'cLocal'));
    assert.strictEqual(app._dirtyBeforeBoot, true);
    assert.strictEqual(app.globalData.cloudRev, 1);
    ok('启动保留本地未推送改动并等待补推');
  }
  /* 4. 推送遇到 REV_CONFLICT：自动三方合并、带新 rev 重试成功 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    const local = clone(base); local.cycles.push(cycle('cLocal', '本地')); localSet(local);
    const remote = clone(base); remote.cycles.push(cycle('cRemote', '云端'));
    cloud.rev = 2; cloud.state = clone(remote);
    app.globalData.cloudRev = 1;
    app._writeSyncBase(1, base);
    await app.pushState();
    assert.ok(cloud.state.cycles.some(c => c.id === 'cLocal'));
    assert.ok(cloud.state.cycles.some(c => c.id === 'cRemote'));
    assert.strictEqual(cloud.rev, 3);
    assert.strictEqual(app.globalData.cloudRev, 3);
    assert.ok(C.getS().cycles.some(c => c.id === 'cLocal') && C.getS().cycles.some(c => c.id === 'cRemote'));
    ok('推送冲突自动合并后重试成功');
  }
  /* 5. 推送冲突但无合并基线：保留冲突副本并载入云端（不静默丢失） */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    const local = clone(base); local.cycles.push(cycle('cLocal', '本地')); localSet(local);
    const remote = clone(base); remote.cycles.push(cycle('cRemote', '云端'));
    cloud.rev = 2; cloud.state = clone(remote);
    app.globalData.cloudRev = 1;
    try { wx.removeStorageSync('plansplit.syncBase.v1'); } catch (e) {}
    await app.pushState();
    const backup = app.getConflictBackup();
    assert.ok(backup && backup.state && backup.state.cycles.some(c => c.id === 'cLocal'));
    assert.ok(C.getS().cycles.some(c => c.id === 'cRemote') && !C.getS().cycles.some(c => c.id === 'cLocal'));
    assert.ok(cloud.toasts.some(t => String(t).indexOf('另存') >= 0));
    assert.strictEqual(cloud.rev, 2);
    ok('无基线冲突：保留本地冲突副本、载入云端并提示');
  }

  /* 6. 冲突副本恢复（有基线）：与当前云端三方合并后重新推送 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    const backup = clone(base); backup.cycles.push(cycle('cLocal', '本地'));
    const remote = clone(base); remote.cycles.push(cycle('cRemote', '云端'));
    wx.setStorageSync('plansplit.conflict.v1', JSON.stringify({ at: Date.now(), reason: 'TEST', state: backup, base: base }));
    cloud.rev = 2; cloud.state = clone(remote);
    app.globalData.cloudRev = 2;
    const rr = await app.restoreConflictBackup();
    assert.strictEqual(rr.ok, true);
    assert.ok(cloud.state.cycles.some(c => c.id === 'cLocal'));
    assert.ok(cloud.state.cycles.some(c => c.id === 'cRemote'));
    assert.strictEqual(cloud.rev, 3);
    ok('冲突副本恢复：用备份+基线+当前云端三方合并并重推');
  }
  /* 7. 没有副本时给出明确错误 */
  {
    resetStore();
    const app = makeApp();
    const rr = await app.restoreConflictBackup();
    assert.strictEqual(rr.ok, false); assert.strictEqual(rr.error, 'NO_CONFLICT_BACKUP');
    ok('无冲突副本时恢复返回错误，不误改数据');
  }
  /* 8. 启动恢复提示：存在冲突副本时弹出明确恢复确认 */
  {
    resetStore();
    const app = makeApp();
    const base = stateWith('base');
    wx.setStorageSync('plansplit.conflict.v1', JSON.stringify({ at: Date.now(), reason: 'TEST', state: base, base: base }));
    app._promptConflictRecovery();
    assert.strictEqual(cloud.modals.length, 1);
    assert.ok(String(cloud.modals[0].title).indexOf('恢复') >= 0);
    assert.ok(String(cloud.modals[0].content).indexOf('合并恢复') >= 0);
    ok('存在冲突副本时启动恢复提示正确弹出');
  }
  console.log('\nALL PASS (' + pass + ' groups)');
})().catch(function (e) { console.error('FAIL', e); process.exit(1); });
