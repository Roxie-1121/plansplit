const C = require('../../utils/core');
const Tour = require('../../utils/tour');
const U = require('../../utils/ui');
const Cloud = require('../../utils/cloud');
const SPLIT_STYLES = ['按时间切段', '按难度递进', '按步骤流程化'];

function seqText(n) {
  const arr = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
  return n <= 20 ? arr[n - 1] : String(n);
}
function hhmm() {
  const d = new Date();
  return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
}

Page({
  data: {
    pageLoading: true,
    found: false, busy: false, adopted: false, canSplit: false, statusBar: 20, capsulePad: 12, 
    item: {}, steps: [], versions: [],
    adoptedAva: '/assets/ava/ava-main.jpg', adoptedMood: '',
    busyAva: '/assets/ava/ava-main.jpg', busyMood: '',
    hintAva: '/assets/ava/ava-main.jpg', hintMood: '',
    splitMore: '', splitBtnText: '', splitDisabled: true,
    splitHint: '换个思路重拆 3 步 · 不改任务本身 · 最多 5 次',
    confirmOpen: false, confirmTitle: '', confirmText: '', confirmOkText: '确认', confirmCancel: '再想想'
  },

  onLoad(options) {
    this._id = options && options.id ? decodeURIComponent(options.id) : '';
    this._busy = false;
    let statusBar = 20, capsulePad = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBar = info.statusBarHeight || 20;
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb && mb.left) capsulePad = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    this.setData({ statusBar: statusBar, capsulePad: capsulePad });
    this.refresh();
  },
  onShow() { this.refresh(); Tour.checkOnShow(this, 'task'); },
  refresh() {
    const app = getApp();
    this.setData({ pageLoading: true });
    const done = () => {
      try { this.paint(); } finally { this.setData({ pageLoading: false }); }
    };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  find() {
    const S = C.getS();
    if (!S) return null;
    if (this._id) {
      for (const c of S.cycles) {
        const it = (c.items || []).find(i => i.id === this._id);
        if (it) return { cycle: c, item: it };
      }
      return null;
    }
    const c = C.activeCycle();
    if (!c) return null;
    const st = C.dayStats(c, C.D.todayKey());
    const pend = st.list.find(i => C.taskOf(i.id).status !== 'done') || st.list[0];
    if (!pend) return null;
    this._id = pend.id;
    return { cycle: c, item: pend };
  },
  paint() {
    const found = this.find();
    if (!found) {
      this.setData({ found: false, steps: [], versions: [] });
      return;
    }
    const { item } = found;
    const st = C.taskOf(item.id);
    const versions = st.versions || [];
    const adopted = st.adopted;
    const rounds = st.splitRounds || 0;
    const canSplit = st.status !== 'done';
    const done = st.status === 'done';
    const steps = adopted ? adopted.steps.map((s, i) => ({ i: i, text: s, done: !!(st.stepsDone || {})[i] })) : [];
    const versionsData = versions.map(v => {
      const mk = U.pickMood(v.intro || '拆解');
      const picked = !!(adopted && adopted.n === v.n);
      return {
        n: v.n, style: v.style, intro: v.intro, at: v.at, picked: picked,
        stepsSeq: (v.steps || []).map((s, i) => ({ i: i, seq: seqText(i + 1), text: s })),
        ava: U.avatarFor(mk), mood: mk ? 'm-' + mk : '',
        canPick: !picked && st.status !== 'done'
      };
    });
    const splitMore = adopted ? '已选定步骤' : (this._busy ? '拆解中…' : '最多 5 次 · 还剩 ' + (5 - rounds) + ' 次');
    const splitBtnText = adopted ? '步骤已选定' : (this._busy ? 'AI 正在拆解…' : (rounds >= 5 ? '已经换过 5 个思路了' : (done ? '已完成，不用再拆' : '再拆解 · 换个思路拆成 3 步')));
    const splitDisabled = !!adopted || this._busy || rounds >= 5 || done;
    const hintText = '如果这一步还是太大，点下面的「再拆解」，我换个思路给你拆成 3 个小步骤——拆完的步骤就不会再往下分了。';
    this.setData({
      found: true, confirmOpen: false,
      item: {
        id: item.id, title: item.title, stack: item.stack, topic: item.topic, minutes: item.minutes, seq: seqText(item.seq),
        deferred: st.status === 'deferred', deferDays: st.deferDays || 1, done: done
      },
      steps: steps, versions: versionsData, adopted: !!adopted,
      adoptedAva: U.avatarFor(U.pickMood('任务点已拆成步骤了哦，祝你顺利完成~')),
      adoptedMood: (function(){ const m = U.pickMood('任务点已拆成步骤了哦，祝你顺利完成~'); return m ? 'm-' + m : ''; })(),
      busy: this._busy, busyAva: U.avatarFor(U.pickMood('拆解中')),
      busyMood: (function(){ const m = U.pickMood('拆解中'); return m ? 'm-' + m : ''; })(),
      hintAva: U.avatarFor(U.pickMood(hintText)),
      hintMood: (function(){ const m = U.pickMood(hintText); return m ? 'm-' + m : ''; })(),
      canSplit: canSplit, splitMore: splitMore, splitBtnText: splitBtnText, splitDisabled: splitDisabled
    });
  },
  goBack(msg) {
    const back = () => {
      if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
      else wx.reLaunch({ url: '/pages/checkin/checkin' });
    };
    if (msg) {
      wx.showToast({ title: msg, icon: 'none', duration: 1600 });
      setTimeout(back, 450);
    } else back();
  },
  onBack() { this.goBack(); },
  onFocus() {
    const f = this.find();
    if (!f) return;
    if (C.taskOf(f.item.id).status === 'done') { U.toast('这条已经完成了'); return; }
    const c = this.selectComponent('#focusSheet');
    if (c) c.open(f.item.id); else this.goFocus();
  },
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
  onDone() {
    const f = this.find();
    if (!f) return;
    if (C.taskOf(f.item.id).status === 'done') { U.toast('这条已经打过卡了'); return; }
    C.completeItem(f.cycle, f.item.id);
    this.goBack('完成 · ' + f.item.minutes + ' 分钟进账');
  },
  onTomorrow() {
    const f = this.find();
    if (!f) return;
    if (C.deferWouldOverflow(f.cycle, [f.item.id])) { U.toast('再顺延积压就要超过 200 分钟了，先做掉几条'); return; }
    const r = C.deferItem(f.cycle, f.item.id, C.D.todayKey());
    this.goBack('已顺延到 ' + C.D.mdCN(r.key) + (r.over ? '（那天会超一点）' : '，会排在当天最前面'));
  },
  onDel() {
    const f = this.find();
    if (!f) return;
    this.openConfirm('删掉这条任务？', '删掉就直接没了，不进回收站，也找不回来。', '删除', '留着', () => {
      C.deleteItem(f.cycle, f.item.id);
      this.goBack('已删除');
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
  onSplit() {
    const f = this.find();
    if (!f) return;
    const cycle = f.cycle, item = f.item;
    const S = C.getS();
    const st = C.taskOf(item.id);
    if (st.adopted) { U.toast('步骤已经选定，不能再拆了'); return; }
    if (st.status === 'done') { U.toast('已完成的任务不用再拆了'); return; }
    if (this._busy) return;
    if ((st.splitRounds || 0) >= 5) { U.toast('已经换过 5 个思路了，拆不动了——这个任务项本身就是合适的粒度'); return; }
    const rounds = st.splitRounds || 0;
    const style = SPLIT_STYLES[rounds % SPLIT_STYLES.length];
    this._busy = true;
    this.paint();
    Cloud.aiSteps({
      title: item.title, topic: item.topic, stack: item.stack, minutes: item.minutes,
      style: style, round: rounds + 1,
      prevVersions: (st.versions || []).map(v => v.steps)
    }).then((r) => {
      this._busy = false;
      if (!r || !r.ok) {
        this.paint();
        U.toast('AI 没拆成功：' + ((r && r.error) || 'BAD_REPLY') + '，稍后再试');
        return;
      }
      const st2 = C.taskOf(item.id);
      const n = (st2.versions ? st2.versions.length : 0) + 1;
      st2.versions = st2.versions || [];
      st2.versions.push({ n: n, style: style, steps: r.steps, intro: r.intro, at: hhmm(), ai: true });
      st2.splitRounds = rounds + 1;
      if (!S.firstSplitAt) S.firstSplitAt = C.D.todayKey();
      C.saveState();
      this.paint();
      U.toast('AI 拆了 ' + r.steps.length + ' 个步骤');
      wx.pageScrollTo({ scrollTop: 100000, duration: 200 });
    }).catch((err) => {
      this._busy = false;
      this.paint();
      U.toast('AI 没拆成功：' + String((err && err.errMsg) || err || '网络异常'));
    });
  },
  onPick(e) {
    const f = this.find();
    if (!f) return;
    const st = C.taskOf(f.item.id);
    if (st.status === 'done') { U.toast('已完成的任务不用再拆了'); return; }
    const n = Number(e.currentTarget.dataset.n || e.currentTarget.dataset.pick);
    const v = (st.versions || []).find(x => x.n === n);
    if (!v) return;
    this.openConfirm('采用这一版？', '选定后不可逆：本任务会换成这 ' + v.steps.length + ' 个步骤，其他拆解版本和聊天记录都会清空。', '确认替换', '再想想', () => {
      st.adopted = { n: v.n, style: v.style, steps: v.steps.slice(), at: v.at };
      st.steps = v.steps.slice();
      st.stepsDone = {};
      st.status = 'todo';
      delete st.deferDays;
      st.versions = [];
      st.splitChat = [];
      C.saveState();
      this.paint();
      U.toast('任务点已拆成 ' + v.steps.length + ' 个步骤');
    });
  },
  onStepTap(e) {
    const f = this.find();
    if (!f) return;
    const st = C.taskOf(f.item.id);
    if (!st.adopted) return;
    const i = Number(e.currentTarget.dataset.i);
    st.stepsDone = st.stepsDone || {};
    st.stepsDone[i] = !st.stepsDone[i];
    C.saveState();
    this.paint();
    const allDone = (st.steps || []).every((_, j) => st.stepsDone[j]);
    if (allDone) {
      const cycle = f.cycle, item = f.item;
      setTimeout(() => {
        this.openConfirm('三个步骤都做完了？', '要不要顺手把这条任务打卡掉。', '完成打卡', '待会儿', () => {
          C.completeItem(cycle, item.id);
          this.goBack('完成 · ' + item.minutes + ' 分钟进账');
        });
      }, 240);
    }
  }

,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
