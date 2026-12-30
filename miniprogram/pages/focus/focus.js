const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');

function fmtMS(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

Page({
  data: {
    pageLoading: true,
    stage: 'loading', noneText: '',
    cycleName: '', tasks: [], breakOptions: [], pickedCount: 0, totalText: '',
    phaseLabel: '', timeText: '00:00', subText: '', ringStyle: '', paused: false, isBreak: false,
    lines: [], doneN: 0, totalN: 0,
    sumMins: 0, sumDone: 0, sumSeg: 0, writeNote: true,
    endAsk: false, endMins: 0, trackY: 0, subOver: false, navRight: 12, trackNoTrans: false
  },
  onLoad(options) {
    this._taskId = options && options.taskId ? decodeURIComponent(options.taskId) : '';
    let navRight = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb) navRight = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    this.setData({ navRight: navRight });
    this._cfg = null;
    this._timer = null;
    this._trackY = null;
    this._focusId = null;
    this._todo = [];
    this.refresh();
  },
  onShow() { this.refresh(); Tour.checkOnShow(this, 'focus'); },
  onHide() { this.stopTimer(); },
  onUnload() { this.stopTimer(); },
  noTodo(msg) {
    this.stopTimer();
    if (this._leaving) return;
    this._leaving = true;
    U.toast(msg);
    setTimeout(() => {
      if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
      else wx.reLaunch({ url: '/pages/checkin/checkin' });
    }, 650);
  },
  stopTimer() { if (this._timer) { clearInterval(this._timer); this._timer = null; } },
  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  activeF() { const S = C.getS(); return ((S && S.focus) || []).find(f => !f.endedAt) || null; },
  findItem(cyc, id) { return cyc ? (cyc.items || []).find(i => i.id === id) : null; },
  remaining(f) {
    const cyc = C.getCycle(f.cycleId);
    return f.taskIds.filter(id => f.doneTaskIds.indexOf(id) < 0 && C.taskOf(id).status !== 'done')
      .map(id => this.findItem(cyc, id)).filter(Boolean);
  },
  elapsedOf(cur, now) { return Math.max(0, (cur.pausedAt || now) - cur.startAt - (cur.pausedMs || 0)); },
  focusMinutes(f) {
    let ms = 0;
    f.phases.forEach(p => {
      if (p.type !== 'focus') return;
      ms += p.ended ? (p.ms || 0) : Math.min(this.elapsedOf(p, Date.now()), 24 * 3600 * 1000);
    });
    return Math.max(0, Math.round(ms / 60000));
  },
  focusSegments(f) {
    return f.phases.filter(p => p.type === 'focus' && (p.ended ? (p.ms || 0) : this.elapsedOf(p, Date.now())) >= 60000).length;
  },
  endPhase(f) {
    const cur = f.phases[f.cur];
    if (!cur || cur.ended) return;
    cur.ended = true;
    cur.ms = this.elapsedOf(cur, Date.now());
  },
  pushPhase(f, type, taskId, dur) {
    f.phases.push({ type: type, taskId: taskId || null, dur: dur || 0, startAt: Date.now(), pausedMs: 0, pausedAt: null, ended: false, ms: 0 });
    f.cur = f.phases.length - 1;
  },

  paint() {
    const S = C.getS();
    if (!S) return;
    const f = this.activeF();
    if (f) {
      const cur = f.phases[f.cur];
      if (cur && !cur.ended && Date.now() - cur.startAt > (cur.dur || 0) + 3 * 3600 * 1000) {
        this.finishFocus(f, 'aborted');
        return;
      }
      if (cur) { this.renderRunning(f); Tour.focus(this); return; }
    }
    const cyc = C.activeCycle();
    if (!cyc) { this.noTodo('先有一个进行中的计划'); return; }
    const todo = C.dayStats(cyc, C.D.todayKey()).list.filter(i => C.taskOf(i.id).status !== 'done');
    this._todo = todo;
    if (!todo.length) { this.noTodo('今天没有待做的任务了，歇着吧'); return; }
    if (!this._cfg) {
      this._cfg = {
        breakMin: 5,
        taskIds: (this._taskId && todo.some(i => i.id === this._taskId)) ? [this._taskId] : todo.map(i => i.id)
      };
    }
    this._cfg.taskIds = this._cfg.taskIds.filter(id => todo.some(i => i.id === id));
    this.renderConfig(cyc);
    Tour.focus(this);
  },
  renderConfig(cyc) {
    const todo = this._todo || [], cfg = this._cfg;
    const picked = todo.filter(i => cfg.taskIds.indexOf(i.id) >= 0);
    const totalMin = picked.reduce((a, i) => a + i.minutes, 0);
    this.setData({
      stage: 'config', cycleName: cyc ? cyc.name : '',
      tasks: todo.map(i => ({ id: i.id, title: i.title, stack: i.stack, minutes: i.minutes, on: cfg.taskIds.indexOf(i.id) >= 0 })),
      breakOptions: [3, 5, 10].map(m => ({ m: m, on: m === cfg.breakMin })),
      pickedCount: picked.length,
      totalText: picked.length ? ('约 ' + totalMin + ' 分钟的内容 · 中间穿插 ' + (picked.length - 1) + ' 次休息') : '至少选一项'
    });
  },
  onTaskToggle(e) {
    const id = e.currentTarget.dataset.id;
    const i = this._cfg.taskIds.indexOf(id);
    if (i >= 0) this._cfg.taskIds.splice(i, 1); else this._cfg.taskIds.push(id);
    this.renderConfig(C.activeCycle());
  },
  onBreak(e) {
    this._cfg.breakMin = Number(e.currentTarget.dataset.m) || 5;
    this.renderConfig(C.activeCycle());
  },
  onBegin() {
    if (!this._cfg.taskIds.length) { U.toast('至少选一项再开始'); return; }
    const cyc = C.activeCycle();
    if (!cyc) { U.toast('现在没有进行中的计划'); return; }
    const S = C.getS();
    const ids = this._cfg.taskIds.slice();
    const f = {
      id: C.uid('fo'), cycleId: cyc.id, date: C.D.todayKey(), taskIds: ids, plan: { breakMin: this._cfg.breakMin },
      startedAt: C.nowISO(), endedAt: null, result: null, doneTaskIds: [], phases: [], cur: 0
    };
    const first = this.findItem(cyc, ids[0]);
    this.pushPhase(f, 'focus', ids[0], (first ? first.minutes : 25) * 60000);
    S.focus = S.focus || [];
    S.focus.unshift(f);
    if (!S.firstFocusAt) S.firstFocusAt = C.D.todayKey();
    C.saveState();
    this.renderRunning(f);
    Tour.focus(this);
    U.toast('开始专注 · 从「' + (first ? first.title : '') + '」开始');
  },
  buildLines(f) {
    const cur = f.phases[f.cur];
    const remaining = this.remaining(f);
    const lines = [];
    let n = 0;
    if (cur.type === 'break') lines.push({ id: 'l' + (n++), type: 'rest', on: true, text: '休息 ' + f.plan.breakMin + ' 分钟' });
    remaining.forEach((it, idx) => {
      lines.push({
        id: 'l' + (n++), type: 'task', on: !!(cur.type === 'focus' && cur.taskId === it.id),
        title: it.title, sub: it.stack + ' · ' + it.minutes + ' 分钟'
      });
      if (idx < remaining.length - 1) lines.push({ id: 'l' + (n++), type: 'rest', on: false, text: '休息 ' + f.plan.breakMin + ' 分钟' });
    });
    return lines;
  },
  tickData(f) {
    const cur = f.phases[f.cur];
    const now = Date.now();
    const elapsed = this.elapsedOf(cur, now);
    const isBreak = cur.type === 'break';
    const remain = Math.max(0, (cur.dur || 0) - elapsed);
    const ms = isBreak ? remain : elapsed;
    const ratio = isBreak ? (1 - remain / (cur.dur || 1)) : Math.min(1, elapsed / (cur.dur || 1));
    const deg = Math.round(C.clamp(ratio, 0, 1) * 360);
    let sub, over = false;
    if (isBreak) sub = '休息 ' + f.plan.breakMin + ' 分钟';
    else {
      const o = elapsed - (cur.dur || 0);
      over = o > 0;
      sub = over ? ('超出预计 ' + fmtMS(o)) : ('这一项预计 ' + Math.round((cur.dur || 0) / 60000) + ' 分钟');
    }
    const fg = over ? '#FF8A5B' : '#FFB774';
    return {
      timeText: fmtMS(ms), subText: sub, paused: !!cur.pausedAt, isBreak: isBreak, subOver: over,
      ringStyle: 'background: conic-gradient(' + fg + ' 0deg ' + deg + 'deg, rgba(255,243,230,.12) ' + deg + 'deg 360deg);'
    };
  },
  renderRunning(f) {
    const cur = f.phases[f.cur];
    if (!cur) { this.finishFocus(f, 'done'); return; }
    const isBreak = cur.type === 'break';
    const label = isBreak ? '休息中' : ('第 ' + (f.doneTaskIds.length + 1) + ' / ' + f.taskIds.length + ' 项');
    if (this._focusId !== f.id) { this._focusId = f.id; this._trackY = null; }
    this.setData(Object.assign({
      stage: 'running', phaseLabel: label, lines: this.buildLines(f), endAsk: false,
      doneN: f.doneTaskIds.length, totalN: f.taskIds.length
    }, this.tickData(f)), () => this.centerLyrics());
    this.startTimer();
  },
  startTimer() {
    this.stopTimer();
    this._timer = setInterval(() => this.tick(), 500);
  },
  tick() {
    const f = this.activeF();
    if (!f) { this.stopTimer(); return; }
    const cur = f.phases[f.cur];
    if (!cur) return;
    if (cur.type === 'break' && !cur.pausedAt && this.elapsedOf(cur, Date.now()) >= (cur.dur || 0)) {
      this.nextAfterBreak(f);
      return;
    }
    this.setData(this.tickData(f));
  },
  centerLyrics() {
    wx.createSelectorQuery().select('.fo-lyrics').boundingClientRect(box => {
      if (!box) return;
      wx.createSelectorQuery().select('.fo-line.on').boundingClientRect(line => {
        if (!line) return;
        const y = Math.round(box.height * 0.32 - (line.top - box.top + line.height / 2));
        const last = this._trackY;
        if (last === null || last === undefined) {
          /* 首帧直接落位，不播放过渡 */
          this._trackY = y;
          this.setData({ trackY: y, trackNoTrans: true }, () => setTimeout(() => this.setData({ trackNoTrans: false }), 40));
          return;
        }
        if (last === y) { this.setData({ trackY: y }); return; }
        /* H5 做法：先无动画回到上一位置，再下一帧过渡到新位置，避免直接跳变/抖动 */
        this.setData({ trackNoTrans: true, trackY: last }, () => {
          wx.nextTick(() => {
            this._trackY = y;
            this.setData({ trackNoTrans: false, trackY: y });
          });
        });
      }).exec();
    }).exec();
  },
  onMin() {
    const f = this.activeF();
    U.toast('专注还在跑，打卡页顶部可以回来');
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/checkin/checkin' });
  },
  onPause() {
    const f = this.activeF();
    if (!f) return;
    const cur = f.phases[f.cur];
    if (!cur) return;
    if (cur.pausedAt) { cur.pausedMs = (cur.pausedMs || 0) + (Date.now() - cur.pausedAt); cur.pausedAt = null; }
    else cur.pausedAt = Date.now();
    C.saveState();
    this.setData(this.tickData(f));
  },
  onDoneTask() {
    const f = this.activeF();
    if (!f) return;
    const cur = f.phases[f.cur];
    if (!cur || cur.type !== 'focus') return;
    const cyc = C.getCycle(f.cycleId);
    this.endPhase(f);
    if (cyc) C.completeItem(cyc, cur.taskId);
    f.doneTaskIds.push(cur.taskId);
    C.saveState();
    const left = this.remaining(f);
    if (!left.length) { this.finishFocus(f, 'done'); return; }
    this.pushPhase(f, 'break', null, f.plan.breakMin * 60000);
    C.saveState();
    this.renderRunning(f);
    U.toast('完成 1 项 · 先歇 ' + f.plan.breakMin + ' 分钟');
  },
  onSkipBreak() {
    const f = this.activeF();
    if (!f) return;
    const cur = f.phases[f.cur];
    if (!cur || cur.type !== 'break') return;
    this.nextAfterBreak(f);
  },
  nextAfterBreak(f) {
    const cur = f.phases[f.cur];
    if (!cur || cur.type !== 'break') return;
    this.endPhase(f);
    const left = this.remaining(f);
    if (!left.length) { this.finishFocus(f, 'done'); return; }
    this.pushPhase(f, 'focus', left[0].id, (left[0].minutes || 25) * 60000);
    C.saveState();
    this.renderRunning(f);
    U.toast('开始「' + left[0].title + '」');
  },
  onAskEnd() {
    const f = this.activeF();
    if (!f) return;
    this.setData({ endAsk: true, endMins: this.focusMinutes(f) });
  },
  onCancelEnd() { this.setData({ endAsk: false }); },
  onConfirmEnd() {
    const f = this.activeF();
    if (!f) return;
    this.setData({ endAsk: false });
    this.finishFocus(f, 'quit');
  },
  finishFocus(f, result) {
    if (f.endedAt) return;
    this.endPhase(f);
    f.endedAt = C.nowISO();
    f.result = result;
    C.saveState();
    this.stopTimer();
    this._doneF = f;
    if (getCurrentPages().length > 1) {
      /* 回到进入前的页面，在小结弹层里盖在那一页上（H5 是 openLayer 盖当前页） */
      try { const ch = this.getOpenerEventChannel(); if (ch && ch.emit) ch.emit('focusSummary', f); } catch (e) {}
      wx.navigateBack({ delta: 1 });
      return;
    }
    this.setData({
      stage: 'summary', sumMins: this.focusMinutes(f), sumDone: f.doneTaskIds.length,
      sumSeg: this.focusSegments(f), writeNote: true, lines: []
    });
  },
  onToggleWrite() { this.setData({ writeNote: !this.data.writeNote }); },
  writeNoteIf() {
    if (!this.data.writeNote) return;
    const f = this._doneF;
    if (!f) return;
    const mins = this.focusMinutes(f), n = f.doneTaskIds.length;
    if (!mins && !n) return;
    const cyc = C.getCycle(f.cycleId);
    if (!cyc) return;
    const S = C.getS();
    S.notes = S.notes || {};
    const book = S.notes[cyc.id] = S.notes[cyc.id] || {};
    const cur = book[f.date] || {};
    const line = '专注 ' + mins + ' 分钟' + (n ? '，清了 ' + n + ' 项' : '') + '。';
    if ((cur.note || '').indexOf(line) >= 0) return;
    book[f.date] = Object.assign({}, cur, { note: (cur.note ? cur.note.replace(/\s*$/, '') + '\n' : '') + line, focus: true });
    if (!S.firstNoteAt) S.firstNoteAt = C.D.todayKey();
    C.saveState();
  },
  onAgain() {
    this.writeNoteIf();
    this._cfg = null;
    this._taskId = '';
    this._doneF = null;
    this.setData({ stage: 'loading' });
    this.paint();
  },
  onSummaryDone() {
    this.writeNoteIf();
    setTimeout(() => {
      if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
      else wx.reLaunch({ url: '/pages/checkin/checkin' });
    }, 400);
  },
  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/checkin/checkin' });
  }
,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
