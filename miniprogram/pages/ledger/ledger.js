const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');
const B = require('../../utils/badges');
const BOOK_COLORS = ['c-cream', 'c-blue', 'c-ink', 'c-sage', 'c-orange', 'c-plum', 'c-teal', 'c-rose']; /* 未归档书最多 8 本，颜色按书架顺序循环且互不重复；归档统一 c-gray */

function bookData(c, idx) {
  const name = String(c.name || '');
  return {
    id: c.id, name: c.name,
    w: c.bookW || (64 + (name.length % 4) * 10),
    h: c.bookH || (236 + ((c.days || 0) % 5) * 16),
    cls: c.status === 'active' ? ' live' : (c.status === 'waiting' ? ' wait' : ''),
    color: U.bookColorClass(null, c),
    archived: c.status === 'archived',
    waiting: c.status === 'waiting'
  };
}
function selectedStacksOf(c) {
  const templateKey = (c.stacks && c.stacks[0] && c.stacks[0].templateKey) || C.resolveTemplate(c.goal, null);
  return (c.stacks || []).map((s, i) => ({
    name: s.name, weight: s.weight, color: s.color,
    templateKey: (s.templateKey || templateKey || '__generic__'), stackIndex: i
  }));
}

Page({
  data: {
    pageLoading: true,
    isEmpty: true, navTop: 0, capsulePad: 12, live: [], done: [], trashCount: 0,
    firstBadges: [], planBadges: [], skillBadges: [], firstOn: 0, firstTotal: 10,
    badgeOpen: false, badgeName: '', badgeState: '', badgeDesc: '', badgeOn: false,
    trashOpen: false, trashList: [],
    confirmOpen: false, confirmTitle: '', confirmText: '', confirmOkText: '确认', confirmCancel: '再想想',
    startOpen: false, swId: '', swName: '', swStart: '', swStartLabel: '', swFit: true,
    swRec: '', swRecLabel: '', swPaused: false, swItems: 0, swActiveDays: 0, swMinutes: 0, swFirstDays: [],
    pickOpen: false, pickLabel: '', pickCells: [], pickMsg: '', pickBad: false, pickOk: false
  },

  onLoad(options) {
    this.setData({ navTop: U.navTop(), capsulePad: U.capsulePad() });
    this._autoStart = options && options.startFor ? decodeURIComponent(options.startFor) : '';
    this._swId = '';
    this._swStart = '';
    this._waitPlan = null;
    this._pick = null;
    this._pickPicked = '';
    this._pickCur = '';
    this.refresh();
  },
  onShow() { this.refresh(); Tour.checkOnShow(this, 'ledger'); },
  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  buildBadges() {
    const col = B.collectGlobal();
    const first = col.first.map(b => ({
      name: b.name, on: b.on, desc: b.desc, state: B.badgeState(b, 'first'),
      date: b.on ? b.date : '', src: B.badgeSrc(b.name, b.on), onFlag: b.on ? '1' : '0'
    }));
    const plan = col.plan.map(b => ({
      name: b.name, n: b.n, on: b.on, desc: b.desc, state: B.badgeState(b, 'plan'),
      src: B.badgeSrc(b.name, b.on), onFlag: b.on ? '1' : '0'
    }));
    const skill = col.skill.map(b => ({
      name: b.name, art: b.art, on: b.on, sub: b.sub, desc: b.desc, state: B.badgeState(b, 'skill'),
      src: B.badgeSrc(b.art || b.name, b.on), onFlag: b.on ? '1' : '0'
    }));
    return {
      firstBadges: first, planBadges: plan, skillBadges: skill,
      firstOn: col.first.filter(b => b.on).length, firstTotal: col.first.length
    };
  },
  paint() {
    const S = C.getS();
    if (!S) return;
    const cycles = S.cycles || [];
    const live = [], archived = [];
    cycles.forEach(c => { if (c.status === 'archived') archived.push(c); else live.push(c); });
    const data = {
      isEmpty: cycles.length === 0,
      live: live.map(bookData),
      done: archived.map(bookData),
      trashCount: (S.trash || []).length
    };
    if (cycles.length) Object.assign(data, this.buildBadges());
    this.setData(data);
    if (this._autoStart) {
      const id = this._autoStart;
      this._autoStart = '';
      const c = C.getCycle(id);
      if (c && c.status === 'waiting') setTimeout(() => this.openStartWaiting(c), 200);
    }
  },
  goWizard() { wx.reLaunch({ url: '/pages/wizard/wizard' }); },
  onBookTap(e) {
    const id = e.currentTarget.dataset.book;
    const c = C.getCycle(id);
    if (!c) return;
    wx.navigateTo({ url: '/pages/journal/journal?cycleId=' + encodeURIComponent(id) });
  },

  /* ---------- 徽章详情 ---------- */
  onBadgeTap(e) {
    const ds = e.currentTarget.dataset;
    this.setData({
      badgeOpen: true, badgeName: ds.name || '徽章', badgeDesc: ds.desc || '',
      badgeState: ds.state || '', badgeOn: ds.on === true || ds.on === '1'
    });
  },
  closeBadge() { this.setData({ badgeOpen: false }); },

  /* ---------- 回收站 ---------- */
  openTrash() {
    const S = C.getS();
    const D = C.D;
    const list = ((S.trash || []).filter(t => t && t.cycle)).map(t => ({
      id: t.id, name: t.name,
      range: D.md(t.cycle.start) + ' – ' + D.md(C.cycleEndKey(t.cycle)),
      daysLeft: C.trashDaysLeft(t)
    }));
    this.setData({ trashOpen: true, trashList: list });
  },
  closeTrash() { this.setData({ trashOpen: false }); },
  onTrashRestore(e) {
    const id = e.currentTarget.dataset.id;
    C.restoreTrashBook(id);
    this.setData({ trashOpen: false });
    this.paint();
    U.toast('已把这本书放回书架（仍为归档只读）');
  },
  onTrashPurge(e) {
    const id = e.currentTarget.dataset.id;
    const t = (this.data.trashList || []).find(x => x.id === id);
    this.openConfirm('彻底删除这本书？', '「' + (t ? t.name : '') + '」删除后不可恢复，手记、贴纸和报告都会一起没掉。', '彻底删除', '再想想', () => {
      C.purgeTrashBook(id);
      this._confirmCb = null;
      this.setData({ confirmOpen: false, trashOpen: false });
      this.paint();
      U.toast('已彻底删除');
    });
  },
  openConfirm(title, text, okText, cancelText, cb) {
    this._confirmCb = cb;
    this.setData({ confirmOpen: true, confirmTitle: title, confirmText: text, confirmOkText: okText || '确认', confirmCancel: cancelText || '再想想' });
  },
  closeConfirm() { this._confirmCb = null; this.setData({ confirmOpen: false }); },
  confirmOk() {
    const cb = this._confirmCb;
    this._confirmCb = null;
    this.setData({ confirmOpen: false });
    if (cb) cb();
  },
  closeSheets() { this.setData({ trashOpen: false, badgeOpen: false, confirmOpen: false }); },
  noop() {},

  /* ---------- 待读计划：开启（H5 openStartWaiting / openStartPicker） ---------- */
  openStartWaiting(c, preStart) {
    const D = C.D;
    const today = D.todayKey();
    let start = (preStart && preStart >= today) ? preStart : D.key(D.addDays(D.today(), 1));
    if (start < today) start = today;
    this._swId = c.id;
    this._swStart = start;
    this._pick = null;
    this.setData({ startOpen: true, pickOpen: false });
    this.renderStartWaiting();
  },
  renderStartWaiting() {
    const c = C.getCycle(this._swId);
    if (!c) return;
    const D = C.D;
    const today = D.todayKey();
    const start = this._swStart;
    const selected = selectedStacksOf(c);
    const fit = C.startFits(c.days, start, c.id);
    const rec = fit ? null : C.findFreeStart(c.days, today, c.id);
    let plan = null;
    if (fit) {
      if (c.paused) {
        const remaining = (c.items || []).filter(i => C.taskOf(i.id).status !== 'done');
        const res = C.pack({ selected: selected, start: start, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm }, remaining);
        plan = { items: remaining, res: res };
      } else {
        plan = C.planCycle({ goal: c.goal, selected: selected, start: start, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm });
      }
    }
    this._waitPlan = plan;
    const firstDays = plan ? (plan.res.days || []).filter(dd => dd.items.length).slice(0, 3).map(dd => ({
      key: dd.key, label: D.md(dd.key) + ' ' + D.weekCN(dd.key), count: dd.items.length, min: dd.used,
      color: C.STACK_COLORS[((dd.items[0] || {}).color)] || '#4E7FB5',
      sub: dd.items.slice(0, 2).map(x => x.title).join(' / ') + (dd.items.length > 2 ? ' …' : '')
    })) : [];
    this.setData({
      swId: c.id, swName: c.name, swStart: start,
      swStartLabel: D.mdCN(start) + ' ' + D.weekCN(start),
      swFit: fit, swRec: rec || '', swRecLabel: rec ? D.mdCN(rec) + ' ' + D.weekCN(rec) : '',
      swPaused: !!c.paused,
      swItems: plan ? plan.items.length : 0,
      swActiveDays: plan ? (plan.res.activeDays || 0) : 0,
      swMinutes: c.minutes, swFirstDays: firstDays
    });
  },
  closeStart() { this.setData({ startOpen: false, pickOpen: false }); },
  onWaitPickStart() {
    const c = C.getCycle(this._swId);
    if (!c) return;
    this.openStartPicker({
      days: c.days, value: this._swStart, excludeId: c.id,
      onPick: (k) => { this._swStart = k; this.renderStartWaiting(); }
    });
  },
  onWaitUseRec() {
    if (!this.data.swRec) return;
    this._swStart = this.data.swRec;
    this.renderStartWaiting();
  },
  onWaitUse() {
    const c = C.getCycle(this._swId);
    if (!c) return;
    const D = C.D;
    const start = this._swStart;
    if (!C.startFits(c.days, start, c.id)) { U.toast('这个日期排不下，换个日子'); return; }
    const S = C.getS();
    if (c.paused) {
      C.resumePlan(c, start);
      S.activeId = c.id;
      C.saveState();
      const remain = (c.items || []).filter(i => C.taskOf(i.id).status !== 'done').length;
      this.setData({ startOpen: false, pickOpen: false });
      wx.reLaunch({ url: '/pages/checkin/checkin', success: () => U.toast('已继续 · ' + D.mdCN(start) + ' 起排未完成的 ' + remain + ' 项') });
      return;
    }
    const plan = this._waitPlan;
    if (!plan) { U.toast('还没排出任务，换个起始日试试'); return; }
    c.items = plan.items;
    c.schedule = {};
    plan.res.days.forEach(dd => { if (dd.items.length) c.schedule[dd.key] = dd.items.map(i => i.id); });
    c.start = start;
    c.topics = C.buildTopicList(plan.items);
    c.status = 'active';
    c.calibrate = plan.round;
    S.activeId = c.id;
    C.saveState();
    this.setData({ startOpen: false, pickOpen: false });
    wx.reLaunch({ url: '/pages/checkin/checkin', success: () => U.toast('「' + c.name + '」已开启，从 ' + D.mdCN(start) + ' 开始') });
  },
  openStartPicker(o) {
    this._pick = { days: o.days, excludeId: o.excludeId || '', onPick: o.onPick };
    const today = C.D.todayKey();
    const curVal = (o.value && o.value >= today) ? o.value : today;
    const rec = C.startFits(o.days, curVal, o.excludeId) ? null : C.findFreeStart(o.days, today, o.excludeId);
    this._pickPicked = rec || curVal;
    this._pickCur = this._pickPicked.slice(0, 7);
    this.setData({ pickOpen: true });
    this.renderPicker();
  },
  renderPicker() {
    const o = this._pick;
    if (!o) return;
    const D = C.D;
    const today = D.todayKey();
    const parts = this._pickCur.split('-').map(Number);
    const y = parts[0], m = parts[1];
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push({ idx: cells.length, blank: true });
    for (let dd = 1; dd <= days; dd++) {
      const key = D.key(new Date(y, m - 1, dd));
      const past = key < today;
      const ok = !past && C.startFits(o.days, key, o.excludeId);
      const cls = past ? 'off' : (ok ? 'ok' : 'no');
      cells.push({ idx: cells.length, blank: false, day: dd, key: key, cls: cls, on: key === this._pickPicked });
    }
    const okNow = this._pickPicked >= today && C.startFits(o.days, this._pickPicked, o.excludeId);
    this.setData({
      pickLabel: y + ' 年 ' + m + ' 月', pickCells: cells,
      pickMsg: okNow ? (D.mdCN(this._pickPicked) + ' 起排得下') : '这个日期放不下，换一天',
      pickBad: !okNow, pickOk: okNow
    });
  },
  onPickMonth(e) {
    const step = Number(e.currentTarget.dataset.pm) || 0;
    const parts = this._pickCur.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1 + step, 1);
    this._pickCur = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
    this.renderPicker();
  },
  onPickDay(e) {
    const k = e.currentTarget.dataset.k;
    const cell = (this.data.pickCells || []).find(x => x.key === k);
    if (!cell || cell.cls === 'off' || cell.cls === 'no') return;
    this._pickPicked = k;
    this.renderPicker();
  },
  closePick() { this._pick = null; this.setData({ pickOpen: false }); },
  onPickOk() {
    const o = this._pick;
    if (!o) return;
    const today = C.D.todayKey();
    if (this._pickPicked < today || !C.startFits(o.days, this._pickPicked, o.excludeId)) return;
    const picked = this._pickPicked;
    const cb = o.onPick;
    this._pick = null;
    this.setData({ pickOpen: false });
    if (cb) cb(picked);
  }
,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
