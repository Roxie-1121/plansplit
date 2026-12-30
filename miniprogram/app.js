const config = require('./config');
const C = require('./utils/core');
const Cloud = require('./utils/cloud');
const B = require('./utils/badges');
const Merge = require('./utils/merge');
const SYNC_BASE_KEY = 'plansplit.syncBase.v1';
const CONFLICT_KEY = 'plansplit.conflict.v1';

App({
  globalData: { openid: '', login: null, loginError: '', cloudRev: 0, cloudError: '', stateVersion: 0 },
  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 以上的基础库，并在开发者工具里开通云开发');
      this.globalData.loginError = '基础库版本过低，没有 wx.cloud';
      this.ready = Promise.resolve(null);
      return;
    }
    const opt = { traceUser: true };
    if (config.cloudEnv) opt.env = config.cloudEnv;
    wx.cloud.init(opt);
    /* 引擎/状态层每次 saveState 都会回到这里 → 防抖推云端 */
    C.bindOnSave(() => this.onLocalSave());
    this._booted = false;
    this.ready = this.boot();
  },

  async boot() {
    await this.silentLogin();
    await this.loadCloudState();
    this.runMaintenance();
    /* 徽章提示：启动先把历史已获得的章标记为已见，之后新点亮/新获得的章才弹出通知 */
    let badgeChanged = false;
    try { badgeChanged = B.primeSeenBadges(); } catch (e) {}
    this._booted = true;
    this._badgeReady = true;
    if (badgeChanged) C.saveState();
    this.globalData.stateVersion++;
    if (this._dirtyBeforeBoot) { this._dirtyBeforeBoot = false; this.pushState(); }
    this._promptConflictRecovery();
    return this.globalData.login;
  },

  async silentLogin() {
    try {
      const res = await wx.cloud.callFunction({ name: config.apiFunctionName, data: { action: 'login' } });
      const r = res && res.result;
      if (r && r.ok) {
        this.globalData.openid = r.openid;
        this.globalData.login = r;
        return r;
      }
      this.globalData.loginError = (r && r.error) || '登录失败';
      return null;
    } catch (e) {
      this.globalData.loginError = String((e && e.errMsg) || e);
      console.error('[silentLogin]', e);
      return null;
    }
  },

  _readSyncBase() {
    try {
      const raw = wx.getStorageSync(SYNC_BASE_KEY);
      if (typeof raw !== 'string' || !raw) return null;
      const b = JSON.parse(raw);
      if (!b || !b.state || typeof b.rev !== 'number') return null;
      return b;
    } catch (e) { return null; }
  },
  _writeSyncBase(rev, state) {
    try {
      const copy = Merge.clone(state);
      if (!copy) return;
      wx.setStorageSync(SYNC_BASE_KEY, JSON.stringify({ rev: Number(rev) || 0, state: copy }));
    } catch (e) {}
  },
  _rememberConflict(state, reason, base) {
    try {
      if (!state) return;
      const backup = { at: Date.now(), reason: reason || '', state: Merge.clone(state) };
      if (base) backup.base = Merge.clone(base);
      wx.setStorageSync(CONFLICT_KEY, JSON.stringify(backup));
    } catch (e) {}
  },
  /* 最近一次无法自动合并的本地状态副本；供后续恢复入口使用 */
  getConflictBackup() {
    try {
      const raw = wx.getStorageSync(CONFLICT_KEY);
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) { return null; }
  },
  clearConflictBackup() {
    try { wx.removeStorageSync(CONFLICT_KEY); } catch (e) {}
  },
  /* 启动时若存在冲突副本，给用户一次明确的恢复机会 */
  _promptConflictRecovery() {
    if (this._conflictPrompting) return;
    const b = this.getConflictBackup();
    if (!b || !b.state) return;
    this._conflictPrompting = true;
    const self = this;
    wx.showModal({
      title: '恢复本地改动',
      content: b.base
        ? '上次同步冲突时已保留本地改动副本。要按最新云端数据合并恢复吗？'
        : '上次同步冲突时已保留本地改动副本。要恢复副本吗？这会以本地副本覆盖当前云端。',
      confirmText: '恢复',
      cancelText: '暂不',
      success: function (res) {
        if (res && res.confirm) {
          try { Promise.resolve(self.restoreConflictBackup()).catch(function () {}); } catch (e) {}
        }
      },
      complete: function () { self._conflictPrompting = false; }
    });
  },
  /* 手动恢复最近一次冲突副本：有基线时与当前云端三方合并，无基线时以本地副本为准 */
  async restoreConflictBackup() {
    const b = this.getConflictBackup();
    if (!b || !b.state) return { ok: false, error: 'NO_CONFLICT_BACKUP' };
    const backup = Merge.clone(b.state);
    if (!C.healthCheck(backup)) return { ok: false, error: 'BAD_CONFLICT_BACKUP' };
    let g = null;
    try { g = await Cloud.getState(); } catch (e) {}
    if (!g || !g.ok) return { ok: false, error: 'CLOUD_UNAVAILABLE' };
    const rev = Number(g.rev) || 0;
    let next = backup;
    if (b.base) {
      const base = Merge.clone(b.base);
      if (C.healthCheck(base) && g.state && C.healthCheck(g.state)) {
        const merged = Merge.mergeState(base, backup, g.state);
        if (merged && C.healthCheck(merged)) next = merged;
      }
    }
    C.setS(next);
    C.saveStateLocalOnly();
    this.globalData.cloudRev = rev;
    if (g.state && C.healthCheck(g.state)) this._writeSyncBase(rev, g.state);
    await this.pushState();
    if (this.globalData.cloudError) return { ok: false, error: this.globalData.cloudError };
    return { ok: true };
  },

  /* 启动时与云端对齐：有同步基线时做三方合并，本地未同步改动不会直接被云端覆盖 */
  async loadCloudState() {
    let g = null;
    try { g = await Cloud.getState(); } catch (e) { this.globalData.cloudError = String((e && e.errMsg) || e); }
    if (!g) return;
    if (!g.ok) { this.globalData.cloudError = g.error || 'state.get 失败'; return; }
    const rev = Number(g.rev) || 0;
    const local = C.getS();
    const remoteReady = !!(g.state && C.healthCheck(g.state));
    if (remoteReady) {
      let base = this._readSyncBase();
      if (base && base.state) {
        const bc = Merge.clone(base.state);
        if (!C.healthCheck(bc)) base = null;
        else base.state = bc;
      } else {
        base = null;
      }
      if (base) {
        const localChanged = !Merge.deepEqual(local, base.state);
        const remoteChanged = !Merge.deepEqual(g.state, base.state);
        if (!localChanged) {
          C.setS(g.state);
          C.saveStateLocalOnly();
          this.globalData.cloudRev = rev;
          this._writeSyncBase(rev, g.state);
          return;
        }
        if (!remoteChanged) {
          /* 云端没有新变化：保留本地未推送改动，启动后补推 */
          this.globalData.cloudRev = rev;
          this._writeSyncBase(rev, g.state);
          this._dirtyBeforeBoot = true;
          return;
        }
        const merged = Merge.mergeState(base.state, local, g.state);
        if (merged && C.healthCheck(merged)) {
          C.setS(merged);
          C.saveStateLocalOnly();
          this.globalData.cloudRev = rev;
          this._writeSyncBase(rev, g.state);
          this._dirtyBeforeBoot = true;
          return;
        }
        this._rememberConflict(local, 'LOAD_MERGE_FAILED', base);
      }
      /* 无同步基线时的旧保护逻辑：本地计划不会因为云端空/缺当前计划被覆盖 */
      const cloudCycles = g.state.cycles || [];
      const localCycles = (local && local.cycles) || [];
      const localActive = local && local.activeId ? localCycles.find(c => c && c.id === local.activeId && c.status === 'active') : null;
      const cloudHasActive = !!(local && local.activeId && cloudCycles.some(c => c && c.id === local.activeId));
      if (localCycles.length && (!cloudCycles.length || (localActive && !cloudHasActive))) {
        this._dirtyBeforeBoot = true;
        return;
      }
      C.setS(g.state);
      C.saveStateLocalOnly();
      this.globalData.cloudRev = rev;
      this._writeSyncBase(rev, g.state);
      return;
    }
    if (g.state) {
      /* 云端形状不合法：保留本地冲突副本后再归零，避免无痕丢失 */
      this._rememberConflict(local, 'INVALID_CLOUD_STATE');
      C.setS(C.seedState());
      C.saveStateLocalOnly();
      this.globalData.cloudRev = rev;
      this._dirtyBeforeBoot = true;
      try { wx.removeStorageSync(SYNC_BASE_KEY); } catch (e) {}
      return;
    }
    this.globalData.cloudRev = 0;
    const cur = C.getS();
    if (cur && cur.cycles && cur.cycles.length) this._dirtyBeforeBoot = true; /* 首次把本地搬到云上 */
  },

  /* 与 H5 boot() 对齐：到期顺延 / 周期状态 / 过期归档 / 回收站清理 */
  runMaintenance() {
    try {
      C.loadDayOffset();
      C.purgeExpiredTrash();
      C.syncCycleStatus();
      let moved = 0;
      C.activeCycles().forEach(c => { moved += C.normalizeOverdue(c); });
      C.activeCycles().forEach(c => { if (C.D.todayKey() > C.cycleEndKey(c)) C.finishCycle(c, true); });
      if (moved) C.saveState();
    } catch (e) { console.warn('[maintenance]', e); }
  },

  onLocalSave() {
    this._dirtyBeforeBoot = true;
    if (!this._booted) return;
    this.scheduleSave();
    this.checkNewBadges();
  },
  /* 每次本地状态保存后扫描有没有新点亮的徽章（H5 renderView → scanBadges 的等价物） */
  checkNewBadges() {
    if (!this._badgeReady || this._badgeScanning) return;
    this._badgeScanning = true;
    let fresh = [];
    try { fresh = B.scanBadges() || []; } catch (e) { this._badgeScanning = false; return; }
    if (fresh.length) {
      this._badgeQueue = (this._badgeQueue || []).concat(fresh);
      try { C.saveState(); } catch (e) {}
    }
    this._badgeScanning = false;
    if (fresh.length) this.pumpBadges();
  },
  /* 当前页面的 badge-toast 组件依次展示顶部通知（H5 #badgeToast/.bget） */
  pumpBadges() {
    if (this._badgeTimer) return;
    const q = this._badgeQueue || (this._badgeQueue = []);
    if (!q.length) return;
    const item = q[0];
    const tryShow = (attempt) => {
      const ps = getCurrentPages();
      const page = ps[ps.length - 1];
      const comp = page && page.selectComponent ? page.selectComponent('#badgeToast') : null;
      if (!comp) {
        if (attempt < 8) { setTimeout(() => tryShow(attempt + 1), 400); return; }
        q.shift();
        this.pumpBadges();
        return;
      }
      q.shift();
      try { comp.show(item); } catch (e) {}
      this._badgeTimer = setTimeout(() => { this._badgeTimer = null; this.pumpBadges(); }, 3300);
    };
    tryShow(0);
  },
  scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => { this._saveTimer = null; this.pushState(); }, 700);
  },
  async pushState() {
    if (!wx.cloud || !this.globalData.openid) return;
    if (this._pushing) { this._pushAgain = true; return; }
    this._pushing = true;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const sent = Merge.clone(C.getS());
        const res = await Cloud.saveState(sent, this.globalData.cloudRev);
        if (res && res.ok) {
          this.globalData.cloudRev = res.rev;
          this.globalData.cloudError = '';
          this._writeSyncBase(res.rev, sent);
          break;
        }
        if (res && res.error === 'REV_CONFLICT') {
          const g = await Cloud.getState();
          if (!g || !g.ok) {
            this.globalData.cloudError = (g && g.error) || 'state.get 失败';
            break;
          }
          const rev = Number(g.rev) || 0;
          const remoteReady = !!(g.state && C.healthCheck(g.state));
          const localNow = C.getS();
          let merged = null;
          let baseUsed = null;
          if (remoteReady) {
            const base = this._readSyncBase();
            if (base && base.state) {
              baseUsed = base;
              const bc = Merge.clone(base.state);
              if (C.healthCheck(bc)) {
                const candidate = Merge.mergeState(bc, localNow, g.state);
                if (candidate && C.healthCheck(candidate)) merged = candidate;
              }
            }
          }
          if (merged) {
            C.setS(merged);
            C.saveStateLocalOnly();
            this.globalData.cloudRev = rev;
            this.globalData.cloudError = '';
            this.globalData.stateVersion++;
            this._writeSyncBase(rev, g.state);
            if (attempt < 2) continue;
          }
          /* 合并不可用/重试仍冲突：保留本地冲突副本，再决定是否载入云端 */
          this._rememberConflict(localNow, merged ? 'REV_CONFLICT_AFTER_MERGE' : 'REV_CONFLICT', baseUsed);
          if (remoteReady) {
            C.setS(g.state);
            C.saveStateLocalOnly();
            this.globalData.cloudRev = rev;
            this._writeSyncBase(rev, g.state);
            this.globalData.stateVersion++;
            this.globalData.cloudError = '';
            if (wx.showToast) wx.showToast({ title: '云端有更新，本地改动已另存', icon: 'none' });
          } else {
            this.globalData.cloudError = '云端状态不可用';
          }
          this._pushAgain = false;
          break;
        }
        this.globalData.cloudError = (res && (res.error + (res.message ? '：' + res.message : ''))) || 'state.save 失败';
        console.warn('[state.save]', res);
        break;
      }
    } catch (e) {
      this.globalData.cloudError = String((e && e.errMsg) || e);
      console.warn('[state.save] fail', e);
    }
    this._pushing = false;
    if (this._pushAgain) { this._pushAgain = false; this.scheduleSave(); }
  },
  onHide() { if (this._booted) this.pushState(); },
  getLogin() { return this.ready || Promise.resolve(null); },

  /* 仅开发验收用：没有计划时生成一个示例计划（Python · 14 天），方便验证打卡页 */
  devSeedPlan() {
    try {
      const S = C.getS();
      if (!S || (S.cycles && S.cycles.length)) return false;
      const lib = C.LIB.python;
      const selected = lib.stacks.slice(0, 2).map((s, i) => ({ name: s.name, weight: s.weight, color: s.color, templateKey: 'python', stackIndex: i }));
      const totalW = selected.reduce((a, s) => a + s.weight, 0) || 1;
      selected.forEach(s => { s.weight = Math.round(s.weight / totalW * 100); });
      const start = C.D.todayKey();
      const cfg = { selected, goal: '用 Python 写小工具', start, days: 14, restDays: [0], minutes: 30, rhythm: 'serial', target: 14 * 30 * 0.8, depth: 2 };
      const best = C.planCycle(cfg);
      const cyc = {
        id: C.uid('cy'), name: 'Python', goal: cfg.goal, start, days: 14, restDays: [0], restOverride: {},
        minutes: 30, rhythm: 'serial', depth: 2, stacks: selected, items: best.items, schedule: {}, topics: C.buildTopicList(best.items),
        status: 'active', createdAt: C.nowISO()
      };
      best.res.days.forEach(d => { if (d.items.length) cyc.schedule[d.key] = d.items.map(i => i.id); });
      S.cycles.push(cyc);
      S.activeId = cyc.id;
      C.saveState();
      return true;
    } catch (e) { console.warn('[devSeedPlan]', e); return String((e && e.message) || e); }
  },
  /* 仅开发验收用：放一本待读的计划 */
  devSeedWaiting() {
    try {
      const S = C.getS();
      const lib = C.LIB.guitar;
      const selected = lib.stacks.slice(0, 2).map((s, i) => ({ name: s.name, weight: s.weight, color: s.color, templateKey: 'guitar', stackIndex: i }));
      const totalW = selected.reduce((a, s) => a + s.weight, 0) || 1;
      selected.forEach(s => { s.weight = Math.round(s.weight / totalW * 100); });
      const c = {
        id: C.uid('cy'), name: '吉他弹唱', goal: '吉他弹唱', start: C.D.key(C.D.addDays(C.D.today(), 2)),
        days: 21, minutes: 45, restDays: [0], restOverride: {}, rhythm: 'alternate', stacks: selected,
        topics: [], items: [], schedule: {}, status: 'waiting', createdAt: C.nowISO()
      };
      S.cycles.push(c);
      C.saveState();
      return true;
    } catch (e) { return String((e && e.message) || e); }
  },
  /* 仅开发验收用：把当前计划归档（生成报告） */
  devArchiveActive() {
    try {
      const c = C.activeCycle();
      if (!c) return false;
      C.finishCycle(c, false);
      return true;
    } catch (e) { return String((e && e.message) || e); }
  },
  /* 仅开发验收用：把已归档的放进回收站 */
  devTrashArchived() {
    try {
      const S = C.getS();
      const c = (S.cycles || []).find(x => x.status === 'archived');
      if (!c) return false;
      const r = C.deleteCycleToTrash(c.id);
      return r && r.ok ? true : (r && r.msg) || false;
    } catch (e) { return String((e && e.message) || e); }
  },
  devResetAll() { C.resetDemo(); this.scheduleSave(); return true; },
  /* 仅开发验收用：给自动化/控制台取 core 模块（查任务 id、状态） */
  getCore() { return C; }
});
