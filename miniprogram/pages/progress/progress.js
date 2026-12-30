const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');
const B = require('../../utils/badges');

/* 投入曲线：按当前统计范围，累计实际完成分钟 vs 计划累计分钟（H5 同口径） */
function buildCumulativeChart(cyc, items, from, to) {
  const D = C.D;
  const endAll = C.cycleEndKey(cyc);
  const cFrom = from > cyc.start ? from : cyc.start;
  const cTo = to < endAll ? to : endAll;
  const dates = [];
  if (cFrom <= cTo) {
    let d = D.date(cFrom);
    while (D.key(d) <= cTo) { dates.push(D.key(d)); d = D.addDays(d, 1); }
  }
  const actualByDay = {};
  items.forEach(it => {
    const st = C.taskOf(it.id);
    if (!st || st.status !== 'done') return;
    let k = '';
    if (st.doneAt) {
      const dt = new Date(st.doneAt);
      if (!isNaN(dt.getTime())) { const kk = D.key(dt); if (kk >= cFrom && kk <= cTo) k = kk; }
    }
    if (!k) { const kk = C.itemDay(cyc, it.id); if (kk && kk >= cFrom && kk <= cTo) k = kk; }
    if (k) actualByDay[k] = (actualByDay[k] || 0) + (Number(it.minutes) || 0);
  });
  let act = 0, plan = 0;
  const series = dates.map(k => {
    act += actualByDay[k] || 0;
    if ((cyc.schedule[k] || []).length && !C.isRest(cyc, k)) plan += Number(cyc.minutes) || 0;
    return { key: k, actual: act, plan: plan };
  });
  const out = { actualTotal: act, planTotal: plan, empty: !series.length, labels: [], actSegs: [], planSegs: [], dot: null, baseTop: 0, today: null };
  if (!series.length) return out;
  const W = 380, H = 124, PL = 9, PR = 9, PT = 10, PB = 26;
  const max = Math.max(plan, act, 1);
  const n = series.length;
  const px = i => PL + (n > 1 ? (W - PL - PR) * i / (n - 1) : (W - PL - PR) / 2);
  const py = v => H - PB - (H - PT - PB) * (v / max);
  const segsFor = (key, prefix) => {
    const arr = [];
    for (let i = 0; i < n - 1; i++) {
      const x1 = px(i), y1 = py(series[i][key]), x2 = px(i + 1), y2 = py(series[i + 1][key]);
      const dx = x2 - x1, dy = y2 - y1;
      arr.push({ id: prefix + i, left: +x1.toFixed(1), top: +y1.toFixed(1), width: +Math.sqrt(dx * dx + dy * dy).toFixed(1), deg: +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1) });
    }
    return arr;
  };
  out.actSegs = segsFor('actual', 'a');
  out.planSegs = segsFor('plan', 'p');
  const idxs = n === 1 ? [0] : (n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1]);
  out.labels = idxs.map(i => D.md(series[i].key));
  out.dot = { left: +(px(n - 1) - 4).toFixed(1), top: +(py(series[n - 1].actual) - 4).toFixed(1) };
  out.baseTop = H - PB;
  const todayKey = C.D.todayKey();
  const todayIdx = series.findIndex(function (s) { return s.key === todayKey; });
  if (todayIdx >= 0) {
    out.today = { left: +px(todayIdx).toFixed(1), top: 0, height: out.baseTop, labelTop: out.baseTop + 2 };
  }
  return out;
}

