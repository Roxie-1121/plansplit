const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');
const STICKER_BATCH_KEY = 'plansplit.stickerBatch.v1';

Page({
  data: {
    pageLoading: true,
    hasPlan: false, navTop: 0, capsulePad: 12,
    todayLabel: '', dayIdx: 0, days: 0, focusBar: '', focusBarPaused: false,
    tabs: [],
    pepText: '', pepAva: '/assets/ava/ava-main.jpg', pepMood: '',
    doneN: 0, totalN: 0, leftMin: 0, backlog: 0, ringDeg: 0,
    ovRemain: '', groups: [], doneGroup: null,
    multiMode: false, multiCount: 0,
    settleClass: ' off', settleText: '无任务',
    emptyTitle: '还没有进行中的计划', emptyDesc: '', emptyBtns: [],
    settleOpen: false, noteOpen: false,
    settleTitle: '', settleDay: 0, settleDays: 0, settlePep: '', settlePepAva: '', settlePepMood: '',
    settleDone: 0, settleDeferredIn: 0, settleMin: 0, settleNote: '',
    sheetStickers: [],
    noteTitle: '今日手记', noteText: '',
    confirmOpen: false, confirmTitle: '', confirmText: '', confirmOkText: '确认', confirmCancel: '再想想'
  },

  onLoad() { this._multi = []; this._longAt = 0; this.setData({ navTop: U.navTop(), capsulePad: U.capsulePad() }); this.refresh(); },
  onShow() { this.refresh(); Tour.checkOnShow(this, 'checkin'); },

  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },

  paint() {
    const S = C.getS();
    if (!S) return;
    const D = C.D;
    const today = D.todayKey();
    const cyc = C.activeCycle();
    if (!cyc) {
      this._multi = [];
      const emptyTitle = '还没有进行中的计划';
      const emptyDesc = '当前只显示进行中的计划。先新建一个，或到书架开启一个计划再回来。';
      const emptyBtns = [
        { label: '去新建计划', act: 'wizard', cls: 'btn-full', mt: 36 },
        { label: '去书架看看', act: 'ledger', cls: 'btn-ghost', mt: 24 }
      ];
      this.setData({
        hasPlan: false, tabs: [], multiMode: false, multiCount: 0, settleOpen: false, noteOpen: false,
        emptyTitle: emptyTitle, emptyDesc: emptyDesc, emptyBtns: emptyBtns,
        focusBar: '', focusBarPaused: false, todayLabel: '', dayIdx: 0, days: 0, pepText: '', pepMood: ''
      });
      return;
    }

    const dayIdx = C.clamp(D.daysBetween(cyc.start, today) + 1, 1, cyc.days);
    const st = C.dayStats(cyc, today);
    const deferredN = st.list.filter(i => C.taskOf(i.id).status === 'deferred').length;
    if (deferredN > 0 && !S.firstDeferredSeenAt) { S.firstDeferredSeenAt = today; C.saveState(); }
    const dstate = C.dayState(cyc, today);
    const settled = !!(S.notes[cyc.id] && S.notes[cyc.id][today] && S.notes[cyc.id][today].settled);
    const allDone = dstate === 'done';
    const ringDeg = st.total ? Math.round(st.done / st.total * 360) : 0;
    const backlog = st.list.filter(i => C.taskOf(i.id).status !== 'done').reduce((a, i) => {
      const s = C.taskOf(i.id); return a + (s.status === 'deferred' ? i.minutes : 0);
    }, 0);
    const leftMin = st.min - st.doneMin;

    const pepText = C.pickPep(cyc, today, false);
    const pepMoodKey = U.pickMood(pepText);
    const pepAva = U.avatarFor(pepMoodKey);
    const pepMood = pepMoodKey ? 'm-' + pepMoodKey : '';

    const others = C.activeCycles().filter(c => c.id !== cyc.id).slice(0, 1);
    const other = others[0];
    /* 并行标签页：顺序固定按计划加入的先后（S.cycles 顺序），
       切换只改选中态，不再把当前计划排到第一个导致标签移位 */
    const tabCycs = other ? [cyc, other] : [cyc];
    tabCycs.sort((a, b) => S.cycles.indexOf(a) - S.cycles.indexOf(b));
    const tabs = tabCycs.map(c => {
      const isActive = c.id === cyc.id;
      let sub;
      if (isActive) sub = '第 ' + dayIdx + ' 天 / ' + c.days + ' 天 · 今日 ' + st.total + ' 项';
      else sub = '第 ' + C.clamp(D.daysBetween(c.start, today) + 1, 1, c.days) + ' 天 / ' + c.days + ' 天';
      return { id: c.id, name: c.name, sub: sub, active: isActive, color: U.bookColorClass(S.cycles, c) };
    });

    const validMulti = (this._multi || []).filter(id => st.list.some(i => i.id === id));
    this._multi = validMulti;

    const makeTask = (it, done) => {
      const t = C.taskOf(it.id);
      return {
        id: it.id,
        seq: String(it.seq).padStart(2, '0'),
        title: it.title,
        stack: it.stack,
      kindLabel: it.kindLabel || '',
      typeLabel: it.typeLabel || '',
      point: it.point || '',
        topic: it.topic,
        minutes: it.minutes,
        done: done,
        deferred: t.status === 'deferred',
        deferDays: t.deferDays || 1,
        steps: t.steps ? t.steps.length : 0,
        selected: validMulti.indexOf(it.id) >= 0
      };
    };
    const activeList = st.list.filter(i => C.taskOf(i.id).status !== 'done');
    const doneList = st.list.filter(i => C.taskOf(i.id).status === 'done');
    const map = {};
    activeList.forEach(i => { (map[i.stack] = map[i.stack] || []).push(i); });
    const groups = Object.keys(map).map((name, idx) => {
      const list = map[name];
      const first = list[0] || {};
      return {
        stack: name,
        color: C.STACK_COLORS[first.color] || (idx % 2 ? '#E8965A' : '#4E7FB5'),
        count: list.length,
        min: list.reduce((a, i) => a + i.minutes, 0),
        items: list.map(i => makeTask(i, false))
      };
    });
    let doneGroup = null;
    if (doneList.length) {
      doneGroup = {
        stack: '已完成',
        color: '#9BB59E',
        count: doneList.length,
        min: doneList.reduce((a, i) => a + i.minutes, 0),
        items: doneList.map(i => makeTask(i, true))
      };
    }

    let focusBar = '', focusBarPaused = false;
    const af = ((S.focus) || []).find(f => !f.endedAt);
    if (af && af.phases && af.phases[af.cur]) {
      const ph = af.phases[af.cur];
      if (!ph.ended) {
        const now = Date.now();
        const el = Math.max(0, (ph.pausedAt || now) - ph.startAt - (ph.pausedMs || 0));
        const isB = ph.type === 'break';
        const ms = isB ? Math.max(0, (ph.dur || 0) - el) : el;
        const sec = Math.floor(ms / 1000);
        focusBar = (isB ? '休息 ' : '专注 ') + String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
        focusBarPaused = !!ph.pausedAt;
      }
    }
    const settleText = st.total === 0 ? '无任务' : (settled ? '已结算' : '结算');
    const settleOn = st.total > 0 && !settled && st.done * 2 >= st.total;

    this.setData({
      hasPlan: true,
      todayLabel: D.mdCN(today) + ' ' + D.weekCN(today), dayIdx: dayIdx, days: cyc.days,
      tabs: tabs,
      pepText: pepText, pepAva: pepAva, pepMood: pepMood,
      doneN: st.done, totalN: st.total, leftMin: leftMin, backlog: backlog,
      ringDeg: ringDeg,
      ovRemain: allDone ? '全部处理完' : '还剩 ' + (st.total - st.done) + ' 项',
      groups: groups, doneGroup: doneGroup,
      multiMode: validMulti.length > 0, multiCount: validMulti.length,
      settleText: settleText, settleClass: settleOn ? '' : ' off',
      focusBar: focusBar, focusBarPaused: focusBarPaused,
      emptyTitle: '', emptyDesc: '', emptyBtns: [],
      settleOpen: false, noteOpen: false, confirmOpen: false
    });
  },

  /* ---------- 打卡 ---------- */
  onCheckTap(e) {
    const id = e.currentTarget.dataset.id;
    const cyc = C.activeCycle();
    if (!cyc) return;
    if (this._multi.length) { this.toggleMulti(id); return; }
    const st = C.taskOf(id);
    if (st.status === 'done') {
      this.openConfirm('撤销这次打卡？', '撤销后这条任务回到待完成。', '撤销', '不了', () => {
        C.undoItem(cyc, id);
        this.paint();
        U.toast('已撤销，任务回到待完成');
      });
      return;
    }
    C.completeItem(cyc, id);
    this.paint();
    U.toast('完成 · ' + ((C.itemById(cyc, id) || {}).minutes || 0) + ' 分钟进账');
  },
  onTaskLong(e) {
    const id = e.currentTarget.dataset.id;
    this._longAt = Date.now();
    this.toggleMulti(id, true);
  },
  onTaskTap(e) {
    if (Date.now() - (this._longAt || 0) < 700) return;
    const id = e.currentTarget.dataset.id;
    if (this._multi.length) { this.toggleMulti(id); return; }
    wx.navigateTo({ url: '/pages/task/task?id=' + encodeURIComponent(id) });
  },
  toggleMulti(id, silent) {
    const i = this._multi.indexOf(id);
    if (i >= 0) this._multi.splice(i, 1); else this._multi.push(id);
    this.paint();
    if (!silent && this._multi.length) U.toast('已选中 ' + this._multi.length + ' 项');
  },
  onMultiAct(e) {
    const act = e.currentTarget.dataset.act;
    const cyc = C.activeCycle();
    if (!cyc) return;
    const ids = this._multi.slice();
    if (act === 'cancel') { this._multi = []; this.paint(); return; }
    if (!ids.length) return;
    const today = C.D.todayKey();
    if (act === 'defer') {
      if (C.deferWouldOverflow(cyc, ids)) { U.toast('再顺延积压就要超过 200 分钟了，先做掉几条'); return; }
      let over = false, day = null;
      ids.forEach(id => { const r = C.deferItem(cyc, id, today); over = over || r.over; day = r.key; });
      this._multi = [];
      C.saveState();
      this.paint();
      U.toast(ids.length + ' 项已顺延到 ' + C.D.md(day) + (over ? '（那天会超一点，自己看着办）' : ''));
      return;
    }
    if (act === 'done') {
      ids.forEach(id => C.completeItem(cyc, id));
      this._multi = [];
      C.saveState();
      this.paint();
      U.toast('已把 ' + ids.length + ' 项记为完成');
    }
  },

  /* ---------- 切换计划 / 空态按钮 ---------- */
  onSwitchPlan(e) {
    const id = e.currentTarget.dataset.id;
    const cyc = C.getCycle(id);
    if (!cyc) return;
    if (cyc.status === 'waiting') { U.toast('「' + cyc.name + '」还没开启，先去书架开启它'); return; }
    const S = C.getS();
    S.activeId = id;
    C.saveState();
    this.paint();
  },
  onEmptyBtn(e) {
    const act = e.currentTarget.dataset.act;
    if (act === 'startwait') {
      wx.reLaunch({ url: '/pages/ledger/ledger?startFor=' + encodeURIComponent(e.currentTarget.dataset.id) });
      return;
    }
    this.goAct(act);
  },
  goAct(act) {
    if (act === 'wizard') wx.reLaunch({ url: '/pages/wizard/wizard' });
    else if (act === 'ledger' || act === 'resume') wx.reLaunch({ url: '/pages/ledger/ledger' });
  },

  /* ---------- 结算 / 手记 / 贴纸 ---------- */
  onSettleTap() {
    const cyc = C.activeCycle();
    if (!cyc) return;
    const today = C.D.todayKey();
    const st = C.dayStats(cyc, today);
    if (st.total === 0) { U.toast('今天没有任务'); return; }
    const S = C.getS();
    const settledNow = !!(S.notes[cyc.id] && S.notes[cyc.id][today] && S.notes[cyc.id][today].settled);
    if (settledNow) { wx.navigateTo({ url: '/pages/journal/journal?cycleId=' + encodeURIComponent(cyc.id) + '&date=' + C.D.todayKey() }); return; }
    if (st.done >= st.total) { this.openSettle(); return; }
    if (st.done * 2 < st.total) { U.toast('完成一半就能结算，剩下的可顺延到明天'); return; }
    const rest = st.list.filter(i => C.taskOf(i.id).status !== 'done');
    const restMin = rest.reduce((a, i) => a + i.minutes, 0);
    if (C.deferWouldOverflow(cyc, rest.map(i => i.id))) {
      U.toast('剩下的顺延后积压会超过 200 分钟，不能再顺延了——先做掉或删掉几条');
      return;
    }
    this.openConfirm('还剩 ' + rest.length + ' 项 · 顺延到明天？', '结算后这 ' + rest.length + ' 项（' + restMin + ' 分钟）会顺延到下一个活跃日，当天进度按已完成的算。', '顺延并结算', '再想想', () => {
      rest.forEach(i => C.deferItem(cyc, i.id, today));
      C.saveState();
      this.openSettle(rest.length);
    });
  },
  openSettle(movedN) {
    const cyc = C.activeCycle();
    if (!cyc) { U.toast('现在没有进行中的计划，去书架挑一本继续'); return; }
    const today = C.D.todayKey();
    const st = C.dayStats(cyc, today);
    const dayIdx = C.clamp(C.D.daysBetween(cyc.start, today) + 1, 1, cyc.days);
    const S = C.getS();
    const deferredIn = st.list.filter(i => C.taskOf(i.id).status === 'deferred').length;
    const prev = (S.notes[cyc.id] && S.notes[cyc.id][today]) || {};
    const line = C.pickPep(cyc, today, true, movedN ? { moved: movedN } : null);
    const picked = (prev.stickers || []).map(x => x.e).slice(0, 3);
    let batchIdx = C.stickerBatchIndexForDate(today);
    try {
      const savedBatch = wx.getStorageSync(STICKER_BATCH_KEY);
      if (savedBatch && savedBatch.day === today && typeof savedBatch.idx === 'number') {
        const n = C.STICKER_BATCHES.length;
        batchIdx = ((savedBatch.idx % n) + n) % n;
      }
    } catch (e) {}
    this._stickerBatchIdx = batchIdx;
    const settleMoodKey = U.pickMood(line || '');
    this.setData({
      settleOpen: true, noteOpen: false,
      settleTitle: C.D.mdCN(today), settleDay: dayIdx, settleDays: cyc.days,
      settlePep: line || '', settlePepAva: U.avatarFor(settleMoodKey), settlePepMood: settleMoodKey ? 'm-' + settleMoodKey : '',
      settleDone: st.done, settleDeferredIn: deferredIn, settleMin: st.doneMin,
      settleNote: prev.note || '',
      sheetStickers: C.STICKER_BATCHES[batchIdx].map(e => ({ e: e, on: picked.indexOf(e) >= 0 }))
    });
  },
  closeSheets() { this.setData({ settleOpen: false, noteOpen: false }); },
  noop() {},
  onSettleNoteInput(e) { this.setData({ settleNote: e.detail.value }); },
  onStickerTap(e) {
    const em = e.currentTarget.dataset.e;
    const list = this.data.sheetStickers.map(x => ({ e: x.e, on: x.on }));
    const item = list.find(x => x.e === em);
    if (!item) return;
    if (!item.on) {
      const picked = list.filter(x => x.on).length;
      if (picked >= 3) { U.toast('最多贴 3 个'); return; }
      item.on = true;
    } else item.on = false;
    this.setData({ sheetStickers: list });
  },
  onStickerShuffle() {
    const today = C.D.todayKey();
    const n = C.STICKER_BATCHES.length;
    let idx = typeof this._stickerBatchIdx === 'number' ? this._stickerBatchIdx : C.stickerBatchIndexForDate(today);
    idx = ((idx + 1) % n + n) % n;
    this._stickerBatchIdx = idx;
    try { wx.setStorageSync(STICKER_BATCH_KEY, { day: today, idx: idx }); } catch (e) {}
    const picked = this.data.sheetStickers.filter(x => x.on).map(x => x.e);
    this.setData({ sheetStickers: C.STICKER_BATCHES[idx].map(e => ({ e: e, on: picked.indexOf(e) >= 0 })) });
  },
  saveSettle() {
    const cyc = C.activeCycle();
    if (!cyc) return;
    const S = C.getS();
    const today = C.D.todayKey();
    const st = C.dayStats(cyc, today);
    let txt = String(this.data.settleNote || '').trim();
    if (txt.length > 80) txt = txt.slice(0, 80);
    S.notes = S.notes || {};
    S.notes[cyc.id] = S.notes[cyc.id] || {};
    const prev = S.notes[cyc.id][today] || {};
    const merged = Object.assign({}, prev, {
      note: txt || prev.note || '', photos: 0, settled: true, done: st.done, minutes: st.doneMin
    });
    const picked = this.data.sheetStickers.filter(x => x.on).map(x => x.e).slice(0, 3);
    const oldStk = merged.stickers || [];
    if (picked.length) {
      const keep = {};
      oldStk.forEach(s => { if (picked.indexOf(s.e) >= 0) keep[s.e] = s; });
      const slots = C.STICKER_SLOTS.slice().sort(() => Math.random() - 0.5);
      merged.stickers = picked.map((em, i) => {
        const o = keep[em];
        return o ? o : { e: em, x: slots[i].x, y: slots[i].y, r: Math.round(Math.random() * 14 - 7) };
      });
    } else merged.stickers = [];
    S.notes[cyc.id][today] = merged;
    if (merged.note && !S.firstNoteAt) S.firstNoteAt = today;
    st.list.forEach(i => { const s = C.taskOf(i.id); if (s.status === 'done') s.settled = true; });
    C.saveState();
    this.paint();
    U.toast('结算已保存 · 今天这一页进手账了');
  },

  /* ---------- 每日手记 ---------- */
  openNote() {
    const cyc = C.activeCycle();
    if (!cyc) return;
    const S = C.getS();
    const today = C.D.todayKey();
    const prev = (S.notes[cyc.id] && S.notes[cyc.id][today]) || {};
    this.setData({ noteOpen: true, settleOpen: false, noteTitle: '今日手记', noteText: prev.note || '' });
  },
  onNoteInput(e) { this.setData({ noteText: e.detail.value }); },
  saveNote() {
    const cyc = C.activeCycle();
    if (!cyc) return;
    const S = C.getS();
    const today = C.D.todayKey();
    let txt = String(this.data.noteText || '').trim();
    if (txt.length > 80) txt = txt.slice(0, 80);
    S.notes = S.notes || {};
    S.notes[cyc.id] = S.notes[cyc.id] || {};
    S.notes[cyc.id][today] = Object.assign({}, S.notes[cyc.id][today] || {}, { note: txt, at: C.nowISO() });
    if (txt && !S.firstNoteAt) S.firstNoteAt = today;
    C.saveState();
    this.paint();
    U.toast(txt ? '手记存好了' : '手记清空了');
  },
  /* H5 的 openFocusConfig 是叠在当前页上的底部弹层：用 focus-sheet 组件，让背景就是原页面 */
  onFocusTap() {
    const c = this.selectComponent('#focusSheet');
    if (c) c.open(''); else this.goFocus();
  },
  onFocusBar() { this.goFocus(); },
  onFocusRunner() { this.goFocus(); },
  onFocusBegin() { this.goFocus(); },
  onFocusSummary(f) {
    const c = this.selectComponent('#focusSheet');
    if (c) c.showSummary(f);
  },
  goFocus() {
    wx.navigateTo({
      url: '/pages/focus/focus',
      events: { focusSummary: (f) => { this.onFocusSummary(f); } }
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
  }
,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
