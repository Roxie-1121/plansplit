const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');
const B = require('../../utils/badges');
const COVER_N = 10;
const COVER_IDX = function coverIndexOf(cyc) {
  if (cyc && cyc.coverIdx != null) return ((cyc.coverIdx % 10) + 10) % 10;
  let h = 0; const s = String((cyc && (cyc.id || cyc.name)) || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h % 10;
};

function seqBadge(n) {
  const arr = ['①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩','⑪','⑫','⑬','⑭','⑮','⑯','⑰','⑱','⑲','⑳'];
  return n <= 20 ? arr[n - 1] : String(n);
}

Page({
  data: {
    pageLoading: true,
    found: true,
    statusBar: 20, navRight: 12,
    cycleName: '', status: 'active', paused: false, hint: '',
    idx: 0, total: 1, pct: '0', pagerText: '', canPrev: false, canNext: false,
    pageType: 'cover', pageZoom: 1,
    coverImg: '', coverName: '', coverStart: '', coil: [0,1,2,3,4,5,6,7,8,9,10,11,12],
    preParams: [], preGoal: '', preTrackLabel: '', trackCells: [],
    day: { key: '', dateLabel: '', weekLabel: '', dayIdx: 0, allDone: false, note: '', hasNote: false, editable: false, tasks: [], badges: [], stickers: [] },
    noteOpen: false, noteKey: '', noteDateLabel: '', noteIsToday: false, noteText: '',
    menuOpen: false, menuTop: 0, menuRight: 0,
    reportOpen: false, reportTitle: '', reportSub: '', reportKpi: [], reportTopics: [], reportBlocks: [], reportWeakN: 0, reportCanDelete: false,
    confirmOpen: false, confirmTitle: '', confirmText: '', confirmOkText: '确认', confirmCancel: '再想想',
    sliderPct: '0', sliderTipOn: false, sliderTipText: '第 1 页',
    draggingSticker: -1
  },

  onLoad(options) {
    this._cid = options && options.cycleId ? decodeURIComponent(options.cycleId) : '';
    this._date = options && options.date ? decodeURIComponent(options.date) : '';
    this._page = options && options.page != null ? Number(options.page) : null;
    this._idx = null;
    this._sDrag = null;
    this._stkDrag = null;
    let statusBar = 20, navRight = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBar = info.statusBarHeight || 20;
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb) navRight = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    this.setData({ statusBar: statusBar, navRight: navRight });
    this.refresh();
  },
  onShow() { if (this._cid !== undefined) this.refresh(); Tour.checkOnShow(this, 'journal'); },
  onUnload() { if (this._fitTimer) clearTimeout(this._fitTimer); },
  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  buildModel() {
    const S = C.getS();
    if (!S) return null;
    const cyc = C.getCycle(this._cid) || C.activeCycle();
    if (!cyc) return null;
    const notes = (S.notes || {})[cyc.id] || {};
    const keys = {};
    Object.keys(cyc.schedule || {}).forEach(k => { keys[k] = 1; });
    Object.keys(notes).forEach(k => { keys[k] = 1; });
    const end = C.cycleEndKey(cyc);
    const fd = B.firstBadgeDates();
    Object.keys(fd).forEach(n => { const bk = fd[n]; if (bk && bk >= cyc.start && bk <= end) keys[bk] = 1; });
    (S.focus || []).forEach(f => { if (f.cycleId === cyc.id && f.date >= cyc.start && f.date <= end) keys[f.date] = 1; });
    const days = [];
    Object.keys(keys).sort().forEach(k => {
      const st = C.dayStats(cyc, k);
      const note = notes[k] || {};
      const badges = B.dayBadgesOf(cyc, k, st);
      if (st.done > 0 || note.note || note.photos || badges.length) days.push({ key: k, st: st, note: note, badges: badges });
    });
    const pages = [{ type: 'cover' }, { type: 'pre' }].concat(days.map(x => ({ type: 'day', d: x })));
    return { cyc: cyc, notes: notes, days: days, pages: pages, S: S };
  },
  paint() {
    const model = this.buildModel();
    if (!model) { this.setData({ found: false }); return; }
    this._model = model;
    const cyc = model.cyc, pages = model.pages, D = C.D;
    if (this._idx === null) {
      let idx = this._page != null ? this._page : 0;
      if (this._date) {
        const di = pages.findIndex(p => p.type === 'day' && p.d.key === this._date);
        if (di >= 0) idx = di;
      }
      this._idx = idx;
    }
    this._idx = C.clamp(this._idx || 0, 0, pages.length - 1);
    const i = this._idx, page = pages[i], total = pages.length;
    const pct = total > 1 ? (i / (total - 1) * 100).toFixed(2) : '0';
    const base = {
      found: true, cycleName: cyc.name, status: cyc.status, paused: !!cyc.paused,
      hint: cyc.status === 'archived' ? '' : '轻触拍立得可轮替图片，每日表情贴纸可拖动',
      idx: i, total: total, pct: pct, pagerText: '第 ' + (i + 1) + ' / ' + total + ' 页',
      canPrev: i > 0, canNext: i < total - 1, pageType: page.type, pageZoom: 1,
      sliderPct: pct, sliderTipText: '第 ' + (i + 1) + ' 页', menuOpen: false, reportOpen: false,
      noteOpen: false, confirmOpen: false, draggingSticker: -1
    };
    if (page.type === 'cover') {
      const ci = COVER_IDX(cyc);
      base.coverImg = '/assets/covers/cover-' + (ci + 1) + '.jpg';
      base.coverName = cyc.name;
      base.coverStart = D.mdCN(cyc.start) + ' 开始';
    } else if (page.type === 'pre') {
      const st = C.cycleDoneStats(cyc);
      const walked = C.clamp(D.daysBetween(cyc.start, D.todayKey()) + 1, 1, cyc.days);
      const topics = (cyc.topics || []).length || new Set((cyc.items || []).map(x => x.topicId)).size;
      base.preParams = [
        { label: '周期长度', value: cyc.days + ' 天' }, { label: '起始日期', value: D.md(cyc.start) + ' 起' },
        { label: '预计每日投入', value: cyc.minutes + ' 分钟' }, { label: '知识栈', value: (cyc.stacks || []).length + ' 个' },
        { label: '知识点', value: topics + ' 个' }, { label: '任务项', value: (cyc.items || []).length + ' 项' },
        { label: '任务完成率', value: st.pct + '%' }, { label: '已走天数', value: walked + ' 天' }
      ];
      base.preGoal = cyc.goal || cyc.name;
      const today = D.todayKey();
      const start = D.date(cyc.start);
      const cells = [];
      for (let n2 = 0; n2 < cyc.days; n2++) {
        const k = D.key(D.addDays(start, n2));
        const s = (cyc.schedule || {})[k] ? C.dayStats(cyc, k) : null;
        if (!s || !s.total || s.done === 0) continue;
        const goalMin = Math.max(1, Number(cyc.minutes) || Number(s.min) || 1);
        const r = s.doneMin / goalMin;
        const h = r <= 0 ? '' : r < 0.5 ? 'h1' : r < 1 ? 'h2' : r <= 1.01 ? 'h3' : 'h4';
        cells.push({ i: n2, cls: h + (k === today ? ' today' : '') });
      }
      base.trackCells = cells;
      base.preTrackLabel = '打卡足迹 · ' + (cells.length ? cells.length + ' 天' : '还没开始');
    } else {
      const dd = page.d, st = dd.st, note = dd.note || {};
      const doneTasks = st.list.filter(x => C.taskOf(x.id).status === 'done').map(x => ({ id: x.id, title: x.title, minutes: x.minutes }));
      const allDone = !!(st.total && st.done >= st.total && !((cyc.deferFrom || {})[dd.key]));
      base.day = {
        key: dd.key, dateLabel: D.mdCN(dd.key), weekLabel: D.weekCN(dd.key),
        dayIdx: D.daysBetween(cyc.start, dd.key) + 1, allDone: allDone,
        note: note.note || '', hasNote: !!note.note, editable: cyc.status === 'active',
        tasks: doneTasks,
        badges: (dd.badges || []).map(nm => ({ name: nm, src: B.badgeSrc(nm, true) })),
        stickers: (note.stickers || []).map((sk, k) => ({
          i: k, e: sk.e, x: +(sk.x * 100).toFixed(2), y: +(sk.y * 100).toFixed(2), r: sk.r || 0,
          ro: cyc.status === 'archived'
        }))
      };
    }
    this.setData(base);
    this.scheduleBookFit();
  },
  scheduleBookFit() {
    if (this._fitTimer) clearTimeout(this._fitTimer);
    this._fitTimer = setTimeout(() => this.fitBook(0), 140);
  },
  fitBook(iter) {
    if (iter >= 4) return;
    wx.createSelectorQuery().select('.jp-book').fields({ size: true, scrollOffset: true }).exec(res => {
      const r = res && res[0];
      if (!r || !r.height || !r.scrollHeight) return;
      const over = r.scrollHeight - r.height;
      if (over <= 1) return;
      const cur = this.data.pageZoom || 1;
      const next = Math.max(0.62, cur * (r.height / r.scrollHeight) * 0.996);
      if (next >= cur - 0.0005) return;
      this.setData({ pageZoom: Number(next.toFixed(4)) }, () => setTimeout(() => this.fitBook(iter + 1), 80));
    });
  },
  onNavBack() {
    const ps = getCurrentPages();
    if (ps.length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/ledger/ledger' });
  },
  go(delta) {
    const model = this._model;
    if (!model) return;
    const next = (this._idx || 0) + delta;
    if (next < 0) { U.toast('已经是封面了'); return; }
    if (next >= model.pages.length) { U.toast('这是最后一页'); return; }
    this._idx = next;
    this.paint();
  },
  onPrev() { this.go(-1); },
  onNext() { this.go(1); },
  onBookStart(e) {
    const t = e.touches && e.touches[0];
    if (t) this._bookSwipe = { x: t.clientX, y: t.clientY };
  },
  onBookEnd(e) {
    const start = this._bookSwipe;
    this._bookSwipe = null;
    if (!start) return;
    if (this._stkDrag) return;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) this.go(dx < 0 ? 1 : -1);
  },
  onSliderStart(e) {
    const t = e.touches && e.touches[0];
    this._sX = t ? t.clientX : 0;
    this._sActive = true;
    wx.createSelectorQuery().select('.jr-slider').boundingClientRect(r => {
      this._sRect = r;
      if (r && this._sActive) this.sliderApply(this._sX);
    }).exec();
  },
  onSliderMove(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    this._sX = t.clientX;
    if (this._sActive && this._sRect) this.sliderApply(t.clientX);
  },
  onSliderEnd() {
    this._sActive = false;
    this.setData({ sliderTipOn: false });
  },
  sliderApply(x) {
    const r = this._sRect;
    if (!r || !r.width) return;
    const p = C.clamp((x - r.left) / r.width, 0, 1);
    const total = this.data.total || 1;
    const i = Math.round(p * (total - 1));
    this.setData({ sliderPct: (p * 100).toFixed(2), sliderTipOn: true, sliderTipText: '第 ' + (i + 1) + ' 页' });
    if (i !== this._idx) {
      this._idx = i;
      this.paint();
      this.setData({ sliderTipOn: true, sliderTipText: '第 ' + (i + 1) + ' 页', sliderPct: (p * 100).toFixed(2) });
    }
  },
  onCoverTap() {
    const model = this._model;
    if (!model) return;
    if (model.cyc.status === 'archived') { U.toast('已归档的手账是只读的'); return; }
    model.cyc.coverIdx = (COVER_IDX(model.cyc) + 1) % COVER_N;
    C.saveState();
    this.paint();
  },

  /* ---------- 手记 ---------- */
  openNote(e) {
    const model = this._model;
    if (!model) return;
    if (model.cyc.status !== 'active') { U.toast('已归档的手账是只读的'); return; }
    const key = e.currentTarget.dataset.jnote || e.currentTarget.dataset.key;
    const note = (model.notes[key] || {});
    this.setData({
      noteOpen: true, noteKey: key, noteText: note.note || '',
      noteDateLabel: C.D.mdCN(key),
      noteIsToday: key === C.D.todayKey()
    });
  },
  closeNote() { this.setData({ noteOpen: false }); },
  onNoteInput(e) {
    let v = String(e.detail.value || '');
    if (v.length > 80) { v = v.slice(0, 80); U.toast('最大范围 80 字'); }
    this.setData({ noteText: v });
  },
  saveNote() {
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc;
    const S = C.getS();
    const key = this.data.noteKey;
    let txt = String(this.data.noteText || '').trim();
    if (txt.length > 80) txt = txt.slice(0, 80);
    S.notes = S.notes || {};
    S.notes[cyc.id] = S.notes[cyc.id] || {};
    S.notes[cyc.id][key] = Object.assign({}, S.notes[cyc.id][key] || {}, { note: txt, at: C.nowISO() });
    if (txt && !S.firstNoteAt) S.firstNoteAt = C.D.todayKey();
    C.saveState();
    this.setData({ noteOpen: false });
    this.paint();
    U.toast(txt ? '手记存好了' : '手记清空了');
  },

  /* ---------- 菜单 / 报告 / 删除 ---------- */
  openMenu() {
    this.setData({ menuOpen: true });
    wx.createSelectorQuery().select('.jr-more').boundingClientRect(r => {
      if (!r) return;
      let winW = 375;
      try { const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); winW = wi.windowWidth; } catch (e) {}
      this.setData({ menuTop: r.bottom + 8, menuRight: Math.max(12, winW - r.right) });
    }).exec();
  },
  closeMenu() { this.setData({ menuOpen: false }); },
  closeSheets() { this.setData({ menuOpen: false, reportOpen: false, confirmOpen: false, noteOpen: false }); },
  noop() {},
  onMenuReport() { this.setData({ menuOpen: false }); this.openReport(); },
  onMenuDelete() {
    this.setData({ menuOpen: false });
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc;
    if (cyc.status !== 'archived') { U.toast('只有归档的手账才能删 · 先终止这个周期'); return; }
    this.openConfirm('删除这本手账？', '「' + cyc.name + '」会放进回收站，7 天内还能恢复。', '删除', '留着', () => {
      const res = C.deleteCycleToTrash(cyc.id);
      if (!res.ok) { U.toast(res.msg || '删不掉'); return; }
      U.toast('已放进回收站，7 天内可恢复');
      setTimeout(() => wx.reLaunch({ url: '/pages/ledger/ledger' }), 350);
    });
  },
  openReport() {
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc, S = C.getS(), D = C.D;
    const st = C.cycleDoneStats(cyc);
    const pct = cyc.report ? cyc.report.pct : st.pct;
    const total = (cyc.items || []).length || (cyc.report ? cyc.report.total : 0);
    const done = cyc.report ? cyc.report.done : st.done;
    const endKey = C.cycleEndKey(cyc);
    const dayKeys = Object.keys(cyc.schedule || {}).filter(k => (cyc.schedule[k] || []).length);
    const fullDays = dayKeys.filter(k => { const s = C.dayStats(cyc, k); return s.total > 0 && s.done === s.total; }).length;
    let longest = 0, run = 0, prevD = null;
    dayKeys.slice().sort().forEach(k => {
      const s = C.dayStats(cyc, k);
      if (s.done > 0) {
        const d = D.date(k);
        run = (prevD && Math.round((d - prevD) / 86400000) === 1) ? run + 1 : 1;
        prevD = d;
        if (run > longest) longest = run;
      } else { run = 0; prevD = null; }
    });
    const doneMin = st.doneMin, totalMin = st.totalMin;
    const foc = B.focusStats(cyc);
    const pages = B.journalPages(cyc).length;
    let stickers = 0;
    const notesBook = (S.notes || {})[cyc.id] || {};
    Object.keys(notesBook).forEach(k => { stickers += ((notesBook[k] || {}).stickers || []).length; });
    let bestKey = null, bestMin = 0;
    dayKeys.forEach(k => { const s = C.dayStats(cyc, k); if (s.doneMin > bestMin) { bestMin = s.doneMin; bestKey = k; } });
    const row = (label, val) => ({ label: label, value: val });
    const topics = (cyc.topics || []).slice(0, 8).map(t => {
      const items = (cyc.items || []).filter(i => i.topicId === t.id);
      const dn = items.filter(i => C.taskOf(i.id).status === 'done');
      return { name: t.name, count: dn.length + ' / ' + items.length + ' 项', pct: items.length ? Math.round(dn.length / items.length * 100) : 0 };
    });
    const blocks = [
      { title: '打卡', rows: [
        row('全程打卡天数', dayKeys.filter(k => C.dayStats(cyc, k).done > 0).length + ' / ' + dayKeys.length + ' 天'),
        row('完成当天全部任务', fullDays + ' 天'),
        row('最长连续打卡', longest + ' 天')
      ] },
      { title: '时间投入', rows: [
        row('计划总投入', totalMin + ' 分钟'),
        row('实际完成', doneMin + ' 分钟（' + (totalMin ? Math.round(doneMin / totalMin * 100) : 0) + '%）'),
        row('专注另算', foc.min + ' 分钟 · ' + foc.seg + ' 段')
      ] },
      { title: '手账', rows: [row('已记', pages + ' 页'), row('贴了贴纸', stickers + ' 张')] }
    ];
    if (bestKey) blocks.push({ title: '最投入的一天', rows: [row(D.mdCN(bestKey) + ' ' + D.weekCN(bestKey), '完成 ' + C.dayStats(cyc, bestKey).done + ' 项 · ' + bestMin + ' 分钟')] });
    const weak = (cyc.items || []).filter(i => C.taskOf(i.id).status !== 'done').length;
    this.setData({
      reportOpen: true, menuOpen: false,
      reportTitle: '周期报告 · ' + cyc.name,
      reportSub: D.md(cyc.start) + ' – ' + D.md(endKey) + ' · 共 ' + cyc.days + ' 天',
      reportKpi: [
        { v: pct + '%', l: '完成率' },
        { v: done + ' / ' + total, l: '完成项' },
        { v: doneMin, l: '投入分钟' },
        { v: dayKeys.length, l: '活跃日' }
      ],
      reportTopics: topics, reportBlocks: blocks, reportWeakN: weak, reportCanDelete: cyc.status === 'archived'
    });
  },
  closeReport() { this.setData({ reportOpen: false }); },
  onDeleteFromReport() {
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc;
    if (cyc.status !== 'archived') return;
    this.openConfirm('删除这本书？', '「' + cyc.name + '」会放进回收站，7 天内还能恢复。', '删除', '留着', () => {
      const res = C.deleteCycleToTrash(cyc.id);
      if (!res.ok) { U.toast(res.msg || '删不掉'); return; }
      this.setData({ reportOpen: false, confirmOpen: false });
      U.toast('已放进回收站，7 天内可恢复');
      setTimeout(() => wx.reLaunch({ url: '/pages/ledger/ledger' }), 350);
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

  /* ---------- 计划动作 ---------- */
  onPause() {
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc;
    this.openConfirm('先暂停这个计划？', '暂停后这本书回到书架上层（待读）。已经做完的、还没做完的任务和所有参数都原样保留，等你想好了再设一个起始日接着排。', '暂停，回书架', '再想想', () => {
      C.pauseCycle(cyc);
      wx.reLaunch({ url: '/pages/ledger/ledger', success: () => U.toast('已暂停 · 回书架上层，随时可以设起始日继续') });
    });
  },
  onStop() {
    const model = this._model;
    if (!model) return;
    const cyc = model.cyc;
    this.openConfirm('终止这个周期？', '终止会立刻生成终结报告，未完成项如实标记为未完成，周期归档到「已完成」并释放一个并行名额。这一步不可撤销。', '终止并归档', '再想想', () => {
      C.finishCycle(cyc, false);
      if (!C.activeCycle()) wx.reLaunch({ url: '/pages/ledger/ledger', success: () => U.toast('已终止并归档，名额释放了') });
      else { this.paint(); U.toast('已终止并归档，名额释放了'); }
    });
  },
  onResume() {
    const model = this._model;
    if (!model) return;
    wx.reLaunch({ url: '/pages/ledger/ledger?startFor=' + encodeURIComponent(model.cyc.id) });
  },
  onRenew() {
    const model = this._model;
    if (!model) return;
    wx.reLaunch({ url: '/pages/wizard/wizard?renew=' + encodeURIComponent(model.cyc.id) });
  },

  /* ---------- 贴纸拖动 ---------- */
  onStkStart(e) {
    const model = this._model;
    if (!model) return;
    if (model.cyc.status === 'archived') return;
    const ds = e.currentTarget.dataset;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const i = Number(ds.stkI);
    const key = ds.stkDay;
    const stk = this.data.day.stickers.find(x => x.i === i);
    if (!stk) return;
    this._stkDrag = { i: i, key: key, sx: t.clientX, sy: t.clientY, dayW: 0, dayH: 0, stkW: 0, stkH: 0, baseX: 0, baseY: 0, ready: false };
    wx.createSelectorQuery().select('.jp-day').boundingClientRect(dayRect => {
      wx.createSelectorQuery().selectAll('.jp-stk').boundingClientRect(rects => {
        const D = this._stkDrag;
        if (!D || !dayRect) return;
        const r = (rects || [])[i];
        D.dayW = dayRect.width; D.dayH = dayRect.height;
        D.stkW = r ? r.width : 0; D.stkH = r ? r.height : 0;
        D.baseX = (stk.x / 100) * dayRect.width;
        D.baseY = (stk.y / 100) * dayRect.height;
        D.ready = true;
      }).exec();
    }).exec();
    this.setData({ draggingSticker: i });
  },
  onStkMove(e) {
    const D = this._stkDrag;
    if (!D || !D.ready) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    let x = C.clamp(D.baseX + (t.clientX - D.sx), 0, Math.max(0, D.dayW - D.stkW));
    let y = C.clamp(D.baseY + (t.clientY - D.sy), 0, Math.max(0, D.dayH - D.stkH));
    const px = +(x / D.dayW * 100).toFixed(2), py = +(y / D.dayH * 100).toFixed(2);
    this.setData({ ['day.stickers[' + D.i + '].x']: px, ['day.stickers[' + D.i + '].y']: py });
  },
  onStkEnd() {
    const D = this._stkDrag;
    if (!D) return;
    this._stkDrag = null;
    this.setData({ draggingSticker: -1 });
    if (!D.ready) return;
    const model = this._model;
    if (!model) return;
    const S = C.getS();
    const book = (S.notes || {})[model.cyc.id] || {};
    const note = book[D.key];
    const stk = this.data.day.stickers.find(x => x.i === D.i);
    if (note && note.stickers && note.stickers[D.i] && stk) {
      note.stickers[D.i].x = stk.x / 100;
      note.stickers[D.i].y = stk.y / 100;
      C.saveState();
    }
  }
,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