Page({
  data: {
    pageLoading: true,
    hasPlan: true, navTop: 0, capsulePad: 12,
    emptyTitle: '还没有可以看的数据', emptyDesc: '', emptyBtns: [],
    dayIdx: 0, days: 0, tabs: [], dim: 'month',
    shownPct: 0, shownDone: 0, shownTotal: 0, scopeLabel: '本周期', activeN: 0, avg: '0', battW: 2,
    chart: { actualTotal: 0, planTotal: 0, empty: true, labels: [], actSegs: [], planSegs: [], dot: null, baseTop: 0, today: null },
    timeNum: 0, timeUnit: '分钟', focusLine: '',
    refHas: false, refNum: '', refUnit: '', refNoun: '', refLabel: '', refPlain: '',
    heatMonthLabel: '', calCells: [],
    cycleName: '', journalCount: 0,
    planBadges: [], collectCount: 0,
    daySheetOpen: false, dayTitle: '', dayRest: false, dayTotal: 0, dayList: [], daySum: '',
    badgeOpen: false, badgeName: '', badgeState: '', badgeDesc: '', badgeOn: false,
    dragActive: false, dragKey: '', ghostX: 0, ghostY: 0, hiKey: '', noKey: ''
  },
  onLoad() {
    this.setData({ navTop: U.navTop(), capsulePad: U.capsulePad() });
    this._dim = 'month';
    this._heatMonth = '';
    this._drag = null;
    this._rects = [];
    this.refresh();
  },
  onShow() { this.refresh(); Tour.checkOnShow(this, 'progress'); },
  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  monthStr(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); },
  buildCells(cyc, ym) {
    const D = C.D;
    const parts = ym.split('-').map(Number);
    const hy = parts[0], hm = parts[1];
    const first = new Date(hy, hm - 1, 1);
    const days = new Date(hy, hm, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const end = C.cycleEndKey(cyc);
    const today = D.todayKey();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push({ idx: cells.length, blank: true });
    for (let d = 1; d <= days; d++) {
      const key = D.key(new Date(hy, hm - 1, d));
      const inside = key >= cyc.start && key <= end;
      const cell = { idx: cells.length, blank: false, day: d, key: key, cls: '', mode: 'off0', today: false };
      if (!inside) { cell.mode = 'off0'; cell.cls = 'off0'; cells.push(cell); continue; }
      cell.today = key === today;
      if (C.isRest(cyc, key)) { cell.mode = 'rest'; cell.cls = 'rest'; cells.push(cell); continue; }
      const st = C.dayStats(cyc, key);
      if (!st.total) { cell.mode = 'empty'; cells.push(cell); continue; }
      cell.mode = 'active';
      const goalMin = Math.max(1, Number(cyc.minutes) || Number(st.min) || 1);
      const r = st.doneMin / goalMin;
      cell.cls = r <= 0 ? '' : r < 0.5 ? 'h1' : r < 1 ? 'h2' : r <= 1.01 ? 'h3' : 'h4';
      cells.push(cell);
    }
    return cells;
  },
  paint() {
    const S = C.getS();
    if (!S) return;
    const D = C.D;
    const today = D.todayKey();
    const cyc = C.activeCycle();
    if (!cyc) {
      const title = '还没有可以看的数据';
      const desc = '当前只统计进行中的计划。启用一个计划并打卡，进度就会自己长出来。';
      const btns = [
        { label: '去新建计划', act: 'wizard', cls: 'btn-full', mt: 36 },
        { label: '去书架看看', act: 'ledger', cls: 'btn-ghost', mt: 24 }
      ];
      this.setData({ hasPlan: false, emptyTitle: title, emptyDesc: desc, emptyBtns: btns, tabs: [], daySheetOpen: false, badgeOpen: false, dragActive: false });
      return;
    }
    const dim = this._dim || 'month';
    let from = cyc.start, to = D.key(D.addDays(D.date(cyc.start), cyc.days - 1));
    if (dim === 'week') {
      const woff = (D.date(today).getDay() + 6) % 7;
      const mon = D.addDays(D.date(today), -woff);
      from = D.key(mon); to = D.key(D.addDays(mon, 6));
    }
    if (dim === 'month') {
      const dt = D.date(today);
      from = D.key(new Date(dt.getFullYear(), dt.getMonth(), 1));
      to = D.key(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
    }
    const items = cyc.items || [];
    const scope = items.filter(i => { const k = C.itemDay(cyc, i.id); return k && k >= from && k <= to; });
    const doneN = scope.filter(i => C.taskOf(i.id).status === 'done').length;
    const totalN = scope.length || 1;
    const pct = Math.round(doneN / totalN * 100);
    const full = C.cycleDoneStats(cyc);
    const shownPct = dim === 'all' ? full.pct : pct;
    const shownDone = dim === 'all' ? full.done : doneN;
    const shownTotal = dim === 'all' ? full.total : scope.length;
    const doneMin = items.filter(i => C.taskOf(i.id).status === 'done' && (dim === 'all' || (C.itemDay(cyc, i.id) >= from && C.itemDay(cyc, i.id) <= to))).reduce((a, i) => a + i.minutes, 0);
    const hours = +(doneMin / 60).toFixed(1);
    const REFS = [
      { base: 5, unit: '首', noun: '单曲', label: '5 分钟/首' },
      { base: 15, unit: '节', noun: '微课', label: '15 分钟/节' },
      { base: 30, unit: '集', noun: '情景喜剧', label: '30 分钟/集' },
      { base: 60, unit: '集', noun: '纪录片', label: '1 小时/集' },
      { base: 120, unit: '部', noun: '电影', label: '2 小时/部' },
      { base: 480, unit: '个', noun: '工作日', label: '8 小时/天' },
      { base: 2400, unit: '门', noun: '系统课', label: '40 小时/门' }
    ];
    let refItem = null;
    REFS.forEach(r => { if (doneMin >= r.base) refItem = r; });
    let refData;
    if (!refItem) {
      refData = { refHas: false, refPlain: doneMin <= 0 ? '学第一分钟，这里就开始长数字' : '刚起步 · 再学一会儿就够「1 首单曲」了' };
    } else {
      const num = doneMin / refItem.base;
      const numTxt = num >= 10 ? Math.round(num) : (Math.round(num * 10) / 10);
      refData = { refHas: true, refNum: numTxt, refUnit: refItem.unit, refNoun: refItem.noun, refLabel: refItem.label, refPlain: '' };
    }
    const scopeLabel = dim === 'week' ? '本周' : dim === 'month' ? '本月' : '本周期';
    const activeN = Object.keys(cyc.schedule || {}).filter(k => k >= from && k <= to && !C.isRest(cyc, k) && (cyc.schedule[k] || []).length).length;
    const avg = activeN ? (doneN / activeN).toFixed(1) : '0';

    const chart = buildCumulativeChart(cyc, items, from, to);

    if (!this._heatMonth) this._heatMonth = today.slice(0, 7);
    const hmNum = Number(this._heatMonth.split('-')[1]);
    const cells = this.buildCells(cyc, this._heatMonth);

    const fs2 = B.focusStats(cyc);
    const doneList = B.collectBadges(cyc).map(c => ({
      name: c.name, on: c.on, n: c.n, desc: B.collectBadgeDesc(c.name),
      state: B.badgeState(c, 'plan'), src: B.badgeSrc(c.name, c.on), onFlag: c.on ? '1' : '0'
    }));
    const jp = B.journalPages(cyc);
    const others = C.activeCycles().filter(c => c.id !== cyc.id).slice(0, 1);
    const tabs = [];
    if (others.length) {
      /* 并行标签位置固定：按 S.cycles 加入顺序排，切换只变选中态 */
      const tabCycs = [cyc].concat(others).slice().sort((a, b) => (S.cycles || []).indexOf(a) - (S.cycles || []).indexOf(b));
      tabCycs.forEach(c => {
        const isActive = c.id === cyc.id;
        tabs.push({
          id: c.id, name: c.name, active: isActive, color: U.bookColorClass(S.cycles, c),
          sub: '第 ' + C.clamp(D.daysBetween(c.start, today) + 1, 1, c.days) + ' 天 / ' + c.days + ' 天'
        });
      });
    }
    const dayIdx = C.clamp(D.daysBetween(cyc.start, today) + 1, 1, cyc.days);

    this.setData(Object.assign({
      hasPlan: true, emptyTitle: '', emptyDesc: '', emptyBtns: [],
      dayIdx: dayIdx, days: cyc.days, tabs: tabs, dim: dim,
      shownPct: shownPct, shownDone: shownDone, shownTotal: shownTotal, scopeLabel: scopeLabel,
      activeN: activeN, avg: avg, battW: Math.max(2, shownPct),
      chart: chart,
      timeNum: doneMin < 60 ? doneMin : hours, timeUnit: doneMin < 60 ? '分钟' : '小时',
      focusLine: fs2.min + ' 分钟 · ' + fs2.seg + ' 段',
      heatMonthLabel: hmNum + ' 月', calCells: cells,
      cycleName: cyc.name, journalCount: jp.length,
      planBadges: doneList, collectCount: doneList.filter(x => x.on).length
    }, refData));
  },

  /* ---------- 顶栏切换 ---------- */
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
    else if (act === 'ledger') wx.reLaunch({ url: '/pages/ledger/ledger' });
  },
  onDim(e) {
    this._dim = e.currentTarget.dataset.dim || 'month';
    this.paint();
  },
  onHeatNav(e) {
    const step = Number(e.currentTarget.dataset.heat) || 0;
    if (!this._heatMonth) this._heatMonth = C.D.todayKey().slice(0, 7);
    const now = C.D.date(this._heatMonth + '-01');
    const dt = new Date(now.getFullYear(), now.getMonth() + step, 1);
    this._heatMonth = this.monthStr(dt);
    this.paint();
  },

  /* ---------- 单日明细 ---------- */
  onDayTap(e) {
    const key = e.currentTarget.dataset.day;
    this.openDaySheet(key);
  },
  openDaySheet(key) {
    const cyc = C.activeCycle();
    if (!cyc) { U.toast('现在没有进行中的计划'); return; }
    const st = C.dayStats(cyc, key);
    const rest = C.isRest(cyc, key);
    const flex = Math.max(0, cyc.minutes - st.min);
    const list = st.list.map(i => {
      const s = C.taskOf(i.id);
      return {
        id: i.id, color: C.STACK_COLORS[i.color] || 'var(--blue)', title: i.title, topic: i.topic, minutes: i.minutes,
        done: s.status === 'done',
        state: s.status === 'done' ? '已完成' : s.status === 'deferred' ? '已顺延' : '待完成'
      };
    });
    const sum = rest ? '休息日 · 不参与装填'
      : '合计 ' + st.min + ' 分钟 · ' + (st.min > cyc.minutes ? '超出 ' + (st.min - cyc.minutes) + ' 分钟' : '弹性 ' + flex + ' 分钟');
    this.setData({
      daySheetOpen: true, dayTitle: C.D.mdCN(key) + ' ' + C.D.weekCN(key), dayRest: rest, dayTotal: st.total,
      dayList: list, daySum: sum
    });
  },
  closeSheets() { this.setData({ daySheetOpen: false, badgeOpen: false }); },
  noop() {},

  /* ---------- 徽章详情 / 手账入口 ---------- */
  onBadgeTap(e) {
    const ds = e.currentTarget.dataset;
    this.setData({ badgeOpen: true, badgeName: ds.name || '徽章', badgeDesc: ds.desc || '', badgeState: ds.state || '', badgeOn: ds.on === true || ds.on === '1' });
  },
  closeBadge() { this.setData({ badgeOpen: false }); },
  onJournal() {
    const cyc = C.activeCycle();
    if (!cyc) { U.toast('现在没有进行中的计划'); return; }
    const pages = B.journalPages(cyc);
    wx.navigateTo({ url: '/pages/journal/journal?cycleId=' + encodeURIComponent(cyc.id) + '&date=' + encodeURIComponent(pages.length ? pages[0].key : C.D.todayKey()) });
  },

  onOpenTargetMap() {
    const cyc = C.activeCycle();
    if (!cyc) { U.toast('现在没有进行中的计划'); return; }
    wx.navigateTo({ url: '/pages/target-map/target-map?cycleId=' + encodeURIComponent(cyc.id) });
  },

  /* ---------- 休息日拖拽（照 H5 bindHeatRestDrag / touch 版） ---------- */
  onRestStart(e) {
    const key = e.currentTarget.dataset.restday || e.currentTarget.dataset.key;
    const t = e.touches && e.touches[0];
    if (!key || !t) return;
    this._drag = { key: key, x: t.clientX, y: t.clientY, started: false };
    this._rects = [];
    wx.createSelectorQuery().selectAll('.cal .cal-day').fields({ rect: true, dataset: true }).exec(res => {
      this._rects = (res && res[0]) || [];
    });
  },
  hitCell(x, y) {
    let hit = null;
    (this._rects || []).forEach(r => { if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) hit = r; });
    if (!hit || !hit.dataset) return null;
    return { key: hit.dataset.day || hit.dataset.key };
  },
  onRestMove(e) {
    const drag = this._drag;
    const t = e.touches && e.touches[0];
    if (!drag || !t) return;
    const dist = Math.abs(t.clientX - drag.x) + Math.abs(t.clientY - drag.y);
    if (!drag.started && dist <= 8) return;
    if (!drag.started) drag.started = true;
    const target = this.hitCell(t.clientX, t.clientY);
    let hiKey = '', noKey = '';
    if (target && target.key !== drag.key) {
      const today = C.D.todayKey();
      const bad = target.key === today || drag.key <= today || target.key <= today;
      if (bad) noKey = target.key; else hiKey = target.key;
    }
    this.setData({ dragActive: true, dragKey: drag.key, ghostX: t.clientX, ghostY: t.clientY, hiKey: hiKey, noKey: noKey });
  },
  onRestEnd(e) {
    const drag = this._drag;
    if (!drag) return;
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    const started = drag.started;
    this._drag = null;
    this.setData({ dragActive: false, dragKey: '', hiKey: '', noKey: '', ghostX: 0, ghostY: 0 });
    if (!started || !t) return;
    const target = this.hitCell(t.clientX, t.clientY);
    if (!target || target.key === drag.key) return;
    const today = C.D.todayKey();
    const toKey = target.key;
    if (toKey === today) { U.toast('不能把休息日挪到今天'); return; }
    if (drag.key <= today || toKey <= today) { U.toast('只能调整今天之后的休息日'); return; }
    const cyc = C.activeCycle();
    if (!cyc) return;
    const res = C.moveRestDay(cyc, drag.key, toKey);
    if (!res.ok) { U.toast(res.msg); return; }
    this.paint();
    U.toast('休息日挪到 ' + C.D.mdCN(toKey) + '，中间的任务按顺序顺移' + (res.norm ? '，' + res.norm + ' 天转为休息日' : ''));
  }
,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
