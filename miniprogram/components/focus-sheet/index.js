const C = require('../../utils/core');
const U = require('../../utils/ui');

Component({
  data: {
    open: false, tasks: [], breakOptions: [], pickedCount: 0, totalText: '至少选一项',
    summaryOpen: false, sumMins: 0, sumDone: 0, sumSeg: 0, writeNote: true
  },
  methods: {
    noop() {},
    elapsedOf(p, now) { return Math.max(0, (p.pausedAt || now) - p.startAt - (p.pausedMs || 0)); },
    focusMinutes(f) {
      let ms = 0;
      (f.phases || []).forEach(p => {
        if (p.type !== 'focus') return;
        ms += p.ended ? (p.ms || 0) : Math.min(this.elapsedOf(p, Date.now()), 24 * 3600 * 1000);
      });
      return Math.max(0, Math.round(ms / 60000));
    },
    focusSegments(f) {
      return (f.phases || []).filter(p => p.type === 'focus' && (p.ended ? (p.ms || 0) : this.elapsedOf(p, Date.now())) >= 60000).length;
    },
    /* H5 openFocusConfig：叠在当前页面上的底部弹层 */
    open(preId) {
      const S = C.getS();
      if (!S) return;
      const activeF = (S.focus || []).find(f => !f.endedAt);
      if (activeF) { this.triggerEvent('runner'); return; }
      const cyc = C.activeCycle();
      if (!cyc) { U.toast('先有一个进行中的计划'); return; }
      const todo = C.dayStats(cyc, C.D.todayKey()).list.filter(i => C.taskOf(i.id).status !== 'done');
      if (!todo.length) { U.toast('今天没有待做的任务了，歇着吧'); return; }
      let order;
      if (preId && todo.some(i => i.id === preId)) order = [preId];
      else order = todo.map(i => i.id);
      this._todo = todo;
      this._order = order;
      this._picked = order.slice();
      this._breakMin = 5;
      this.setData({ summaryOpen: false, open: true });
      this.paint();
    },
    paint() {
      const todo = this._todo || [], picked = this._picked || [], cfgBreak = this._breakMin || 5;
      const totalMin = todo.filter(i => picked.indexOf(i.id) >= 0).reduce((a, i) => a + i.minutes, 0);
      this.setData({
        tasks: (this._order || []).map(id => {
          const i = todo.find(x => x.id === id) || {};
          return { id: id, title: i.title, stack: i.stack, minutes: i.minutes, on: picked.indexOf(id) >= 0 };
        }),
        breakOptions: [3, 5, 10].map(m => ({ m: m, on: m === cfgBreak })),
        pickedCount: picked.length,
        totalText: picked.length ? ('约 ' + totalMin + ' 分钟的内容 · 中间穿插 ' + (picked.length - 1) + ' 次休息') : '至少选一项'
      });
    },
    onTask(e) {
      const id = e.currentTarget.dataset.t || e.currentTarget.dataset.id;
      const i = this._picked.indexOf(id);
      if (i >= 0) this._picked.splice(i, 1); else this._picked.push(id);
      this.paint();
    },
    onBreak(e) {
      this._breakMin = Number(e.currentTarget.dataset.b || e.currentTarget.dataset.m) || 5;
      this.paint();
    },
    onClose() { this.setData({ open: false }); },
    onBegin() {
      if (!this._picked || !this._picked.length) { U.toast('至少选一项再开始'); return; }
      const cyc = C.activeCycle();
      if (!cyc) { U.toast('现在没有进行中的计划，去书架挑一本继续'); return; }
      const S = C.getS();
      const ids = this._picked.slice().sort((a, b) => this._order.indexOf(a) - this._order.indexOf(b));
      const f = {
        id: C.uid('fo'), cycleId: cyc.id, date: C.D.todayKey(), taskIds: ids, plan: { breakMin: this._breakMin },
        startedAt: C.nowISO(), endedAt: null, result: null, doneTaskIds: [], phases: [], cur: 0
      };
      const first = (cyc.items || []).find(i => i.id === ids[0]);
      f.phases.push({ type: 'focus', taskId: ids[0], dur: (first ? first.minutes : 25) * 60000, startAt: Date.now(), pausedMs: 0, pausedAt: null, ended: false, ms: 0 });
      f.cur = 0;
      S.focus = S.focus || [];
      S.focus.unshift(f);
      if (!S.firstFocusAt) S.firstFocusAt = C.D.todayKey();
      C.saveState();
      this.setData({ open: false });
      U.toast('开始专注 · 从「' + (first ? first.title : '') + '」开始');
      this.triggerEvent('begin');
    },
    showSummary(f) {
      if (!f) return;
      this._done = f;
      this.setData({ open: false, summaryOpen: true, sumMins: this.focusMinutes(f), sumDone: (f.doneTaskIds || []).length, sumSeg: this.focusSegments(f), writeNote: true });
    },
    onToggleWrite() { this.setData({ writeNote: !this.data.writeNote }); },
    writeNoteIf() {
      if (!this.data.writeNote) return;
      const f = this._done;
      if (!f) return;
      const mins = this.focusMinutes(f), n = (f.doneTaskIds || []).length;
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
      C.saveState();
    },
    onAgain() {
      this.writeNoteIf();
      this.setData({ summaryOpen: false });
      this.open('');
    },
    onSummaryDone() {
      this.writeNoteIf();
      this.setData({ summaryOpen: false });
    }
  }
});
