const C = require('../../utils/core');
const Tour = require('../../utils/tour');

/* 加载等待：按总学习时长查预设表；小语录每 30 秒轮换 */
const WIZ_WAIT_QUOTES = ['可以去看一会电视了', '可以去烧一壶水了', '可以去冰箱里拿小零食出来了', '可以伸个懒腰再回来', '可以回来看看树长到哪了'];
function wizWaitInfo(activeDays, minutes) {
  const hours = Math.max(0.1, Math.round(activeDays * minutes / 6) / 10);
  let wait = 1;
  if (hours > 240) wait = 15; else if (hours > 160) wait = 12; else if (hours > 100) wait = 8; else if (hours > 60) wait = 5; else if (hours > 30) wait = 3; else if (hours > 10) wait = 2;
  return { hours: hours, minutes: wait };
}
const U = require('../../utils/ui');
const Cloud = require('../../utils/cloud');
const BAD_GOAL_RE = /(炸弹|爆炸物|制毒|毒品|吸毒|枪支|枪械|杀人|自杀|色情|嫖|赌博|博彩|诈骗|洗钱|盗窃|盗号|黑客|木马|病毒制作|恐怖袭击|报复社会)/;

const DAY_NAMES = ['日', '一', '二', '三', '四', '五', '六'];
const BUB_DEFAULT = '想学点什么？一句话说目标，比如「绘画入门」；或者点一个预设模板，我来拆成知识栈。';
const BUB_NOTE = '（本产品偏向兴趣爱好或者个人小目标哦，专业的目标交给针对性的教材处理~）';


function wizCleanKpLabel(raw, goal, stack, planName) {
  let v = String(raw || '').trim();
  const original = v;
  if (!v) return '';
  const sname = String(stack || '').trim();
  if (sname) {
    const parts = v.split(/\s+[-–—|｜/>·]\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
    const idx = parts.lastIndexOf(sname);
    if (idx >= 0) {
      const rest = parts.slice(idx + 1).join(' - ').trim();
      return rest || sname;
    }
  }
  function esc(x) {
    return String(x || '').replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  }
  function strip(v2, name) {
    const nm = String(name || '').trim();
    if (!nm) return v2;
    const re = new RegExp('^' + esc(nm) + '(?:\\s*[-–—|｜/>·]\\s*|\\s{2,})+');
    return v2.replace(re, '');
  }
  const names = [goal, planName];
  for (let i = 0; i < 4; i++) {
    const before = v;
    names.forEach(function (nm) { v = strip(v, nm); });
    v = strip(v, stack);
    v = v.replace(/^[\s\-–—|｜/>·]+/, '');
    if (v === before) break;
  }
  return v || original;
}
/* ===== D 版小程序 AI 单元：类型、配额、标题/本地兜底 ===== */
function wizUnitType(goal, templateKey, stackName) {
  const text = ((goal || '') + ' ' + (templateKey || '') + ' ' + (stackName || '')).toLowerCase();
  const skill = { learn: '看示范', practice: '反复练', output: '录一段', wrap: '收尾' };
  const language = { learn: '先听懂', practice: '跟读/造句', output: '开口说出来', wrap: '收尾' };
  const knowledge = { learn: '弄懂', practice: '举例/练习', output: '讲清楚', wrap: '收尾' };
  const creative = { learn: '看范例', practice: '拆/试一下', output: '做一版', wrap: '收尾' };
  if (/guitar|fitness|workout|piano|vocal|sing|ukulele|violin|drum|bass|instrument|吉他|钢琴|健身|跑步|声乐|唱歌|乐器|弹唱|尤克里里|小提琴|架子鼓|贝斯|乐理|编曲|口琴|笛子|二胡/.test(text)) return { typeLabel: '动作技能', labels: skill, isMusic: /guitar|piano|vocal|sing|ukulele|violin|drum|bass|instrument|吉他|钢琴|声乐|唱歌|乐器|弹唱|尤克里里|小提琴|架子鼓|贝斯|乐理|编曲|口琴|笛子|二胡/.test(text) };
  if (/english|ielts|toefl|speak|language|英语|口语|雅思|托福|日语|韩语|法语|德语|西语|俄语|单词|语法|听力|翻译/.test(text)) return { typeLabel: '语言表达', labels: language, isMusic: false };
  if (/drawing|sketch|绘画|画画|素描|水彩|速写|彩铅|油画/.test(text)) return { typeLabel: '创作项目', labels: creative, isMusic: false };
  if (/python|code|coding|data|algorithm|math|accounting|cpa|video|design|photo|draw|paint|bake|dessert|cook|dessert|烘焙|蛋糕|烹饪|视频|剪辑|设计|插画|手绘|摄影|编程|代码|算法|数据|数学|会计|法考|考研|物理|化学|生物|历史|地理|政治|经济|金融|写作|小说/.test(text)) {
    if (/video|design|photo|draw|paint|bake|dessert|cook|烘焙|蛋糕|烹饪|视频|剪辑|设计|插画|手绘|摄影/.test(text)) return { typeLabel: '创作项目', labels: creative, isMusic: /编曲|音乐制作/.test(text) };
    return { typeLabel: '知识理解', labels: knowledge, isMusic: false };
  }
  return { typeLabel: '知识理解', labels: knowledge, isMusic: false };
}
function wizUnitQuotas(picked, activeN) {
  const n = picked.length;
  if (!n) return [];
  const weights = picked.map(s => Math.max(1, Number(s.weight) || 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let arr = weights.map(w => Math.floor(activeN * w / total));
  if (activeN >= n) arr = arr.map(v => Math.max(1, v));
  let sum = arr.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (sum > activeN && guard++ < 200) {
    let idx = -1, mx = 0;
    arr.forEach((v, i) => { if (v > 1 && v > mx) { mx = v; idx = i; } });
    if (idx < 0) break;
    arr[idx]--; sum--;
  }
  guard = 0;
  while (sum < activeN && guard++ < 400) {
    let best = 0, bestFrac = -1;
    arr.forEach((v, i) => { const frac = (activeN * weights[i] / total) - v; if (frac > bestFrac) { bestFrac = frac; best = i; } });
    arr[best]++; sum++;
  }
  return arr;
}
function wizCleanTitle(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim();
  const labels = ['看范例', '拆/试一下', '反复练', '录一段', '看示范', '收尾', '学一点', '动手练', '做出来', '收个尾', '先听懂', '跟读/造句', '开口说出来', '弄懂', '举例/练习', '讲清楚', '做一版'];
  labels.sort(function (a, b) { return b.length - a.length; });
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < labels.length; i++) {
      if (t.indexOf(labels[i]) === 0) { t = t.slice(labels[i].length).replace(/^[\s：:·\-—、.]+/, ''); break; }
    }
  }
  t = t.replace(/[，,、；;]?\s*\d+\s*分钟/g, '').replace(/几分钟/g, '').replace(/\s*分钟/g, '');
  return t.replace(/[，,、；;：:]\s*$/, '').trim();
}

/* 分单元时间盒：把 AI 任务分钟按权重整形到刚好等于每日投入
   单条 5~45 分钟；任务太少、连上限都凑不满时返回 null，让调用方重试而不是硬拉长 */
function wizTimeboxUnit(unit, daily) {
  const order = { learn: 0, practice: 1, output: 2, wrap: 3 };
  const arr = (unit && unit.tasks ? unit.tasks : []).slice().sort(function (a, b) {
    return (order[a.kind] == null ? 1 : order[a.kind]) - (order[b.kind] == null ? 1 : order[b.kind]);
  });
  if (!arr.length) return null;
  const minM = 5, maxM = 45;
  if (arr.length * maxM < daily || arr.length * minM > daily) return null;
  const weights = arr.map(function (t) { return Math.max(5, Number(t.minutes) || 10); });
  const sumW = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
  let mins = weights.map(function (w) { return Math.max(minM, Math.min(maxM, Math.round(daily * w / sumW))); });
  let diff = daily - mins.reduce(function (a, b) { return a + b; }, 0);
  let guard = 0;
  while (diff !== 0 && guard++ < 2000) {
    if (diff > 0) {
      let idx = -1, low = Infinity;
      for (let i = 0; i < mins.length; i++) { if (mins[i] < maxM && mins[i] < low) { low = mins[i]; idx = i; } }
      if (idx < 0) break;
      mins[idx]++; diff--;
    } else {
      let idx = -1, high = -1;
      for (let i = 0; i < mins.length; i++) { if (mins[i] > minM && mins[i] > high) { high = mins[i]; idx = i; } }
      if (idx < 0) break;
      mins[idx]--; diff++;
    }
  }
  if (diff !== 0) return null;
  return Object.assign({}, unit, { tasks: arr.map(function (t, i) { return Object.assign({}, t, { minutes: mins[i] }); }) });
}
function wizLocalUnits(w, p, sel, quota, tp) {
  const localItems = C.buildContent({ selected: [sel], goal: w.goal, dailyMinutes: p.minutes, target: Math.max(30, quota * p.minutes), depth: 2 });
  if (!localItems.length) return [];
  const groups = Array.from({ length: Math.max(1, quota) }, () => []);
  localItems.forEach((it, i) => { groups[Math.min(groups.length - 1, Math.floor(i * groups.length / localItems.length))].push(it); });
  return groups.filter(g => g.length).map(g => {
    const topic = g[0].topic || sel.name;
    return { topic: topic, point: topic, tasks: g.map((it, i) => {
      const kind = i === 0 ? 'learn' : (i === g.length - 1 ? 'output' : 'practice');
      return { kind: kind, title: wizCleanTitle(it.title), minutes: Math.max(5, Math.min(45, Number(it.minutes) || 10)) };
    }) };
  });
}

function cleanPlanName(goal) {
  let s = String(goal || '').replace(/[，。！？、,.!?\s]/g, '');
  for (let i = 0; i < 3; i++) {
    s = s.replace(/^(我想学|我想|我要学|我要|想学|想|要|准备|打算|计划|学习|学会|学完|学|练|练习)/, '');
    s = s.replace(/(三个月|两个月|一个月|半个月|一年半|半年|一年|[0-9一二三四五六七八九十]+个?(月|周|天|年))/g, '');
    s = s.replace(/(学会|学透|学完|搞懂|掌握|入门|精通|打基础|从零开始|从零|快速|系统)/g, '');
  }
  s = s.replace(/计划$/, '');
  return s;
}
function genPlanName(goal, stacks) {
  const S = C.getS();
  let base = cleanPlanName(goal).slice(0, 12);
  if (!base && stacks && stacks.length) base = String(stacks[0].name || '').replace(/计划$/, '').slice(0, 12);
  base = base || '新计划';
  if (!(S.cycles || []).some(c => c.name === base)) return base;
  let i = 1;
  let suffix = '（' + i + '）';
  while ((S.cycles || []).some(c => c.name === base.slice(0, Math.max(1, 7 - suffix.length)) + suffix)) {
    i++; suffix = '（' + i + '）';
  }
  return base.slice(0, Math.max(1, 7 - suffix.length)) + suffix;
}
function pickedOf(cands) {
  return (cands || []).filter(c => c.checked).map(c => ({
    name: c.name, weight: c.weight, color: c.color, templateKey: c.templateKey, stackIndex: c.stackIndex
  }));
}
function syncWeights(cands) {
  const picked = (cands || []).filter(c => c.checked);
  if (!picked.length) return;
  const total = picked.reduce((a, c) => a + (c.weight || 0), 0) || picked.length;
  picked.forEach(c => { c.weight = Math.round((c.weight || 1) / total * 100); });
  const diff = 100 - picked.reduce((a, c) => a + c.weight, 0);
  if (diff !== 0) picked[0].weight += diff;
}
function activeDaysOf(p) {
  let n = 0;
  const d0 = C.D.date(p.start);
  for (let i = 0; i < p.days; i++) { if (p.restDays.indexOf(C.D.addDays(d0, i).getDay()) < 0) n++; }
  return n;
}
function colorByName(w, name) {
  const c = (w.candidates || []).find(x => x.name === name);
  return (c && C.STACK_COLORS[c.color]) || '#4E7FB5';
}

function seqBadge(n) {
  const arr = ['①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩','⑪','⑫','⑬','⑭','⑮','⑯','⑰','⑱','⑲','⑳'];
  return n <= 20 ? arr[n - 1] : String(n);
}

Page({
  data: {
    step: 1,
    headTitle: '定目标', stepLabel: '第 1 / 4 步', steps: [],
    statusBar: 20, navRight: 12, navTitle: '新建计划', navStep: '1 / 4',
    bubText: BUB_DEFAULT, bubNote: BUB_NOTE, bubAva: '/assets/ava/ava-main.jpg', bubMood: '',
    goal: '', templates: [], templateKey: '', candidates: [],
    pickedCount: 0, pickedText: '0 / 5', canNext1: false, aiBusy: false, candEmptyText: '',
    loadTitle: '正在拆解知识栈…', loadSub: '', loadPct: 4, loadLine: '', aiNote: '', aiStateNote: '', waitLine: '', waitQuote: '',
    /* step 2 */
    name: '', start: '', today: '', startLabel: '', days: 30, minutes: 90, minutesLabel: '90 分钟 / 天', minutesPct: 46,
    restChips: [], restDaysLabel: '', weights: [], forecast: '', weightsPct: [], fcAva: '/assets/ava/ava-main.jpg',
    /* step 3 */
    aiFailed: false, failDetail: '',
    loading: false, topics: [], splitSummary: '', splitNote: '', toggleAllText: '取消全选',
    pieStyle: '', legend: [], totalMin: 0,
    /* step 4 */
    pvHint: '', weekHeads: [], calCells: [], monthLabel: '',
    pvHasSelection: false, pvTitle: '', pvMeta: '', pvItems: [], pvEmpty: '',
    pvCount: 0, pvLayoutText: '', pvOverNote: '', pvMood: '',
    pepText: '', pepAva: '/assets/ava/ava-main.jpg',
    dragActive: false, dragKey: '', hiKey: '', ghostX: 0, ghostY: 0,
    /* conflict sheet */
    conflictOpen: false, conflictMode: 'conflict', conflictHits: [], conflictRec: '', conflictRecLabel: '', conflictRecSub: '', conflictIntro: '',
    conflictRecMd: '', timelineCols: 0, timelineCells: [], timelineFrom: '', timelineTo: '',
    /* start picker */
    pickOpen: false, pickLabel: '', pickCells: [], pickMsg: '', pickBad: false, pickOk: false,
    /* exit confirm */
    confirmOpen: false, confirmTitle: '', confirmText: '', confirmOkText: '退出', confirmCancel: '继续填'
  },

  onLoad(options) {
    const w = this.newWiz();
    this._wiz = w;
    this._tree = null;
    this._pvRects = [];
    this._pick = null;
    let statusBar = 20, navRight = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBar = info.statusBarHeight || 20;
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb) navRight = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    this.setData({ templates: C.TEMPLATES.slice(), today: C.D.todayKey(), statusBar: statusBar, navRight: navRight });
    if (options && options.renew) {
      const ok = this.prefillFromCycle(decodeURIComponent(options.renew));
      if (ok) {
        this.setData({ goal: w.goal, templateKey: w.templateKey || '' });
        this.renderStep(2);
        return;
      }
    }
    this.renderStep(1);
  },
  /* 续订：用上期完成率加权预填（弱项加重），其余参数沿用上期，起始日默认明天 */
  suggestWeightsFor(cycle) {
    if (!cycle || !cycle.items || !cycle.items.length) return null;
    const byStack = {};
    cycle.items.forEach(i => {
      const b = byStack[i.stack] = byStack[i.stack] || { total: 0, done: 0, color: i.color, weight: 0 };
      b.total++;
      if (C.taskOf(i.id).status === 'done') b.done++;
    });
    (cycle.stacks || []).forEach(st => { if (byStack[st.name]) byStack[st.name].weight = st.weight; });
    const names = Object.keys(byStack);
    if (!names.length) return null;
    const each = Math.round(100 / names.length);
    const raw = names.map(n => {
      const b = byStack[n];
      const rate = b.total ? b.done / b.total : 0;
      const baseW = b.weight || each;
      return { name: n, from: baseW, rate: rate, color: b.color, to: Math.max(5, baseW * (1 + (1 - rate) * 0.25)) };
    });
    const sum = raw.reduce((a, x) => a + x.to, 0) || 1;
    raw.forEach(x => { x.to = Math.round(x.to / sum * 100); });
    const diff = 100 - raw.reduce((a, x) => a + x.to, 0);
    if (diff) raw[0].to += diff;
    return raw;
  },
  prefillFromCycle(cycleId) {
    const c = C.getCycle(cycleId);
    if (!c) return false;
    const sug = this.suggestWeightsFor(c);
    if (!sug) return false;
    const w = this._wiz;
    const D = C.D;
    const goal = c.goal || c.name;
    w.goal = goal; w.goalSent = goal; w.resolvedGoal = goal;
    const templateKey = (c.stacks && c.stacks[0] && c.stacks[0].templateKey) || C.resolveTemplate(goal, null) || null;
    w.templateKey = templateKey;
    w.candidates = sug.map((x, i) => {
      const old = (c.stacks || []).find(st => st.name === x.name) || {};
      return {
        id: 'pf_' + i, name: x.name, weight: x.to, color: x.color || old.color || 'blue',
        stackIndex: old.stackIndex != null ? old.stackIndex : i,
        templateKey: templateKey || '__generic__', topics: [], checked: true
      };
    });
    w.params = {
      name: '', nameLocked: false, start: D.key(D.addDays(D.today(), 1)),
      days: c.days || 30, minutes: C.clamp(c.minutes || 90, 30, 160),
      restDays: (c.restDays || [6, 0]).slice(), rhythm: c.rhythm || 'alternate', snapshot: null
    };
    w.params.name = genPlanName(goal, pickedOf(w.candidates));
    w.params.snapshot = w.candidates.map(x => ({ name: x.name, weight: x.weight }));
    w.step = 2;
    return true;
  },

  newWiz() {
    const today = C.D.todayKey();
    return {
      step: 1, goal: '', goalSent: '', templateKey: null, nameFromTpl: null, candidates: [],
      params: { name: '', nameLocked: false, start: today, days: 30, minutes: 90, restDays: [6, 0], rhythm: 'alternate', snapshot: null },
      split: null, preview: null, loading: false, pvMonth: today.slice(0, 7), pvDay: null, restMoveFrom: null, resolvedGoal: '',
      aiBusy: false, aiErr: '', aiNote: ''
    };
  },
  stepsData(step) { const arr = []; for (let i = 1; i <= 4; i++) arr.push({ n: i, on: i <= step }); return arr; },
  renderStep(n) {
    const w = this._wiz;
    w.step = n;
    this.stopSplitTree();
    this.setData({
      step: n, headTitle: ['', '定目标', '配置参数', '确认拆解', '计划预览'][n], stepLabel: '第 ' + n + ' / 4 步',
      navTitle: n === 4 ? '计划预览' : '新建计划', navStep: n + ' / 4',
      steps: this.stepsData(n), conflictOpen: false, pickOpen: false, confirmOpen: false,
      dragActive: false, dragKey: '', hiKey: '', ghostX: 0, ghostY: 0
    });
    if (n === 1) this.renderStep1();
    else if (n === 2) this.renderStep2();
    else if (n === 3) this.renderStep3();
    else this.renderStep4();
    try { wx.pageScrollTo({ scrollTop: 0, duration: 0 }); } catch (e) {}
    Tour.wizard(this, n);
  },

  /* ================= 第 1 步 ================= */
  renderStep1() {
    const w = this._wiz;
    const picked = w.candidates.filter(c => c.checked).length;
    let bubText = BUB_DEFAULT;
    if (w.aiBusy) bubText = '正在拆解知识栈，稍等…';
    else if (w.aiErr) bubText = w.aiErr;
    const mood = U.pickMood(bubText);
    const cands = w.candidates.map((c, i) => ({
      i: i, name: c.name, weight: c.weight, checked: c.checked,
      color: C.STACK_COLORS[c.color] || '#4E7FB5',
      meta: 'AI 推荐 · 建议比重 ' + c.weight + '%' + (c.topics && c.topics.length ? ' · ' + c.topics.length + ' 个知识点' : '')
    }));
    const candEmpty = w.aiBusy ? '阿拆正在拆解…' : (w.aiErr ? '没拆出知识栈，换个说法再发一次。' : '写完目标，点右边的发送键，我马上给你候选。');
    this.setData({
      bubText: bubText, bubNote: (!w.aiBusy && !w.aiErr) ? BUB_NOTE : '', bubMood: mood ? 'm-' + mood : '', bubAva: U.avatarFor(mood),
      aiBusy: !!w.aiBusy, goal: w.goal, templateKey: w.templateKey || '',
      templates: C.TEMPLATES.slice(), candidates: cands,
      pickedCount: picked, pickedText: picked + ' / 5', candEmptyText: candEmpty,
      canNext1: picked > 0 && !!w.goalSent && w.goalSent === w.goal
    });
  },
  applyLocalCandidates(goal, key) {
    const w = this._wiz;
    if (!key) key = C.resolveTemplate(goal, null);
    w.goal = goal; w.goalSent = goal; w.templateKey = key; w.resolvedGoal = goal;
    w.aiErr = ''; w.aiBusy = false;
    w.candidates = C.candidateStacks(key || null, goal).map((c, i) => Object.assign(c, { checked: i < 5 }));
    syncWeights(w.candidates);
    if (key) {
      const label = (C.TEMPLATES.find(x => x.key === key) || {}).label || (C.LIB[key] || {}).label || '';
      w.params.name = String(label).slice(0, 12);
      w.params.nameLocked = true; w.nameFromTpl = key;
    } else {
      w.params.name = genPlanName(goal, pickedOf(w.candidates));
      w.params.nameLocked = false; w.nameFromTpl = null;
    }
  },
  onGoalInput(e) {
    const v = String(e.detail.value || '').slice(0, 60);
    this._wiz.goal = v;
    this.setData({ goal: v, canNext1: false });
  },
  onGoalSend() {
    const w = this._wiz;
    const goal = String(w.goal || '').trim();
    if (!goal) { U.toast('先写一句学习目标，我才知道往哪儿拆'); return; }
    if (w.aiBusy) { U.toast('阿拆还在拆知识栈，稍等一下'); return; }
    const key = C.resolveTemplate(goal, null);
    const sig = this._goalSig = (this._goalSig || 0) + 1;
    if (key) { this.applyLocalCandidates(goal, key); this.renderStep1(); return; }
    if (goal.length < 2 || BAD_GOAL_RE.test(goal)) {
      w.goal = goal; w.goalSent = ''; w.candidates = []; w.templateKey = null; w.aiErr = '当前无法拆解知识栈，请输入合理的目标哦'; w.aiBusy = false;
      this.renderStep1();
      return;
    }
    w.goal = goal; w.aiBusy = true; w.aiErr = ''; w.goalSent = ''; w.candidates = []; w.templateKey = null; w.nameFromTpl = null;
    this.renderStep1();
    Cloud.aiStacks(goal).then((r) => {
      if (!this._wiz || this._goalSig !== sig) return;
      const w2 = this._wiz;
      w2.aiBusy = false;
      if (r && r.ok && r.valid && Array.isArray(r.stacks) && r.stacks.length) {
        const palette = (C.COLOR_KEYS && C.COLOR_KEYS.length) ? C.COLOR_KEYS : ['blue', 'orange', 'sage', 'gold', 'ink', 'clay'];
        w2.candidates = r.stacks.slice(0, 5).map((s, i) => ({
          id: 'cand_' + i, name: s.name, weight: s.weight, color: palette[i % palette.length],
          stackIndex: i, templateKey: '__generic__', topics: s.topics || [], checked: true, ai: true
        }));
        syncWeights(w2.candidates);
        w2.goalSent = goal; w2.templateKey = null; w2.nameFromTpl = null;
        w2.params.nameLocked = false;
        w2.params.name = genPlanName(goal, pickedOf(w2.candidates));
        this.renderStep1();
        return;
      }
      if (r && r.ok && r.valid === false) {
        w2.candidates = []; w2.goalSent = ''; w2.aiErr = '当前无法拆解知识栈，请输入合理的目标哦';
        this.renderStep1();
        return;
      }
      this.applyLocalCandidates(goal, null);
      this.renderStep1();
      U.toast('AI 没连上（' + ((r && r.error) || '网络异常') + '），这次先用本地候选');
    }).catch((err) => {
      if (!this._wiz || this._goalSig !== sig) return;
      this._wiz.aiBusy = false;
      this.applyLocalCandidates(goal, null);
      this.renderStep1();
      U.toast('AI 没连上（' + String((err && err.errMsg) || err || '网络异常') + '），这次先用本地候选');
    });
  },
  onTemplateTap(e) {
    const key = e.currentTarget.dataset.key;
    const lib = C.LIB[key];
    if (!lib) return;
    const w = this._wiz;
    this._goalSig = (this._goalSig || 0) + 1;
    w.aiBusy = false; w.aiErr = '';
    const label = (C.TEMPLATES.find(x => x.key === key) || {}).label || lib.label || lib.goal || '';
    w.goal = label; w.goalSent = label; w.templateKey = key; w.resolvedGoal = label;
    w.candidates = C.candidateStacks(key, label).map((c, i) => Object.assign(c, { checked: i < 5 }));
    syncWeights(w.candidates);
    w.params.name = String(label).slice(0, 12);
    w.params.nameLocked = true; w.nameFromTpl = key;
    this.renderStep1();
    U.toast('已带入「' + (lib.label || label) + '」的模板');
  },
  onCandTap(e) {
    const w = this._wiz;
    const i = Number(e.currentTarget.dataset.i);
    const c = w.candidates[i];
    if (!c) return;
    if (!c.checked && w.candidates.filter(x => x.checked).length >= 5) { U.toast('最多 5 个，学太分散反而难见效'); return; }
    c.checked = !c.checked;
    syncWeights(w.candidates);
    this.renderStep1();
  },
  onNext1() {
    const w = this._wiz;
    const goal = String(w.goal || '').trim();
    if (!goal) { U.toast('先写一句学习目标，我才知道往哪儿拆'); return; }
    if (w.aiBusy) { U.toast('阿拆还在拆知识栈，稍等一下'); return; }
    const picked = w.candidates.filter(c => c.checked);
    if (!picked.length) { U.toast(w.aiErr ? w.aiErr : (w.candidates.length ? '至少选一个知识栈，才能继续配置参数' : '先点右边的发送键，让阿拆拆成知识栈')); return; }
    if (w.goalSent !== goal) { U.toast('先点输入框右边的「拆解」，让阿拆拆成知识栈'); return; }
    if (!w.params.name || (!w.params.nameLocked && w.nameFromTpl !== goal)) w.params.name = genPlanName(goal, picked);
    w.params.snapshot = picked.map(c => ({ name: c.name, weight: c.weight }));
    this.renderStep(2);
  },
  onBack() {
    const w = this._wiz;
    if (w.step === 3 && w.loading) { this._splitToken = (this._splitToken || 0) + 1; w.loading = false; this.renderStep(2); return; }
    if (w.step > 1) this.renderStep(w.step - 1);
  },

  /* ================= 第 2 步 ================= */
  renderStep2() {
    const w = this._wiz;
    const p = w.params;
    const today = C.D.todayKey();
    if (!p.start || p.start < today) p.start = today;
    const picked = w.candidates.filter(c => c.checked);
    const lib = w.templateKey ? C.LIB[w.templateKey] : null;
    const fc = C.forecastText(activeDaysOf(p), p.minutes, lib ? lib.levels : null);
    this.setData({
      name: p.name, start: p.start, today: today,
      startLabel: C.D.mdCN(p.start) + ' ' + C.D.weekCN(p.start),
      days: p.days, minutes: p.minutes, minutesLabel: p.minutes + ' 分钟 / 天',
      minutesPct: (p.minutes - 30) / 130 * 100,
      restChips: [1, 2, 3, 4, 5, 6, 0].map(dw => ({ dw: dw, label: DAY_NAMES[dw], on: p.restDays.indexOf(dw) >= 0 })),
      restDaysLabel: p.restDays.map(d => DAY_NAMES[d]).join('/'),
      weights: picked.map((c, i) => ({ i: i, name: c.name, weight: c.weight, color: C.STACK_COLORS[c.color] || '#4E7FB5' })),
      forecast: fc.text, fcAva: '/assets/ava/ava-main.jpg'
    });
  },
  onNameInput(e) {
    const p = this._wiz.params;
    let v = String(e.detail.value || '').slice(0, 12);
    p.name = v; p.nameLocked = true;
    this.setData({ name: v });
  },
  onNameBlur(e) {
    const w = this._wiz, p = w.params;
    if (!String(e.detail.value || '').trim()) {
      p.nameLocked = false;
      p.name = genPlanName(w.goal, w.candidates.filter(c => c.checked));
      this.setData({ name: p.name });
      U.toast('名称清空后会自动重新生成');
    }
  },
  onStartChange(e) {
    const w = this._wiz;
    let v = e.detail.value || C.D.todayKey();
    const today = C.D.todayKey();
    if (v < today) { v = today; U.toast('起始日不能早于今天，已改回今天'); }
    w.params.start = v;
    this.renderStep2();
  },
  onDaysInput(e) {
    const w = this._wiz;
    let v = parseInt(String(e.detail.value || '').replace(/\D/g, ''), 10);
    if (isNaN(v)) { this.setData({ days: e.detail.value }); return; }
    if (v > 90) { v = 90; this.setData({ days: 90 }); U.toast('期限 7~90 天，已截回 90'); }
    else this.setData({ days: v });
    w.params.days = v;
    this.refreshForecast();
  },
  onDaysBlur(e) {
    const w = this._wiz; const p = w.params;
    let v = parseInt(String(e.detail.value || '').replace(/\D/g, ''), 10);
    if (isNaN(v) || v < 7) { v = 7; U.toast('期限 7~90 天，已修正为 7'); }
    if (v > 90) v = 90;
    p.days = v;
    this.setData({ days: v });
    this.refreshForecast();
  },
  onMinutesChange(e) {
    const w = this._wiz;
    w.params.minutes = C.clamp(Math.round(Number(e.detail.value) || 30), 30, 160);
    this.renderStep2();
  },
  onRestTap(e) {
    const w = this._wiz;
    const dw = Number(e.currentTarget.dataset.dw);
    const p = w.params;
    const i = p.restDays.indexOf(dw);
    if (i >= 0) p.restDays.splice(i, 1);
    else if (p.restDays.length >= 6) { U.toast('至少要留一天活跃日，不能一周七天全休'); return; }
    else p.restDays.push(dw);
    this.renderStep2();
  },
  onWeightChange(e) {
    const w = this._wiz;
    const i = Number(e.currentTarget.dataset.i);
    const picked = w.candidates.filter(c => c.checked);
    if (!picked[i]) return;
    const v = C.clamp(Number(e.detail.value) || 0, 0, 95);
    picked[i].weight = v;
    const others = picked.filter((_, j) => j !== i);
    const restSum = others.reduce((a, c) => a + c.weight, 0) || others.length;
    const left = 100 - v;
    others.forEach(c => { c.weight = Math.max(0, Math.round(left * (c.weight || 1) / restSum)); });
    const diff = 100 - picked.reduce((a, c) => a + c.weight, 0);
    if (diff !== 0) {
      const target = picked.find((c, j) => j !== i && c.weight + diff >= 0) || picked[i];
      target.weight += diff;
    }
    this.renderStep2();
  },
  onResetWeights() {
    const w = this._wiz, p = w.params;
    const snap = p.snapshot || [];
    w.candidates.filter(c => c.checked).forEach(c => {
      const s = snap.find(x => x.name === c.name);
      if (s) c.weight = s.weight;
    });
    syncWeights(w.candidates);
    this.renderStep2();
    U.toast('已回到选栈那一刻的比重');
  },
  refreshForecast() {
    const w = this._wiz, p = w.params;
    if (!(p.days >= 1)) return;
    const lib = w.templateKey ? C.LIB[w.templateKey] : null;
    const fc = C.forecastText(activeDaysOf(p), p.minutes, lib ? lib.levels : null);
    this.setData({ forecast: fc.text });
  },
  onNext2() {
    const w = this._wiz, p = w.params;
    const miss = [];
    if (!String(p.name || '').trim()) miss.push('计划名称');
    if (!p.start) miss.push('起始日期');
    if (!p.days) miss.push('学习期限');
    if (!p.minutes) miss.push('每日投入');
    if (miss.length) { U.toast('还差：' + miss.join('、') + '，填完才能往下走'); return; }
    const S = C.getS();
    if (p.days < 7 || p.days > 90) { U.toast('期限要在 7~90 天之间'); return; }
    if ((S.cycles || []).some(c => c && c.name === String(p.name || '').trim())) {
      U.toast('已有同名计划「' + p.name + '」，换个名字再往下走'); return;
    }
    if (activeDaysOf(p) < 1) { U.toast('至少要留一天工作日，不能全休'); return; }
    p.name = String(p.name || '').trim();
    w.preview = null;
    w.aiNote = '';
    this.startSplit();
  },
  startSplit(reuseToken) {
    const w = this._wiz, p = w.params;
    const picked = pickedOf(w.candidates);
    if (!picked.length) return;
    w.split = null; w.preview = null; w.loading = true; w.aiNote = ''; w.aiFailed = false; w.failDetail = '';
    const token = this._splitToken = (this._splitToken || 0) + 1;
    /* 同一计划的所有批次/重试共用一个 planToken；云函数按它去重、计 5 个计划/天上限 */
    if (!reuseToken || !w.planToken) w.planToken = 'pt_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000000).toString(36);
    const initQuotas = wizUnitQuotas(picked, activeDaysOf(p));
    const initUnits = initQuotas.reduce((a, b) => a + b, 0) || 1;
    const line = 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 0/' + initUnits + ' 个学习单元';
    this.setData({
      loadTitle: line, loadLine: line,
      loadSub: '每个知识栈按学习单元分小批生成（每批最多 2 个）',
      loadPct: 4, aiNote: '', aiStateNote: '', aiFailed: false, failDetail: ''
    });
    const wi = wizWaitInfo(activeDaysOf(p), p.minutes);
    this._waitQuoteIdx = 0;
    if (this._waitQuoteTimer) { clearInterval(this._waitQuoteTimer); this._waitQuoteTimer = null; }
    this.setData({
      waitLine: '计划总时长约 ' + wi.hours + ' 小时 · 整份拆解预计约 ' + wi.minutes + ' 分钟',
      waitQuote: WIZ_WAIT_QUOTES[0]
    });
    this._waitQuoteTimer = setInterval(() => {
      if (!this.data.loading) { clearInterval(this._waitQuoteTimer); this._waitQuoteTimer = null; return; }
      this._waitQuoteIdx = (this._waitQuoteIdx + 1) % WIZ_WAIT_QUOTES.length;
      this.setData({ waitQuote: WIZ_WAIT_QUOTES[this._waitQuoteIdx] });
    }, 30000);
    this.renderStep(3);
    setTimeout(() => this.initSplitTree(), 80);
    this.runSplit(token);
  },
  async runSplit(token) {
  const w = this._wiz, p = w.params;
  const picked = pickedOf(w.candidates);
  const activeN = activeDaysOf(p);
  const quotas = wizUnitQuotas(picked, activeN);
  const need = {}; picked.forEach((s, i) => { need[s.name] = quotas[i] || 0; });
  const results = new Array(picked.length);
  const runTag = Date.now().toString(36) + Math.floor(Math.random() * 10000).toString(36);
  let cursor = 0, lastAiErr = '', planLimitHit = false;
  const totalUnits = quotas.reduce((a, b) => a + b, 0) || 1;
  const progressByStack = new Array(picked.length).fill(0);
  const activeStacks = {};
  this._activeUnitStacks = activeStacks;
  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= picked.length) return;
      const sel = picked[idx];
      const quota = Math.max(0, need[sel.name] || 0);
      if (!quota) { results[idx] = { sel: sel, idx: idx, units: [], failed: false }; continue; }
      const tp = wizUnitType(w.goal, w.templateKey, sel.name);
      activeStacks[sel.name] = true;
      this._treeSyncProgress(progressByStack, quotas, picked);
      let units = [], tries = 0;
      while (units.length < quota && tries < 4 && !planLimitHit) {
        if (this._splitToken !== token || !this._wiz || this._wiz.step !== 3) return;
        const want = Math.min(2, quota - units.length);
        let r = null;
        try {
          r = await Cloud.aiUnits({
            planToken: w.planToken,
            goal: w.goal, stackName: sel.name, units: want, dailyMinutes: p.minutes,
            offset: units.length, refPoints: [], prevPoints: units.map(u => u.point).slice(-8),
            typeLabel: tp.typeLabel, kindLabels: tp.labels, isMusic: tp.isMusic
          });
        } catch (e) { r = null; }
        if (this._splitToken !== token || !this._wiz || this._wiz.step !== 3) return;
        if (r && (r.error === 'AI_PLAN_DAILY_LIMIT' || r.reason === 'AI_PLAN_DAILY_LIMIT')) {
          planLimitHit = true; lastAiErr = 'AI_PLAN_DAILY_LIMIT';
          return;
        }
        if (planLimitHit) return;
        let boxed = null;
        if (r && r.ok && r.valid && Array.isArray(r.units) && r.units.length) {
          const take = r.units.slice(0, want);
          const tb = [];
          for (const u of take) {
            const fitted = wizTimeboxUnit(u, p.minutes);
            if (!fitted) { tb.length = 0; break; }
            tb.push(fitted);
          }
          if (tb.length) boxed = tb;
        }
        if (boxed) {
          units = units.concat(boxed);
          tries = 0;
          progressByStack[idx] = units.length;
          const batchDoneUnits = progressByStack.reduce((a, b) => a + (b || 0), 0);
          this.setData({
            loadTitle: 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 ' + batchDoneUnits + '/' + totalUnits + ' 个学习单元',
            loadLine: 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 ' + batchDoneUnits + '/' + totalUnits + ' 个学习单元',
            loadSub: units.length < quota ? ('正在拆「' + sel.name + '」第 ' + (Math.floor(units.length / 3) + 1) + ' 批 · 本栈 ' + units.length + '/' + quota + ' 个单元') : ('「' + sel.name + '」单元已齐 ' + quota + ' 个'),
            loadPct: Math.max(4, Math.min(99, Math.round(batchDoneUnits / totalUnits * 100)))
          });
          this._treeSyncProgress(progressByStack, quotas, picked);
        } else {
          tries++;
          lastAiErr = (r && r.ok && r.valid && Array.isArray(r.units) && r.units.length) ? 'TIMEBOX_FAIL' : (r ? (r.error || r.reason || 'EMPTY') : 'NETWORK');
          try { console.warn('[ai.units] 失败', sel.name, '第', tries, '次', lastAiErr); } catch (e) {}
          await new Promise(function (res) { setTimeout(res, 700); });
        }
      }
      const failed = units.length < quota;
      units = units.slice(0, quota);
      results[idx] = { sel: sel, idx: idx, units: units, failed: failed };
      delete activeStacks[sel.name];
      progressByStack[idx] = units.length;
      const doneUnits = progressByStack.reduce((a, b) => a + (b || 0), 0);
      this.setData({
        loadTitle: 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 ' + doneUnits + '/' + totalUnits + ' 个学习单元',
        loadLine: 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 ' + doneUnits + '/' + totalUnits + ' 个学习单元',
        loadSub: failed ? ('「' + sel.name + '」没有拆完') : ('已完成「' + sel.name + '」' + quota + ' 个单元'),
        loadPct: Math.max(4, Math.min(99, Math.round(doneUnits / totalUnits * 100)))
      });
      this._treeSyncProgress(progressByStack, quotas, picked);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, picked.length) }, () => worker()));
  if (this._splitToken !== token || !this._wiz || this._wiz.step !== 3) return;
  if (planLimitHit) {
    w.loading = false; w.split = null; w.preview = null; w.planToken = '';
    if (this._waitQuoteTimer) { clearInterval(this._waitQuoteTimer); this._waitQuoteTimer = null; }
    this.renderStep(2);
    wx.showModal({
      title: '今日 AI 拆解次数已用完',
      content: '每人每天可 AI 拆解 5 个新计划，明天 0 点重置。已经建好的计划不受影响。',
      showCancel: false, confirmText: '知道了'
    });
    return;
  }
  const failedNames = [];
  picked.forEach(function (s, i) {
    const rr = results[i];
    if (!rr || rr.failed || (rr.units || []).length < (quotas[i] || 0)) failedNames.push(s.name);
  });
  if (failedNames.length) {
    w.loading = false;
    w.aiFailed = true;
    w.failDetail = '有 ' + failedNames.length + ' 个知识栈没有拆完：' + failedNames.join('、');
    w.split = null; w.preview = null; w.aiNote = '';
    if (this._waitQuoteTimer) { clearInterval(this._waitQuoteTimer); this._waitQuoteTimer = null; }
    this.stopSplitTree();
    this.setData({ loading: false, aiFailed: true, failDetail: w.failDetail, step: 3 });
    this.renderStep(3);
    return;
  }
  const items = [], topicIds = {}, topicSeq = {}, stackTopicCount = {};
  let order = 0;
  results.forEach((rr) => {
    if (!rr) return;
    const sel = rr.sel, idx = rr.idx;
    const tp = wizUnitType(w.goal, w.templateKey, sel.name);
    rr.units.forEach((rawUnit, ui) => {
      const unit = wizTimeboxUnit(rawUnit, p.minutes) || rawUnit;
      const topicName = wizCleanKpLabel(unit.topic || unit.point || '核心概念', w.goal, sel.name, w.params && w.params.name);
      const tidKey = idx + '_' + topicName;
      if (!topicIds[tidKey]) {
        topicIds[tidKey] = 'tp_' + runTag + '_' + idx + '_' + C.hashStr(topicName);
        topicSeq[tidKey] = 0;
        stackTopicCount[idx] = (stackTopicCount[idx] || 0) + 1;
      }
      const topicId = topicIds[tidKey];
      const unitId = 'u_' + runTag + '_' + idx + '_' + ui;
      (unit.tasks || []).forEach((task) => {
        const kind = ['learn', 'practice', 'output', 'wrap'].indexOf(task.kind) >= 0 ? task.kind : 'practice';
        topicSeq[tidKey]++;
        items.push({
          id: 'it_' + unitId + '_' + order,
          order: order++,
          stack: sel.name, stackIndex: idx, color: sel.color,
          topicId: topicId, topic: topicName, stackTopicOrder: stackTopicCount[idx] - 1, seq: topicSeq[tidKey],
          title: wizCleanTitle(task.title), minutes: Math.max(5, Math.min(45, Math.round(Number(task.minutes) || 10))),
          unitId: unitId, kind: kind, kindLabel: tp.labels[kind] || tp.labels.practice,
          typeLabel: tp.typeLabel, point: unit.point || topicName
        });
        if (!items[items.length - 1].title) items[items.length - 1].title = tp.labels[kind] + '：' + topicName;
      });
    });
  });
  const cfg = { selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm };
  const resPack = items.some(i => i.unitId) ? C.packUnits(cfg, items) : C.pack(cfg, items);
  w.aiNote = '';
  w.aiFailed = false; w.failDetail = '';
  w.split = { items: items, topics: C.buildTopicList(items), rounds: 1, res: resPack, excluded: {}, ai: true, aiLocal: 0 };
  w.loading = false;
  if (this._waitQuoteTimer) { clearInterval(this._waitQuoteTimer); this._waitQuoteTimer = null; }
  this.renderStep(3);
},
  onRetrySplit() {
    const w = this._wiz;
    if (!w || w.loading) return;
    if (!w.planToken) { this.startSplit(); return; }
    this.startSplit(true);
  },
  ensureSplit() {
    const w = this._wiz, p = w.params;
    const picked = pickedOf(w.candidates);
    if (!picked.length) return;
    if (!p.name) p.name = genPlanName(w.goal, picked);
    const lib = w.templateKey ? C.LIB[w.templateKey] : null;
    const lv = C.levelFor(activeDaysOf(p) * p.minutes / 60, lib ? lib.levels : null);
    let depth = 2;
    if (lv && lv.all) {
      const idx = lv.hit ? lv.all.indexOf(lv.hit) : -1;
      depth = C.clamp(Math.round(idx * 0.7), 0, 2);
    }
    const plan = C.planCycle({
      goal: w.goal, selected: picked, start: p.start, days: p.days,
      restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm, depth: depth
    });
    w.split = { items: plan.items, topics: C.buildTopicList(plan.items), rounds: plan.round, res: plan.res, log: plan.log, excluded: {} };
  },

  /* ================= 第 3 步 ================= */
  renderStep3() {
    const w = this._wiz;
    const p = w.params;
    const pickedAll = w.candidates.filter(c => c.checked);
    const goalMeta = {
      goal: w.goal, days: p.days, minutes: p.minutes,
      restDaysLabel: p.restDays.map(d => DAY_NAMES[d]).join('/')
    };
    if (w.loading) {
      const n = pickedAll.length || 1;
      let line = this.data.loadLine || this.data.loadTitle || '';
      if (!line) line = 'AI 正在拆解 ' + n + ' 个知识栈 · 已完成 0/' + n;
      this.setData(Object.assign({ loading: true, step: 3, aiFailed: false, failDetail: '', loadLine: line }, goalMeta));
      return;
    }
    if (w.aiFailed) {
      this.setData(Object.assign({ loading: false, step: 3, aiFailed: true, failDetail: w.failDetail || '' }, goalMeta));
      return;
    }
    const sp = w.split;
    if (!sp) { this.setData(Object.assign({ loading: true, step: 3, aiFailed: false }, goalMeta)); return; }
    this.stopSplitTree();
    const excluded = sp.excluded || {};
    const topics = sp.topics.map(t => {
      const items = sp.items.filter(x => x.topicId === t.id);
      const on = !excluded[t.id];
      const first = items[0] || {};
      const last = items[items.length - 1] || {};
      return {
        id: t.id, name: t.name, stack: t.stack, color: colorByName(w, t.stack), on: on,
        count: items.length, min: items.reduce((a, x) => a + x.minutes, 0),
        meta: t.stack + ' · ' + items.length + ' 个任务项 · 顺序号 ' + first.seq + '~' + last.seq,
        peek: first.title ? (first.seq + '. ' + first.title + ' · ' + first.minutes + 'min' + (items.length > 1 ? ' 等 ' + items.length + ' 项' : '')) : ''
      };
    });
    const onN = topics.filter(t => t.on).length;
    const totalItems = sp.items.filter(i => !excluded[i.topicId]).length;
    const minByStack = {};
    sp.items.forEach(i => { if (!excluded[i.topicId]) minByStack[i.stack] = (minByStack[i.stack] || 0) + i.minutes; });
    const sumMin = Object.keys(minByStack).reduce((a, k) => a + minByStack[k], 0) || 0;
    let acc = 0;
    const segs = [];
    const legend = [];
    Object.keys(minByStack).filter(k => minByStack[k] > 0).forEach(k => {
      const a0 = acc / sumMin * 360;
      acc += minByStack[k];
      const a1 = acc / sumMin * 360;
      const col = colorByName(w, k);
      segs.push(col + ' ' + a0.toFixed(1) + 'deg ' + a1.toFixed(1) + 'deg');
      legend.push({ name: k, color: col, pct: Math.round(minByStack[k] / sumMin * 100) });
    });
    const usedAi = sp.ai || (sp.aiLocal != null && sp.aiLocal < pickedAll.length);
    let note = '每项约 ' + (p.minutes <= 45 ? '5~' + (p.minutes + 3) : '5~48') + ' 分钟 · 已经试装过一遍，排得下（' +
      (usedAi ? 'AI 拆解' : '校准 ' + sp.rounds + ' 轮');
    if (sp.res.leftMinutes > 0) note += '，还有 ' + sp.res.leftMinutes + ' 分钟没塞进去';
    if (sp.res.tailEmpty > 1) note += '，末尾空 ' + sp.res.tailEmpty + ' 天';
    note += '）';
    let aiStateNote = sp.ai ? '以上是 AI 拆解的结果（分钟已按预算校准）' : '以上是本地拆解的结果（AI 没拆成功）';
    if (w.aiNote) aiStateNote = w.aiNote + ' · ' + aiStateNote;
    this.setData(Object.assign({
      loading: false, step: 3, aiFailed: false, failDetail: '', topics: topics,
      splitSummary: '拆解结果 · ' + onN + ' 个知识点 · ' + totalItems + ' 项任务',
      splitNote: note, toggleAllText: onN === sp.topics.length ? '取消全选' : '全选',
      pieStyle: 'background: conic-gradient(' + (segs.join(', ') || '#ECE7DD 0deg 360deg') + ');',
      legend: legend, totalMin: sumMin, aiStateNote: aiStateNote
    }, goalMeta));
  },
  onTopicTap(e) {
    const w = this._wiz, sp = w.split;
    const id = e.currentTarget.dataset.id;
    sp.excluded = sp.excluded || {};
    if (sp.excluded[id]) delete sp.excluded[id]; else sp.excluded[id] = true;
    if (sp.topics.every(t => sp.excluded[t.id])) {
      delete sp.excluded[id];
      U.toast('至少留一个知识点');
      return;
    }
    this.renderStep3();
  },
  onToggleAll() {
    const w = this._wiz, sp = w.split;
    const all = sp.topics.every(t => !(sp.excluded || {})[t.id]);
    sp.excluded = {};
    if (all) {
      sp.topics.forEach(t => { sp.excluded[t.id] = true; });
      delete sp.excluded[sp.topics[0].id];
    }
    this.renderStep3();
  },
  onToPreview() {
    const w = this._wiz;
    if (!w.split) return;
    this.buildPreview();
    this.renderStep(4);
  },
  buildPreview() {
    const w = this._wiz, p = w.params;
    const picked = pickedOf(w.candidates);
    const excluded = (w.split && w.split.excluded) || {};
    const items = w.split.items.filter(i => !excluded[i.topicId]);
    const cfgPack = { selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm };
    const plan = items.some(i => i.unitId) ? C.packUnits(cfgPack, items) : C.pack(cfgPack, items);
    const schedule = {};
    plan.days.forEach(d => { if (d.items.length) schedule[d.key] = d.items.map(i => i.id); });
    w.preview = {
      items: items, schedule: schedule, restDays: p.restDays.slice(), restOverride: {},
      days: p.days, start: p.start, minutes: p.minutes, stacks: picked, rhythm: p.rhythm,
      topics: w.split.topics.filter(t => !excluded[t.id]), res: plan
    };
    w.pvMonth = p.start.slice(0, 7);
    w.pvDay = null;
    w.restMoveFrom = null;
  },

  /* ================= 第 4 步 ================= */
  renderStep4() {
    const w = this._wiz, pv = w.preview, p = w.params;
    if (!pv) { this.buildPreview(); return this.renderStep4(); }
    const pvEnd = C.D.key(C.D.addDays(C.D.date(pv.start), pv.days - 1));
    const today = C.D.todayKey();
    const parts = w.pvMonth.split('-').map(Number);
    const y = parts[0], m = parts[1];
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push({ id: 'b' + i, blank: true });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = C.D.key(new Date(y, m - 1, d));
      const inRange = key >= pv.start && key <= pvEnd;
      const ids = pv.schedule[key] || [];
      const items = ids.map(id => pv.items.find(x => x.id === id)).filter(Boolean);
      const rest = inRange && C.isRest(pv, key);
      const used = items.reduce((a, x) => a + x.minutes, 0);
      cells.push({
        id: key, blank: false, key: key, d: d, out: !inRange, rest: rest,
        has: items.length > 0 && !rest, over: used > pv.minutes * 1.2,
        color: items.length ? (C.STACK_COLORS[(items[0] || {}).color] || '#4E7FB5') : '',
        today: key === today, selected: key === w.pvDay
      });
    }
    const legend = pv.stacks.map(s => ({ name: s.name, color: C.STACK_COLORS[s.color] || '#4E7FB5' }));
    const stat = pv.res || {};
    const total = pv.items.reduce((a, i) => a + i.minutes, 0) || 1;
    const layoutText = (stat.activeDays || 0) + ' 个活跃日上：' +
      pv.stacks.map(st => {
        const mm = pv.items.filter(i => i.stack === st.name).reduce((a, i) => a + i.minutes, 0);
        return '「' + st.name + '」' + Math.round(mm / total * 100) + '%';
      }).join('，') + '。';
    const overNote = stat.overDays ? '标红的 ' + stat.overDays + ' 天装多了，把休息日往那几天拖一拖就能匀开。' : '';
    const fullPep = '共 ' + pv.items.length + ' 项，铺在 ' + layoutText + overNote;
    const mood = U.pickMood(fullPep);
    let pvHasSelection = false, pvTitle = '', pvMeta = '', pvItems = [], pvEmpty = '';
    if (w.pvDay) {
      pvHasSelection = true;
      const items = (pv.schedule[w.pvDay] || []).map(id => pv.items.find(x => x.id === id)).filter(Boolean);
      const rest = C.isRest(pv, w.pvDay);
      const used = items.reduce((a, x) => a + x.minutes, 0);
      const over = used > pv.minutes;
      pvTitle = C.D.mdCN(w.pvDay) + ' ' + C.D.weekCN(w.pvDay);
      pvMeta = rest ? '休息日 · 不排任务' : (items.length + ' 项 · ' + used + ' 分钟' + (over ? ' · 超出 ' + (used - pv.minutes) : ' · 弹性 ' + (pv.minutes - used)));
      pvItems = items.map(it => ({
        id: it.id, seq: it.seq, seqBadge: seqBadge(it.seq), title: it.title, topic: it.topic, minutes: it.minutes,
        color: C.STACK_COLORS[it.color] || '#4E7FB5'
      }));
      pvEmpty = rest ? '这天休息，没有任务。' : '这天没有排任务。';
    }
    this.setData({
      loading: false, step: 4,
      monthLabel: m + ' 月', calCells: cells, legend: legend,
      pvHasSelection: pvHasSelection, pvTitle: pvTitle, pvMeta: pvMeta, pvItems: pvItems, pvEmpty: pvEmpty,
      pvCount: pv.items.length, pvLayoutText: layoutText, pvOverNote: overNote,
      pepText: fullPep, pepAva: U.avatarFor(mood), pvMood: mood ? 'm-' + mood : '',
      dragActive: false, dragKey: '', hiKey: '', ghostX: 0, ghostY: 0
    });
  },
  onPvMonth(e) {
    const w = this._wiz;
    const d = Number(e.currentTarget.dataset.d) || 0;
    const [y, m] = w.pvMonth.split('-').map(Number);
    const dt = new Date(y, m - 1 + d, 1);
    w.pvMonth = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
    w.pvDay = null;
    this.renderStep4();
  },
  onRestCancel() {
    const w = this._wiz;
    w.restMoveFrom = null;
    this.renderStep4();
  },
  onPvDayTap(e) {
    if (Date.now() - (this._justDraggedAt || 0) < 350) return;
    const w = this._wiz, pv = w.preview;
    const key = e.currentTarget.dataset.key;
    if (!key || !pv) return;
    if (key < pv.start || key > C.D.key(C.D.addDays(C.D.date(pv.start), pv.days - 1))) return;
    if (w.restMoveFrom) {
      if (key === w.restMoveFrom) { w.restMoveFrom = null; w.pvDay = key; this.renderStep4(); return; }
      if (C.isRest(pv, key)) { w.restMoveFrom = key; w.pvDay = key; this.renderStep4(); return; }
      const res = C.moveRestDay(pv, w.restMoveFrom, key);
      if (!res.ok) { U.toast(res.msg || '这里挪不了'); return; }
      w.restMoveFrom = null; w.pvDay = key;
      this.renderStep4();
      U.toast('休息日挪到 ' + C.D.mdCN(key) + '，中间的任务按顺序顺移' + (res.norm ? '，' + res.norm + ' 天转为休息日' : ''));
      return;
    }
    if (C.isRest(pv, key)) {
      w.restMoveFrom = key; w.pvDay = key;
      this.renderStep4();
      return;
    }
    w.pvDay = (w.pvDay === key) ? null : key;
    this.renderStep4();
  },
  /* 未归档（在读 + 待读）的书最多 8 本，对应书架 8 种颜色，避免同色 */
  bookLimitReached() {
    const S = C.getS();
    const n = (S.cycles || []).filter(c => c && c.status !== 'archived').length;
    if (n >= 8) { U.toast('未归档的书最多同时 8 本，先归档或删掉一本再加'); return true; }
    return false;
  },
  onEnable() {
    const w = this._wiz, p = w.params, pv = w.preview;
    if (!pv || !pv.items.length) { U.toast('还没有可用的任务项'); return; }
    if (this.bookLimitReached()) return;
    if (!p.start || p.start < C.D.todayKey()) {
      p.start = C.D.todayKey();
      this.buildPreview();
      this.renderStep4();
      return this.onEnable();
    }
    if (!C.startFits(p.days, p.start, null)) { this.openConflict(); return; }
    this.commitPlan(p.start);
  },
  openConflict() {
    const w = this._wiz, p = w.params;
    const today = C.D.todayKey();
    const rec = C.findFreeStart(p.days, today, null);
    const end = C.D.key(C.D.addDays(C.D.date(p.start), p.days - 1));
    const hits = C.overlapList(p.start, end, null).map(c => ({
      name: c.name, range: C.D.md(c.start) + ' – ' + C.D.md(C.cycleEndKey(c))
    }));
    if (!rec) {
      this.setData({
        conflictOpen: true, conflictMode: 'full', conflictHits: hits,
        conflictRec: '', conflictRecLabel: '', conflictRecMd: '', conflictRecSub: '',
        conflictIntro: '现在没有一个起始日能让这个计划完整排下。先到书架终止或等一个周期结束再开。',
        timelineCells: [], timelineCols: 0, timelineFrom: '', timelineTo: ''
      });
      return;
    }
    const stripFrom = today;
    const stripTo = C.D.key(C.D.addDays(C.D.date(end > today ? end : today), 20));
    const s0 = C.D.date(stripFrom), e0 = C.D.date(stripTo);
    const total = Math.max(1, Math.round((e0 - s0) / 86400000) + 1);
    const cells = [];
    for (let i = 0; i < total; i++) {
      const k = C.D.key(C.D.addDays(s0, i));
      const n = C.busyOn(k, null);
      cells.push({ i: i, key: k, cls: n >= 2 ? 'b2' : (n === 1 ? 'b1' : 'b0'), mark: k === rec, today: k === today });
    }
    this.setData({
      conflictOpen: true, conflictMode: 'conflict', conflictHits: hits,
      conflictRec: rec, conflictRecLabel: C.D.mdCN(rec) + ' ' + C.D.weekCN(rec),
      conflictRecMd: C.D.md(rec), conflictRecSub: '那天起最多只有一个老计划在跑，排得下',
      conflictIntro: '并行上限 2 个；期限、每日投入、知识点和任务项都不变，只挪时段。',
      timelineCells: cells, timelineCols: total,
      timelineFrom: C.D.md(stripFrom), timelineTo: C.D.md(stripTo)
    });
  },
  closeConflict() { this.setData({ conflictOpen: false }); },
  noop() {},
  onConflictUse() {
    const w = this._wiz, p = w.params;
    const rec = this.data.conflictRec;
    if (!rec) return;
    p.start = rec;
    w.preview = null;
    this.buildPreview();
    this.setData({ conflictOpen: false });
    this.renderStep4();
    this.commitPlan(rec);
  },
  onConflictPending() {
    if (this.bookLimitReached()) return;
    const w = this._wiz, p = w.params, pv = w.preview;
    const start = this.data.conflictRec || p.start;
    const S = C.getS();
    const c = {
      id: C.uid('cy'), name: p.name || genPlanName(w.goal, pv.stacks), goal: w.goal,
      start: start, days: p.days, minutes: p.minutes, restDays: p.restDays.slice(),
      rhythm: p.rhythm, stacks: pv.stacks.slice(), topics: [], items: [], schedule: {},
      status: 'waiting', createdAt: C.nowISO()
    };
    S.cycles.push(c);
    C.saveState();
    this.setData({ conflictOpen: false });
    wx.reLaunch({ url: '/pages/ledger/ledger', success: () => wx.showToast({ title: '已存为待读 · ' + C.D.mdCN(start) + ' 开始', icon: 'none' }) });
  },
  commitPlan(start) {
    if (this.bookLimitReached()) return;
    const w = this._wiz, p = w.params, pv = w.preview;
    const S = C.getS();
    const cycle = {
      id: C.uid('cy'), name: p.name || genPlanName(w.goal, pv.stacks), goal: w.goal,
      start: start, days: p.days, minutes: p.minutes, restDays: pv.restDays.slice(),
      rhythm: p.rhythm, stacks: pv.stacks.slice(), topics: pv.topics, items: pv.items,
      schedule: pv.schedule, restOverride: pv.restOverride || {},
      status: 'active', createdAt: C.nowISO(), calibrate: w.split ? w.split.rounds : 2
    };
    S.cycles.push(cycle);
    if (C.ensureBookLook) C.ensureBookLook(S);
    S.activeId = cycle.id;
    if (C.UI) C.UI.date = C.D.todayKey();
    C.saveState();
    wx.reLaunch({
      url: '/pages/checkin/checkin',
      success: () => wx.showToast({ title: '计划已启用 · 今天的任务已经排好', icon: 'none' })
    });
  },
  /* ===== 第 2 步：自定义滑杆（H5 slider / range 的 touch 版） ===== */
  onMinStart(e) {
    const t = e.touches && e.touches[0];
    this._minX = t ? t.clientX : 0;
    this._minSliding = true;
    wx.createSelectorQuery().select('#minSlider').boundingClientRect(r => {
      if (!r) return;
      this._minRect = r;
      if (this._minSliding) this._minApplyX(this._minX);
    }).exec();
  },
  onMinMove(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    this._minX = t.clientX;
    if (this._minSliding && this._minRect) this._minApplyX(t.clientX);
  },
  onMinEnd() {
    this._minSliding = false;
    if (this._minRect) this.refreshForecast();
  },
  _minApplyX(x) {
    if (!this._minRect) return;
    const pos = (x - this._minRect.left) / this._minRect.width;
    const v = C.clamp(Math.round(30 + pos * 130), 30, 160);
    const w = this._wiz;
    if (!w) return;
    w.params.minutes = v;
    this.setData({ minutes: v, minutesLabel: v + ' 分钟 / 天', minutesPct: (v - 30) / 130 * 100 });
    this.refreshForecast();
  },
  onWeightStart(e) {
    const i = Number(e.currentTarget.dataset.i) || 0;
    const t = e.touches && e.touches[0];
    this._wInfo = { i: i, x: t ? t.clientX : 0, rect: null };
    wx.createSelectorQuery().selectAll('.wrow .wrange').boundingClientRect(rs => {
      if (!this._wInfo) return;
      this._wInfo.rect = (rs || [])[i] || null;
      if (this._wInfo.rect) this._wApplyX();
    }).exec();
  },
  onWeightMove(e) {
    const s = this._wInfo;
    if (!s) return;
    const t = e.touches && e.touches[0];
    if (t) s.x = t.clientX;
    if (s.rect) this._wApplyX();
  },
  onWeightEnd() { this._wInfo = null; },
  _wApplyX() {
    const s = this._wInfo;
    if (!s || !s.rect) return;
    const ratio = C.clamp((s.x - s.rect.left) / s.rect.width, 0, 1);
    const v = C.clamp(Math.round(ratio * 100), 0, 95);
    const w = this._wiz;
    if (!w) return;
    const picked = w.candidates.filter(c => c.checked);
    if (!picked[s.i]) return;
    picked[s.i].weight = v;
    const others = picked.filter((_, j) => j !== s.i);
    const restSum = others.reduce((a, c) => a + c.weight, 0) || others.length;
    const left = 100 - v;
    others.forEach(c => { c.weight = Math.max(0, Math.round(left * (c.weight || 1) / restSum)); });
    const diff = 100 - picked.reduce((a, c) => a + c.weight, 0);
    if (diff !== 0) {
      const target = picked.find((c, j) => j !== s.i && c.weight + diff >= 0) || picked[s.i];
      target.weight += diff;
    }
    this.renderStep2();
  },

  /* ===== 顶部 H5 导航栏（自定义导航，避免重复原生返回） ===== */
  onWizBackTap() {
    const w = this._wiz;
    if (!w) return;
    if (w.step === 3 && w.loading) {
      this._splitToken = (this._splitToken || 0) + 1;
      w.loading = false;
      w.split = null;
      this.stopSplitTree();
      this.renderStep(2);
      return;
    }
    if (w.step > 1) { this.renderStep(w.step - 1); return; }
    this.setData({
      confirmOpen: true, confirmTitle: '退出新建计划？', confirmText: '这次填的目标和参数不会保留。',
      confirmOkText: '退出', confirmCancel: '继续填'
    });
  },
  closeConfirm() { this.setData({ confirmOpen: false }); },
  confirmExit() {
    this.setData({ confirmOpen: false });
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/checkin/checkin' });
  },

  /* ===== 生长树（H5 SVG 动画的 Canvas 2D 版） ===== */
  initSplitTree() {
    this.stopSplitTree();
    const w = this._wiz;
    if (!w || !w.loading || w.step !== 3) return;
    const picked = w.candidates.filter(c => c.checked);
    this._tree = { picked: picked, startAt: Date.now(), timer: null, loopTimer: null, canvas: null, ctx: null, w: 0, h: 0, dpr: 1, unitProgress: {}, unitDone: {}, unitTotal: {}, completedSig: '', active: Object.assign({}, this._activeUnitStacks || {}), activeSig: '' };
    wx.createSelectorQuery().select('#splitTree').fields({ node: true, size: true }).exec(res => {
      const T = this._tree;
      if (!T) return;
      const info = res && res[0];
      if (!info || !info.node || !info.width || !info.height) return;
      let dpr = 2;
      try { const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); dpr = wi.pixelRatio || 2; } catch (e) {}
      const canvas = info.node;
      canvas.width = info.width * dpr;
      canvas.height = info.height * dpr;
      const ctx = canvas.getContext('2d');
      T.canvas = canvas; T.ctx = ctx; T.w = info.width; T.h = info.height; T.dpr = dpr;
      this._drawTree();
    });
  },
  _treeSyncProgress(progressByStack, quotas, picked) {
    const T = this._tree;
    if (!T) return;
    const map = {}, done = {}, total = {};
    picked.forEach((s, i) => {
      const q = Math.max(0, quotas[i] || 0);
      map[s.name] = q ? Math.min(1, (progressByStack[i] || 0) / q) : 1;
      done[s.name] = progressByStack[i] || 0;
      total[s.name] = q;
    });
    T.unitProgress = map; T.unitDone = done; T.unitTotal = total;
    T.active = Object.assign({}, this._activeUnitStacks || {});
    const sig = picked.map((s, i) => (quotas[i] > 0 && (progressByStack[i] || 0) >= quotas[i]) ? '1' : '0').join('');
    const activeSig = picked.map(s => T.active[s.name] ? '1' : '0').join('');
    if (sig !== T.completedSig || activeSig !== T.activeSig) {
      T.activeSig = activeSig;
      T.completedSig = sig; T.startAt = Date.now();
      if (T.timer) { clearTimeout(T.timer); T.timer = null; }
      if (T.loopTimer) { clearTimeout(T.loopTimer); T.loopTimer = null; }
    }
    this._drawTree();
  },
  stopSplitTree() {
    const T = this._tree;
    if (T) {
      if (T.timer) clearTimeout(T.timer);
      if (T.loopTimer) clearTimeout(T.loopTimer);
    }
    this._tree = null;
  },
  _treePoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    return [x, y];
  },
  _treeLine(ctx, p0, p1, p2, p3, t0, t1, color, width) {
    if (t1 <= t0) return;
    let started = false;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    for (let i = 0; i <= 24; i++) {
      const t = t0 + (t1 - t0) * i / 24;
      const pt = this._treePoint(p0, p1, p2, p3, t);
      if (!started) { ctx.moveTo(pt[0], pt[1]); started = true; }
      else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke();
  },
  _drawTree() {
    const T = this._tree;
    if (!T || !T.ctx) return;
    const w = this._wiz;
    if (!w || !w.loading || w.step !== 3) { this.stopSplitTree(); return; }
    if (T.timer) { clearTimeout(T.timer); T.timer = null; }
    const ctx = T.ctx;
    const now = Date.now();
    const cycle = 7600;
    const phase = ((now - T.startAt) % cycle + cycle) % cycle;
    ctx.setTransform(T.dpr, 0, 0, T.dpr, 0, 0);
    ctx.clearRect(0, 0, T.w, T.h);
    const s = Math.min(T.w / 330, T.h / 252);
    const ox = (T.w - 330 * s) / 2, oy = (T.h - 252 * s) / 2;
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    const picked = T.picked || [];
    const n = Math.max(1, picked.length);
    const rootX = 165, rootY = 30, stackY = 86, kpY = 160, leafY = 210;
    const ease = t => 1 - Math.pow(1 - C.clamp(t, 0, 1), 3);
    const alphaIn = (delay, dur) => ease((phase - delay) / dur);
    const activeMap = T.active || {};
    const upMap = T.unitProgress || {};
    /* 目标 */
    const ra = alphaIn(80, 380);
    if (ra > 0) {
      ctx.globalAlpha = ra;
      ctx.beginPath(); ctx.arc(rootX, rootY, 16, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(232,150,90,.32)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(rootX, rootY, 11.5 * (0.35 + 0.65 * ra), 0, Math.PI * 2); ctx.fillStyle = '#E8965A'; ctx.fill();
      ctx.fillStyle = '#FFF8EF'; ctx.font = '700 8.4px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('目标', rootX, rootY + 3.1);
      ctx.globalAlpha = 1;
    }
    picked.forEach((c, i) => {
      const x = 30 + (i + 0.5) * (270 / n);
      const col = C.STACK_COLORS[c.color] || c.color || '#E8965A';
      const p = C.clamp(Number(upMap[c.name] || 0), 0, 1);
      const active = !!activeMap[c.name];
      /* 一级枝干：从目标依次伸向每个知识栈 */
      const drawT = ease((phase - (260 + i * 190)) / 620);
      if (drawT > 0) this._treeLine(ctx, [rootX, rootY + 16], [rootX, rootY + 42], [x, stackY - 38], [x, stackY - 12], 0, drawT, '#CDBB9F', 1.5);
      const na = alphaIn(600 + i * 190, 420);
      if (na > 0) {
        ctx.globalAlpha = na;
        ctx.beginPath(); ctx.arc(x, stackY, 11 * (0.35 + 0.65 * na), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(x, stackY, 15, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.globalAlpha = na * 0.25; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.globalAlpha = na;
        ctx.fillStyle = '#4A4032'; ctx.font = '700 9.2px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const nm = String(c.name || '');
        ctx.fillText(nm.length > 5 ? nm.slice(0, 5) : nm, x, stackY + 24);
        ctx.globalAlpha = 1;
      }
      /* 支脉范围由该栈单元进度决定；正在拆的栈至少伸出一段；尚未开始的栈只显示节点 */
      const totalLeaves = 6;
      let target = Math.ceil(p * totalLeaves);
      if (active && target < 1) target = 1;
      if (!active && target <= 0) return;
      const topics = (c.topics || []).slice(0, 2);
      const count = topics.length || 2;
      let slot = 0;
      for (let ki = 0; ki < count; ki++) {
        const kx = x + (ki === 0 ? -1 : 1) * (n >= 5 ? 13 : (n === 4 ? 17 : 20)) * (count === 1 ? 0 : 1);
        const base = 1700 + i * 140 + ki * 90;
        if (slot < target) {
          const tLine = ease((phase - base) / 620);
          if (tLine > 0) this._treeLine(ctx, [x, stackY + 13], [x, stackY + 46], [kx, kpY - 40], [kx, kpY - 8], 0, tLine, '#CDBB9F', 1.15);
          const ka = alphaIn(base + 250, 420);
          if (ka > 0) {
            ctx.globalAlpha = ka;
            ctx.beginPath(); ctx.arc(kx, kpY, 6.5, 0, Math.PI * 2); ctx.fillStyle = '#FFFDF8'; ctx.fill();
            ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
            if (n <= 3 && topics[ki]) {
              const kn = String(topics[ki].name || '');
              ctx.fillStyle = '#9C8B76'; ctx.font = '400 8.4px sans-serif'; ctx.textAlign = 'center';
              ctx.fillText(kn.length > 5 ? kn.slice(0, 4) + '…' : kn, kx, kpY + 17);
            }
            ctx.globalAlpha = 1;
          }
        }
        for (let ti = 0; ti < 3; ti++) {
          if (slot < target) {
            const lx = kx + (ti - 1) * 8;
            const ta = alphaIn(base + 420 + ti * 70, 360);
            if (ta > 0) {
              const lt = ease((phase - (base + 360 + ti * 70)) / 420);
              ctx.globalAlpha = ta;
              this._treeLine(ctx, [kx, kpY + 8], [kx, kpY + 22], [lx, leafY - 20], [lx, leafY], 0, lt, '#CDBB9F', 0.9);
              ctx.beginPath(); ctx.arc(lx, leafY, 2.4, 0, Math.PI * 2); ctx.fillStyle = col; ctx.globalAlpha = ta * 0.85; ctx.fill();
              ctx.globalAlpha = 1;
            }
          }
          slot++;
        }
      }
    });
    T.timer = setTimeout(() => this._drawTree(), 70);
  },

  /* ===== 第 4 步：休息日拖拽（H5 bindRestDrag 的 touch 版） ===== */
  onPvRestStart(e) {
    const key = e.currentTarget.dataset.key || e.currentTarget.dataset.pday;
    const t = e.touches && e.touches[0];
    if (!key || !t) return;
    this._pvDrag = { key: key, x: t.clientX, y: t.clientY, started: false };
    this._pvRects = [];
    wx.createSelectorQuery().selectAll('.cal2 .pv-cell').fields({ rect: true, dataset: true }).exec(res => {
      this._pvRects = (res && res[0]) || [];
    });
  },
  hitPvCell(x, y) {
    let hit = null;
    (this._pvRects || []).forEach(r => { if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) hit = r; });
    if (!hit || !hit.dataset) return null;
    return { key: hit.dataset.key || hit.dataset.pday };
  },
  onPvRestMove(e) {
    const drag = this._pvDrag;
    const t = e.touches && e.touches[0];
    if (!drag || !t) return;
    const dist = Math.abs(t.clientX - drag.x) + Math.abs(t.clientY - drag.y);
    if (!drag.started && dist <= 8) return;
    drag.started = true;
    const target = this.hitPvCell(t.clientX, t.clientY);
    let hiKey = '';
    if (target && target.key !== drag.key) hiKey = target.key;
    this.setData({ dragActive: true, dragKey: drag.key, ghostX: t.clientX, ghostY: t.clientY, hiKey: hiKey });
  },
  onPvRestEnd(e) {
    const drag = this._pvDrag;
    if (!drag) return;
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    const started = drag.started;
    this._pvDrag = null;
    this.setData({ dragActive: false, dragKey: '', hiKey: '', ghostX: 0, ghostY: 0 });
    if (!started || !t) return;
    const target = this.hitPvCell(t.clientX, t.clientY);
    if (!target || target.key === drag.key) return;
    const w = this._wiz, pv = w.preview;
    if (!pv) return;
    const res = C.moveRestDay(pv, drag.key, target.key);
    if (!res.ok) { U.toast(res.msg || '这里挪不了'); return; }
    w.pvDay = target.key;
    w.restMoveFrom = null;
    this._justDraggedAt = Date.now();
    this.renderStep4();
    U.toast('休息日挪到 ' + C.D.mdCN(target.key) + '，中间的任务按顺序顺移' + (res.norm ? '，' + res.norm + ' 天转为休息日' : ''));
  },

  /* ===== 冲突弹层：选起始日（H5 openStartPicker 的 WXML 版） ===== */
  onConflictPick() {
    const w = this._wiz, p = w.params;
    this.setData({ conflictOpen: false });
    this.openWizStartPicker({
      days: p.days, value: p.start, excludeId: null,
      onPick: (k) => {
        p.start = k;
        w.preview = null;
        this.buildPreview();
        this.renderStep(4);
        this.onEnable();
      }
    });
  },
  openWizStartPicker(o) {
    this._pick = { days: o.days, excludeId: o.excludeId || '', onPick: o.onPick };
    const today = C.D.todayKey();
    const curVal = (o.value && o.value >= today) ? o.value : today;
    const rec = C.startFits(o.days, curVal, o.excludeId) ? null : C.findFreeStart(o.days, today, o.excludeId);
    this._pickPicked = rec || curVal;
    this._pickCur = this._pickPicked.slice(0, 7);
    this.setData({ pickOpen: true });
    this.renderWizPicker();
  },
  renderWizPicker() {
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
  closePick() { this._pick = null; this.setData({ pickOpen: false }); },
  onPickMonth(e) {
    const step = Number(e.currentTarget.dataset.pm) || 0;
    const parts = this._pickCur.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1 + step, 1);
    this._pickCur = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
    this.renderWizPicker();
  },
  onPickDay(e) {
    const k = e.currentTarget.dataset.k;
    const cell = (this.data.pickCells || []).find(x => x.key === k);
    if (!cell || cell.cls === 'off' || cell.cls === 'no') return;
    this._pickPicked = k;
    this.renderWizPicker();
  },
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
  },
  onUnload() { this.stopSplitTree(); this._splitToken = (this._splitToken || 0) + 1; }

,
  onTourAdvance() { Tour.next(this); },
  onTourSkip() { Tour.skip(this); }
});
