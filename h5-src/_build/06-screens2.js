/* ==========================================================================
   屏幕 5 · 新建计划四步向导 / 6 · 任务详情 / 7 · 手账翻书
   ========================================================================== */
const WIZ = {
  step: 1,
  goal: '',
  templateKey: null,
  candidates: [],
  params: null,
  split: null,
  preview: null,
  loading: false,
  reset() {
    clearTimeout(this.splitTimer); this.splitTimer = null;
    if (typeof UI !== 'undefined') { UI.pvDay = null; UI.pvMonth = null; }
    this.step = 1; this.goal = ''; this.templateKey = null; this.resolvedGoal = '';
    this.candidates = []; this.split = null; this.preview = null; this.loading = false;
    this.aiStackSig = ''; this.aiSplitSig = ''; this.aiSplitState = ''; this.aiStacksDone = false;
    this.aiGoalErr = ''; this.aiStackBusy = false; this.aiGoalSig = 0; this.goalSent = '';
    this.params = {
      name: '', nameLocked: false, start: D.todayKey(), days: 15, minutes: 45,
      restDays: [6, 0], rhythm: 'alternate', snapshot: null
    };
  },
  ensureReady() {
    if (!this.params.name && this.goal.trim()) this.params.name = genPlanName(this.goal, this.pickedStacks());
    return this;
  },
  gotoStep(n) {
    n = clamp(n, 1, 4);
    /* 从侧栏/深链直接跳到后面几步时，给一个起步模板，避免空表单 */
    if (n > 1 && !this.goal.trim()) this.applyTemplate('video');
    this.ensureReady();
    this.step = n;
    if (this.step >= 3 && !this.split) {
      if (this.step === 3 && typeof aiLoopPlanStart === 'function') {
        WIZ.loading = false; WIZ.aiSplitState = 'loading'; WIZ.aiSplitProgress = { phase: 'start', done: 0, total: (WIZ.candidates || []).filter(c => c.checked).length };
        renderView(); aiLoopPlanStart();
      } else { ensureSplit(); if (typeof aiLoopWeekFill === 'function') aiLoopWeekFill(); }
    }
    if (this.step >= 4 && !this.preview) buildPreview();
    renderView();
  },
  applyTemplate(key) {
    const t = LIB[key];
    if (!t) return;
    this.aiGoalSig = (this.aiGoalSig || 0) + 1;
    this.aiGoalErr = ''; this.aiStackBusy = false; this.nameFromAi = '';
    const tplLabel0 = (TEMPLATES.find(x => x.key === key) || {}).label;
    this.goal = tplLabel0 || t.label || t.goal || '';
    this.goalSent = this.goal;
    this.templateKey = key;
    this.candidates = candidateStacks(key, this.goal).map((c, i) => Object.assign(c, { checked: i < 5 }));
    /* 模板计划名就用模板本身的名字（短的模板标题），不加"三个月/计划" */
    const tplLabel = (TEMPLATES.find(x => x.key === key) || {}).label;
    if (tplLabel && this.params) {
      this.params.name = tplLabel;
      this.params.nameLocked = true;
      this.nameFromTpl = key;
    }
    this.syncWeights();
    this.resolvedGoal = this.goal;
  },
  syncWeights() {
    const picked = this.candidates.filter(c => c.checked);
    if (!picked.length) return;
    const total = picked.reduce((a, c) => a + (c.weight || 0), 0) || picked.length;
    picked.forEach(c => { c.weight = Math.round((c.weight || 1) / total * 100); });
    const diff = 100 - picked.reduce((a, c) => a + c.weight, 0);
    if (diff !== 0) picked[0].weight += diff;
  },
  /* 目标 → 模板/候选（同步版，供「下一步」前 flush）
     目标没变就不重建；同模板重建时保留手动加的栈，换方向才清空重来 */
  resolveGoal(force) {
    const key = resolveTemplate(this.goal, null);
    if (!key && this.goal.trim().length < 6) return false;
    if (!force && this.goal === this.resolvedGoal) return false;
    const sameTemplate = key === this.templateKey;
    const prev = this.candidates.filter(c => c.checked);
    const next = candidateStacks(key, this.goal).map((c, i) => Object.assign(c, {
      checked: sameTemplate ? prev.some(p => p.name === c.name) : i < 5
    }));
    if (sameTemplate) {
      prev.forEach(p => { if (!next.some(n => n.name === p.name)) next.push(Object.assign({}, p, { checked: true })); });
    }
    if (!next.some(c => c.checked)) next.slice(0, 2).forEach(c => { c.checked = true; });
    if (this.nameFromTpl && this.nameFromTpl !== key) {
      this.nameFromTpl = null;
      if (this.params) { this.params.nameLocked = false; this.params.name = genPlanName(this.goal, next.filter(c => c.checked)); }
    }
    this.templateKey = key;
    this.candidates = next;
    this.resolvedGoal = this.goal;
    this.syncWeights();
    return true;
  },
  pickedStacks() {
    return this.candidates.filter(c => c.checked).map(c => ({
      name: c.name, weight: c.weight, color: c.color,
      templateKey: c.templateKey, stackIndex: c.stackIndex
    }));
  },
  activeDays() {
    const p = this.params;
    let n = 0; const d0 = D.date(p.start);
    for (let i = 0; i < p.days; i++) { if (p.restDays.indexOf(D.addDays(d0, i).getDay()) < 0) n++; }
    return n;
  }
};

function cleanPlanName(goal) {
  let s = String(goal || '').replace(/[，。！？、,.!?\s]/g, '');
  /* 去掉口头前缀、时间跨度、学习动词，只留"学什么"本身 */
  for (let i = 0; i < 3; i++) {
    s = s.replace(/^(我想学|我想|我要学|我要|想学|想|要|准备|打算|计划|学习|学会|学完|学|练|练习)/, '');
    s = s.replace(/(三个月|两个月|一个月|半个月|一年半|半年|一年|[0-9一二三四五六七八九十]+个?(月|周|天|年))/g, '');
    s = s.replace(/(学会|学透|学完|搞懂|掌握|入门|精通|打基础|从零开始|从零|快速|系统)/g, '');
  }
  s = s.replace(/计划$/, '');
  return s;
}
function genPlanName(goal, stacks) {
  let base = cleanPlanName(goal).slice(0, 7);
  if (!base && stacks && stacks.length) base = String(stacks[0].name || '').replace(/计划$/, '').slice(0, 7);
  base = base || '新计划';
  const exists = S.cycles.some(c => c.name === base);
  if (!exists) return base;
  let i = 1;
  let suffix = '（' + i + '）';
  while (S.cycles.some(c => c.name === base.slice(0, Math.max(1, 7 - suffix.length)) + suffix)) {
    i++; suffix = '（' + i + '）';
  }
  return base.slice(0, Math.max(1, 7 - suffix.length)) + suffix;
}


/* ------------------------------- 拆解 & 预览 ------------------------------- */
function ensureSplit() {
  WIZ.ensureReady();
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return;
  if (!p.name || (!p.nameLocked && WIZ.nameFromAi !== WIZ.goal)) p.name = genPlanName(WIZ.goal, picked);
  const plan = planCycle({
    goal: WIZ.goal, selected: picked, start: p.start, days: p.days,
    restDays: p.restDays, minutes: p.minutes, rhythm: p.rhythm,
    depth: levelFor(WIZ.activeDays() * p.minutes / 60, (LIB[WIZ.templateKey] || {}).levels).all
      ? clamp(Math.round(levelFor(WIZ.activeDays() * p.minutes / 60, (LIB[WIZ.templateKey] || {}).levels).all.findIndex(l => l === levelFor(WIZ.activeDays() * p.minutes / 60, (LIB[WIZ.templateKey] || {}).levels).hit) * 0.7), 0, 2)
      : 2
  });
  WIZ.split = {
    items: plan.items,
    topics: buildTopicList(plan.items),
    rounds: plan.round,
    res: plan.res,
    log: plan.log
  };
}

function buildPreview() {
  WIZ.ensureReady();
  const p = WIZ.params;
  if (!WIZ.split) ensureSplit();
  const items = WIZ.split.items.filter(i => !WIZ.split.excluded || !WIZ.split.excluded[i.topicId]);
  const picked = WIZ.pickedStacks();
  const plan = pack({ selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm }, items);
  const schedule = {};
  plan.days.forEach(d => { if (d.items.length) schedule[d.key] = d.items.map(i => i.id); });
  WIZ.preview = {
    items: items, schedule: schedule, restDays: p.restDays.slice(), days: p.days,
    start: p.start, minutes: p.minutes, stacks: picked, rhythm: p.rhythm,
    topics: WIZ.split.topics.filter(t => !WIZ.split.excluded || !WIZ.split.excluded[t.id]),
    res: plan
  };
}

/* --------------------------------- 向导 ---------------------------------- */
SCREENS.wizard = {
  render(params) {
    /* 页面跨天没刷新时，默认起始日会停在昨天 → 自动顺延到今天，避免「新建出来就是第 2 天」 */
    if (WIZ.params && WIZ.params.start && WIZ.params.start < D.todayKey()) {
      WIZ.params.start = D.todayKey();
      if (WIZ.step === 4 && typeof buildPreview === 'function') buildPreview();
    }
    const step = WIZ.step;
    let body = '';
    if (step === 1) body = wizStep1();
    else if (step === 2) body = wizStep2();
    else if (step === 3) body = wizStep3();
    else body = wizStep4();
    const loadingNow = (step === 3 && splitLoadingActive());
    const pad = step === 2 ? 104 : (step === 3 && !loadingNow ? 110 : 40);
    const dock = (step === 3 && !loadingNow && WIZ.split)
      ? '<div class="wiz-preview-dock"><button class="btn-full" data-act="toPreview">生成预览</button></div>'
      : '';
    return '<div class="view">' + STATUS_BAR +
      '<div class="scroll" style="padding-bottom:' + pad + 'px">' +
      navbar(step === 4 ? '计划预览' : '新建计划', step + ' / 4', true).replace('data-act="back"', 'data-act="wizBack"') +
      '<div class="steps">' + [1, 2, 3, 4].map(i => '<i class="' + (i <= step ? 'on' : '') + '"></i>').join('') + '</div>' +
      body + '</div>' + dock + '<div class="homebar"></div></div>';
  },
  mount(el, params) {
    if (params && params.step && params.step !== WIZ.step) { WIZ.gotoStep(params.step); return; }
    el.querySelectorAll('[data-act="wizBack"]').forEach(n => n.addEventListener('click', wizBack));
    const s = WIZ.step;
    if (s === 1) mountStep1(el);
    if (s === 2) mountStep2(el);
    if (s === 3) mountStep3(el);
    if (s === 4) mountStep4(el);
  }
};

/* --------- 第 1 步：对话式选知识栈 --------- */
const BUB_NOTE = '（本产品偏向兴趣爱好或者个人小目标哦，专业的目标交给针对性的教材处理~）';
function wizStep1() {
  const cands = WIZ.candidates;
  const picked = cands.filter(c => c.checked).length;
  const bubTxt = WIZ.aiStackBusy
    ? '正在拆解知识栈，稍等…'
    : (WIZ.aiGoalErr ? WIZ.aiGoalErr : '想学点什么？一句话说目标，比如「绘画入门」；或者点一个预设模板，我来拆成知识栈。');
  return '<div class="pep" style="margin-top:6px">' + avatar(40, '', pickMood(bubTxt)) +
    '<div><div class="bub" id="goalBub">' + esc(bubTxt) + '</div>' + ((!WIZ.aiStackBusy && !WIZ.aiGoalErr) ? '<div class="bub-note">' + esc(BUB_NOTE) + '</div>' : '') + '</div></div>' +
    '<div class="goal-input card"><input class="gi-inp" id="goalInp" placeholder="我想..." value="' + esc(WIZ.goal) + '" />' +
    '<span class="goal-send' + (WIZ.aiStackBusy ? ' off' : '') + '" data-act="goalSend">拆解</span></div>' +
    (typeof AI_UP !== 'undefined' && AI_UP === false
      ? '<div class="fnote" style="margin:8px 4px 0">AI 服务没连上，当前先用本地候选；稍后切回本页会自动重连。</div>' : '') +
    '' +'<div class="sec-head"><span class="st">预设模板</span><span class="more">点一下直接带入</span></div>' +
    '<div class="chips-scroll">' + TEMPLATES.map(t =>
      '<span class="chip2' + (WIZ.templateKey === t.key ? ' on' : '') + '" data-tpl="' + t.key + '">' + t.label + '</span>').join('') + '</div>' +
    '<div class="sec-head"><span class="st">知识栈候选</span><span class="cnt5">' + picked + ' / 5</span></div>' +
    '<div class="card" style="padding:12px">' +
    (cands.length ? cands.map((c, i) =>
      '<div class="cand" data-cand="' + i + '"><div class="chk2' + (c.checked ? '' : ' off') + '">' + ICON.check + '</div>' +
      '<div class="ct">' + esc(c.name) + '<small>AI 推荐 · 建议比重 ' + c.weight + '%' + (c.topics && c.topics.length ? ' · ' + c.topics.length + ' 个知识点' : '') + '</small></div></div>').join('')
      : '<p class="empty-txt">' + (WIZ.aiStackBusy ? '阿拆正在拆解…' : (WIZ.aiGoalErr ? '没拆出知识栈，换个说法再发一次。' : '写完目标，点右边的发送键，我马上给你候选。')) + '</p>') +
    '</div>' +
    '<button class="btn-full" data-act="next1">下一步 · 配置参数</button>';
}

function mountStep1(el) {
  if (typeof aiProbe === 'function') aiProbe();
  const inp = el.querySelector('#goalInp');
  const sendGoal = () => {
    let goal = (inp.value || '').trim();
    if (!goal) { toast('先写一句学习目标，我才知道往哪儿拆'); return; }
    if (goal.length > 60) { goal = goal.slice(0, 60); inp.value = goal; limitToast(60); }
    if (WIZ.aiStackBusy) return;
    WIZ.goal = goal;
    /* 模板目标：固定 5 个知识栈；其余交给 AI 拆（发送才触发） */
    const key = resolveTemplate(goal, null);
    if (key) { WIZ.aiGoalErr = ''; WIZ.aiStackBusy = false; WIZ.resolveGoal(true); renderView(); return; }
    if (typeof aiSendGoal === 'function') { aiSendGoal(goal); return; }
    WIZ.resolveGoal(true); renderView();
  };
  inp.addEventListener('input', () => {
    if (inp.value.length > 60) { inp.value = inp.value.slice(0, 60); limitToast(60); }
    WIZ.goal = inp.value;
  });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendGoal(); } });
  el.querySelectorAll('[data-act="goalSend"]').forEach(b => b.addEventListener('click', sendGoal));
  window.__sendGoal = sendGoal;
  el.querySelectorAll('[data-tpl]').forEach(c => c.addEventListener('click', () => {
    WIZ.applyTemplate(c.dataset.tpl); renderView();
    toast('已带入「' + LIB[c.dataset.tpl].label + '」的模板');
  }));
  el.querySelectorAll('[data-cand]').forEach(c => c.addEventListener('click', () => {
    const i = +c.dataset.cand;
    const cand = WIZ.candidates[i];
    if (!cand.checked && WIZ.candidates.filter(x => x.checked).length >= 5) {
      toast('最多 5 个，学太分散反而难见效'); return;
    }
    cand.checked = !cand.checked;
    WIZ.syncWeights(); renderView();
  }));
  el.querySelector('[data-act="next1"]').addEventListener('click', () => {
    if (inp.value.length > 60) { inp.value = inp.value.slice(0, 60); limitToast(60); }
    WIZ.goal = (inp.value || '').trim();
    if (!WIZ.goal) { toast('先写一句学习目标，我才知道往哪儿拆'); return; }
    if (WIZ.aiStackBusy) { toast('阿拆还在拆知识栈，稍等一下'); return; }
    const picked = WIZ.candidates.filter(c => c.checked);
    if (!picked.length) { toast(WIZ.aiGoalErr ? WIZ.aiGoalErr : (WIZ.candidates.length ? '至少选一个知识栈，才能继续配置参数' : '先点右边的发送键，让阿拆拆出知识栈')); return; }
    if (WIZ.goalSent !== WIZ.goal) { toast('先点输入框右边的发送键，让阿拆拆出知识栈'); return; }
    if (!WIZ.params.name || (!WIZ.params.nameLocked && WIZ.nameFromAi !== WIZ.goal)) WIZ.params.name = genPlanName(WIZ.goal, picked);
    WIZ.params.snapshot = picked.map(c => ({ name: c.name, weight: c.weight }));
    WIZ.step = 2; renderView();
  });
}

/* --------- 第 2 步：配置参数 --------- */
function wizStep2() {
  const p = WIZ.params;
  const picked = WIZ.candidates.filter(c => c.checked);
  const actN = WIZ.activeDays();
  const fc = forecastText(actN, p.minutes, (LIB[WIZ.templateKey] || {}).levels);
  const dayNames = ['日', '一', '二', '三', '四', '五', '六'];
  return '<div class="card group" style="margin-top:16px">' +
    '<div class="grow"><div class="fl">计划名称</div>' +
    '<div class="fv-inline"><input class="fv-inp" id="nameInp" maxlength="7" value="' + esc(p.name) + '" /></div></div>' +
    '<div class="grow cols2"><div><div class="fl">起始日期</div>' +
    '<input class="fv-inp" type="date" id="startInp" min="' + D.todayKey() + '" value="' + p.start + '" /></div>' +
    '<div><div class="fl">学习期限/天</div>' +
    '<div class="fv-inline"><input class="fv-inp" type="number" id="daysInp" min="7" max="90" value="' + p.days + '" /><span class="fv-rng">7~90</span></div></div></div>' +
    '</div>' +
    '<div class="card group" style="margin-top:16px">' +
    '<div class="grow" id="minBlock"><div class="fl">每日投入</div>' +
    '<div class="fv" id="minLabel">' + p.minutes + ' 分钟 / 天</div>' +
    '<div class="slider" id="minSlider"><span class="rng">30 ~ 160</span>' +
    '<span class="fill" style="width:' + ((p.minutes - 30) / 130 * 100) + '%"></span>' +
    '<span class="knob" style="left:' + ((p.minutes - 30) / 130 * 100) + '%"></span></div>' +
    '<div class="fnote">按目标的学习类型自动排成每日循环；每天刚好排满，内容多了自动收窄范围</div></div>' +
    '<div class="grow"><div class="fl">休息日</div><div class="dchips">' +
    [1, 2, 3, 4, 5, 6, 0].map(dw => '<span class="' + (p.restDays.indexOf(dw) >= 0 ? 'on' : '') + '" data-rest="' + dw + '">' +
      '<i>' + dayNames[dw] + '</i><b>' + (p.restDays.indexOf(dw) >= 0 ? '休' : '') + '</b></span>').join('') +
    '</div></div>' +
    '<div class="grow"><div class="fl">栈级比重<span class="mini-link" data-act="resetW">恢复初始</span></div>' +
    '<div class="dual">' + picked.map(c => '<i style="width:' + c.weight + '%;background:' + (STACK_COLORS[c.color] || 'var(--blue)') + '"></i>').join('') + '</div>' +
    '<div class="wrows">' + picked.map((c, i) =>
      '<div class="wrow"><span class="wn" style="color:' + (STACK_COLORS[c.color] || 'var(--blue)') + '">' + esc(c.name) + '</span>' +
      '<input type="range" min="0" max="100" value="' + c.weight + '" data-w="' + i + '" class="wrange" />' +
      '<b>' + c.weight + '%</b></div>').join('') + '</div>' +
    '</div>' +
    '</div>' +
    '<div class="pep" style="margin-top:14px">' + avatar(40) +
    '<div><div class="bub" id="fcBub">' + fc.text + '</div>' +
    '</div></div>' +
    '<button class="btn-full" data-act="next2">下一步 · 确认拆解</button>';
}

function mountStep2(el) {
  const p = WIZ.params;
  const nameInp = el.querySelector('#nameInp');
  nameInp.addEventListener('input', () => {
    if (nameInp.value.length > 7) { nameInp.value = nameInp.value.slice(0, 7); limitToast(7); }
    p.name = nameInp.value; p.nameLocked = true; WIZ.nameFromTpl = null;
  });
  nameInp.addEventListener('blur', () => {
    if (!nameInp.value.trim()) { p.nameLocked = false; p.name = genPlanName(WIZ.goal, WIZ.candidates.filter(c => c.checked)); nameInp.value = p.name; toast('名称清空后会自动重新生成'); }
  });
  el.querySelector('#startInp').addEventListener('change', e => {
    let v = e.target.value || D.todayKey();
    if (v < D.todayKey()) { v = D.todayKey(); e.target.value = v; toast('起始日不能早于今天，已改回今天'); }
    p.start = v;
  });
  const daysInp = el.querySelector('#daysInp');
  daysInp.addEventListener('input', () => {
    let v = parseInt(daysInp.value.replace(/\D/g, ''), 10);
    if (!isNaN(v)) { if (v > 90) { v = 90; toast('期限 7~90 天，已截回 90'); daysInp.value = 90; } p.days = v; }
  });
  daysInp.addEventListener('blur', () => {
    let v = parseInt(daysInp.value, 10);
    if (isNaN(v) || v < 7) { v = 7; toast('期限 7~90 天，已修正为 7'); }
    if (v > 90) v = 90;
    p.days = v; daysInp.value = v;
  });

  const slider = el.querySelector('#minSlider');
  const applyMin = (v, refocus) => {
    p.minutes = clamp(Math.round(v), 30, 160);
    el.querySelector('#minLabel').textContent = p.minutes + ' 分钟 / 天';
    const pct = (p.minutes - 30) / 130 * 100;
    slider.querySelector('.fill').style.width = pct + '%';
    slider.querySelector('.knob').style.left = pct + '%';
    scheduleForecast(el);
  };
  const pos = ev => {
    const r = slider.getBoundingClientRect();
    return (ev.clientX - r.left) / r.width;
  };
  let sliding = false;
  slider.addEventListener('pointerdown', e => { sliding = true; slider.setPointerCapture(e.pointerId); applyMin(30 + pos(e) * 130); });
  slider.addEventListener('pointermove', e => { if (sliding) applyMin(30 + pos(e) * 130); });
  slider.addEventListener('pointerup', () => { sliding = false; });

  el.querySelectorAll('[data-rest]').forEach(c => c.addEventListener('click', () => {
    const dw = +c.dataset.rest;
    const i = p.restDays.indexOf(dw);
    if (i >= 0) p.restDays.splice(i, 1);
    else if (p.restDays.length >= 6) { toast('至少要留一天活跃日，不能一周七天全休'); return; }
    else p.restDays.push(dw);
    renderView();
  }));
  el.querySelectorAll('[data-rhythm]').forEach(c => c.addEventListener('click', () => { p.rhythm = c.dataset.rhythm; renderView(); }));
  el.querySelectorAll('.wrange').forEach(r => r.addEventListener('input', () => {
    const i = +r.dataset.w;
    const picked = WIZ.candidates.filter(c => c.checked);
    const v = clamp(+r.value, 0, 95);
    picked[i].weight = v;
    const others = picked.filter((_, j) => j !== i);
    const restSum = others.reduce((a, c) => a + c.weight, 0) || others.length;
    const left = 100 - v;
    others.forEach(c => { c.weight = Math.max(0, Math.round(left * (c.weight || 1) / restSum)); });
    const diff = 100 - picked.reduce((a, c) => a + c.weight, 0);
    if (diff !== 0) { const target = picked.find((c, j) => j !== i && c.weight + diff >= 0) || picked[i]; target.weight += diff; }
    paintWeights(el);
  }));
  el.querySelector('[data-act="resetW"]').addEventListener('click', () => {
    const snap = p.snapshot || [];
    WIZ.candidates.filter(c => c.checked).forEach(c => {
      const s = snap.find(x => x.name === c.name);
      if (s) c.weight = s.weight;
    });
    WIZ.syncWeights();
    renderView();
    toast('已回到选栈那一刻的比重');
  });
  el.querySelector('[data-act="next2"]').addEventListener('click', () => {
    const miss = [];
    if (!(p.name || '').trim()) miss.push('计划名称');
    if (!p.start) miss.push('起始日期');
    if (!p.days) miss.push('学习期限');
    if (!p.minutes) miss.push('每日投入');
    if (miss.length) { toast('还差：' + miss.join('、') + '，填完才能往下走'); return; }
    const dupName = (S.cycles || []).some(c => c && c.name === (p.name || '').trim());
    if (dupName) {
      toast('已有同名计划「' + (p.name || '').trim() + '」，换个名字再往下走', 'warn');
      const ni = el.querySelector('#nameInp');
      if (ni) { ni.focus(); if (ni.select) ni.select(); }
      return;
    }
    if (WIZ.activeDays() < 1) { toast('至少要留一天工作日，不能全休'); return; }
    WIZ.step = 3; WIZ.split = null; WIZ.preview = null;
    clearTimeout(WIZ.splitTimer);
    WIZ.loading = false; WIZ.aiSplitState = 'loading'; WIZ.aiSplitFail = ''; WIZ.aiLoopFailed = false;
    WIZ.aiSplitProgress = { phase: 'start', done: 0, total: WIZ.candidates.filter(function (c) { return c.checked; }).length };
    WIZ.split = null; WIZ.preview = null;
    renderView();
    if (typeof aiLoopPlanStart === 'function') aiLoopPlanStart();
    else { WIZ.loading = true; renderView(); }
  });
  scheduleForecast(el);
}

function paintWeights(root) {
  const picked = WIZ.candidates.filter(c => c.checked);
  root.querySelectorAll('.wrow').forEach((row, i) => {
    const c = picked[i]; if (!c) return;
    const r = row.querySelector('.wrange'); if (r) r.value = c.weight;
    const b = row.querySelector('b'); if (b) b.textContent = c.weight + '%';
  });
  const dual = root.querySelector('.dual');
  if (dual) dual.innerHTML = picked.map(c => '<i style="width:' + c.weight + '%;background:' + (STACK_COLORS[c.color] || 'var(--blue)') + '"></i>').join('');
}

/* 建议比重：按上期各栈完成率加权（弱项加重），报告与预填共用同一套数 */
function suggestWeights(cycle) {
  if (!cycle || !cycle.items || !cycle.items.length) return null;
  const byStack = {};
  cycle.items.forEach(i => {
    const b = byStack[i.stack] = byStack[i.stack] || { total: 0, done: 0, color: i.color, weight: 0 };
    b.total++;
    if (taskOf(i.id).status === 'done') b.done++;
  });
  (cycle.stacks || []).forEach(st => { if (byStack[st.name]) byStack[st.name].weight = st.weight; });
  const names = Object.keys(byStack);
  if (!names.length) return null;
  const each = Math.round(100 / names.length);
  let raw = names.map(n => {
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
}

function buildPrefillFromCycle(cycle) {
  WIZ.reset();
  const sug = suggestWeights(cycle);
  if (!sug) return { ok: false };
  WIZ.goal = cycle.goal || cycle.name;
  WIZ.templateKey = (cycle.stacks && cycle.stacks[0] && cycle.stacks[0].templateKey) || resolveTemplate(WIZ.goal);
  WIZ.candidates = sug.map((x, i) => {
    const old = (cycle.stacks || []).find(st => st.name === x.name) || {};
    return {
      id: 'pf_' + i, name: x.name, weight: x.to, color: x.color || old.color || 'blue',
      stackIndex: old.stackIndex != null ? old.stackIndex : i,
      templateKey: WIZ.templateKey || '__generic__', topics: [], checked: true
    };
  });
  WIZ.params = {
    name: '', nameLocked: false, start: D.key(D.addDays(D.today(), 1)),
    days: cycle.days || 30, minutes: clamp(cycle.minutes || 45, 30, 160),
    restDays: (cycle.restDays || [6, 0]).slice(), rhythm: cycle.rhythm || 'alternate', snapshot: null
  };
  WIZ.params.name = genPlanName(WIZ.goal, WIZ.candidates);
  WIZ.params.snapshot = WIZ.candidates.map(c => ({ name: c.name, weight: c.weight }));
  WIZ.step = 2;
  return { ok: true, weights: sug.map(x => ({ name: x.name, weight: x.to })) };
}

let fcTimer = null;
function scheduleForecast(el) {
  clearTimeout(fcTimer);
  fcTimer = setTimeout(() => {
    const bub = el.querySelector('#fcBub');
    if (!bub) return;
    const fc = forecastText(WIZ.activeDays(), WIZ.params.minutes, (LIB[WIZ.templateKey] || {}).levels);
    bub.innerHTML = fc.text;
    bub.classList.add('flash');
    setTimeout(() => bub.classList.remove('flash'), 600);
  }, 900);
}

/* --------- 第 3 步：确认拆解结果 --------- */
/* --------- 第 3 步 loading：与当前小程序同版（等待文案 + 生长树 canvas） --------- */
let SPLIT_TREE = null;

function splitLoadingActive() {
  return !!(typeof WIZ !== 'undefined' && WIZ && WIZ.step === 3 &&
    (WIZ.loading || (!WIZ.split && WIZ.aiSplitState === 'loading')));
}
function splitWaitInfo(p) {
  if (typeof WIZ !== 'undefined' && WIZ && WIZ.aiWait) return WIZ.aiWait;
  if (typeof aiLoopWaitInfo === 'function' && p) {
    const days = (WIZ && typeof WIZ.activeDays === 'function') ? WIZ.activeDays() : 1;
    return aiLoopWaitInfo(days, p.minutes);
  }
  return null;
}
function splitProgressView(info) {
  const ap = info || (typeof WIZ !== 'undefined' && WIZ && WIZ.aiSplitProgress) || {};
  const picked = (typeof WIZ !== 'undefined' && WIZ && WIZ.candidates) ? WIZ.candidates.filter(function (c) { return c.checked; }) : [];
  if (ap.phase === 'resplit') {
    const total = Math.max(1, Number(ap.total) || picked.length || 1);
    const done = Math.max(0, Math.min(Number(ap.done) || 0, total));
    const rt = Math.max(1, Number(ap.rTotal) || 1);
    const rd = Math.max(0, Math.min(Number(ap.rDone) || 0, rt));
    return {
      line: 'AI 正在补拆大知识点 ' + rd + '/' + rt + ' · 知识栈已拆完 ' + done + '/' + total,
      pct: Math.max(4, Math.min(99, Math.round((done / total + (rd / rt) * 0.35) / 1.35 * 100) || 4))
    };
  }
  const total = Math.max(1, Number(ap.total) || picked.length || 1);
  const done = Math.max(0, Math.min(Number(ap.done) || 0, total));
  return {
    line: 'AI 正在拆解整份计划（' + picked.length + ' 个知识栈）· 已完成 ' + done + '/' + total + ' 个学习单元',
    pct: Math.max(4, Math.min(99, Math.round(done / total * 100) || 4))
  };
}
function wizLoadingBody(p) {
  const pv = splitProgressView();
  const wi = splitWaitInfo(p);
  const quotes = (typeof WIZ_WAIT_QUOTES !== 'undefined') ? WIZ_WAIT_QUOTES : ['可以去看一会电视了', '可以去烧一壶水了', '可以去冰箱里拿小零食出来了', '可以伸个懒腰再回来', '可以回来看看树长到哪了'];
  const qi = ((typeof WIZ !== 'undefined' && WIZ && WIZ.aiWaitQuoteIdx) || 0) % quotes.length;
  return '<div class="goal-card card" style="margin-top:15.4px"><div class="gl">学习目标</div>' +
    '<div class="gt">' + esc(WIZ.goal) + '</div>' +
    '<div class="gs">周期 <span class="b">' + p.days + '</span> 天 · 每日投入 <span class="b">' + p.minutes + '</span> 分钟 · ' +
    '休息日 <span class="b">' + p.restDays.map(function (d) { return ['日', '一', '二', '三', '四', '五', '六'][d]; }).join('/') + '</span></div></div>' +
    '<div class="ai-note" style="margin-top:22px"><span class="ai-dot"></span><span id="splitLoadText">' + pv.line + '</span></div>' +
    '<div class="ai-load" style="margin-top:13.2px"><i id="splitLoadBar" style="width:' + pv.pct + '%"></i></div>' +
    (wi ? '<div class="wiz-wait-line">计划总时长约 ' + wi.hours + ' 小时 · 整份拆解预计约 ' + wi.minutes + ' 分钟</div>' : '') +
    '<canvas id="splitTree" class="split-tree"></canvas>' +
    '<div id="aiWaitQuote" class="wiz-wait-quote">' + quotes[qi] + '</div>';
}

/* canvas 生长树：按当前小程序 wizard 的 _drawTree / _treeSyncProgress 逻辑移植。
   画布内部坐标系 330×252；CSS 高 516rpx→258px；每 70ms 刷新，7.6s 循环。 */
function splitTreeStop() {
  if (SPLIT_TREE && SPLIT_TREE.timer) clearTimeout(SPLIT_TREE.timer);
  SPLIT_TREE = null;
}
function splitTreeSyncProgress() {
  const T = SPLIT_TREE;
  if (!T) return;
  const ap = (typeof WIZ !== 'undefined' && WIZ && WIZ.aiSplitProgress) || {};
  const quotas = ap.quotas || {};
  const by = ap.byStack || {};
  const active = ap.active || {};
  const picked = T.picked || [];
  const sig = picked.map(function (s) {
    const q = Math.max(0, Number(quotas[s.name]) || 0);
    return (q > 0 && (Number(by[s.name]) || 0) >= q) ? '1' : '0';
  }).join('');
  const activeSig = picked.map(function (s) { return active[s.name] ? '1' : '0'; }).join('');
  if (sig !== T.completedSig || activeSig !== T.activeSig) {
    T.activeSig = activeSig;
    T.completedSig = sig;
    T.startAt = Date.now();
  }
}
function splitTreeEase(t) {
  t = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - t, 3);
}
function splitTreeLine(ctx, p0, p1, p2, p3, t0, t1, color, width) {
  if (t1 <= t0) return;
  let started = false;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  for (let i = 0; i <= 24; i++) {
    const t = t0 + (t1 - t0) * i / 24;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
function splitTreeInit() {
  splitTreeStop();
  if (!splitLoadingActive()) return;
  const host = document.getElementById('splitTree');
  if (!host) return;
  const picked = WIZ.candidates.filter(function (c) { return c.checked; });
  const w = host.clientWidth || 0;
  const h = host.clientHeight || 0;
  if (!w || !h) return;
  const dpr = Math.max(1, window.devicePixelRatio || 2);
  host.width = Math.round(w * dpr);
  host.height = Math.round(h * dpr);
  const ctx = host.getContext('2d');
  if (!ctx) return;
  SPLIT_TREE = { picked: picked, startAt: Date.now(), timer: null, canvas: host, ctx: ctx, w: w, h: h, dpr: dpr, completedSig: '', activeSig: '' };
  splitTreeSyncProgress();
  splitTreeDraw();
}
function splitTreeDraw() {
  const T = SPLIT_TREE;
  if (!T || !T.ctx) return;
  if (!splitLoadingActive()) { splitTreeStop(); return; }
  if (document.getElementById('splitTree') !== T.canvas) { splitTreeStop(); return; }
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
  const ease = splitTreeEase;
  const alphaIn = function (delay, dur) { return ease((phase - delay) / dur); };
  const ap = (typeof WIZ !== 'undefined' && WIZ && WIZ.aiSplitProgress) || {};
  const activeMap = ap.active || {};
  const quotas = ap.quotas || {};
  const byStack = ap.byStack || {};
  const upMap = {};
  picked.forEach(function (st) {
    const q = Math.max(0, Number(quotas[st.name]) || 0);
    upMap[st.name] = q ? Math.min(1, (Number(byStack[st.name]) || 0) / q) : 1;
  });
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
  picked.forEach(function (c, i) {
    const x = 30 + (i + 0.5) * (270 / n);
    const col = (typeof STACK_COLORS !== 'undefined' && STACK_COLORS[c.color]) || c.color || '#E8965A';
    const p = Math.max(0, Math.min(1, Number(upMap[c.name] || 0)));
    const active = !!activeMap[c.name];
    const drawT = ease((phase - (260 + i * 190)) / 620);
    if (drawT > 0) splitTreeLine(ctx, [rootX, rootY + 16], [rootX, rootY + 42], [x, stackY - 38], [x, stackY - 12], 0, drawT, '#CDBB9F', 1.5);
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
    const totalLeaves = 6;
    let target = Math.ceil(p * totalLeaves);
    if (active && target < 1) target = 1;
    if (!active && target <= 0) return;
    let topics = (c.topics || []).slice(0, 2).map(function (topic) {
      return typeof topic === 'string' ? { name: topic } : (topic || {});
    });
    const count = topics.length || 2;
    let slot = 0;
    for (let ki = 0; ki < count; ki++) {
      const kx = x + (ki === 0 ? -1 : 1) * (n >= 5 ? 13 : (n === 4 ? 17 : 20)) * (count === 1 ? 0 : 1);
      const base = 1700 + i * 140 + ki * 90;
      if (slot < target) {
        const tLine = ease((phase - base) / 620);
        if (tLine > 0) splitTreeLine(ctx, [x, stackY + 13], [x, stackY + 46], [kx, kpY - 40], [kx, kpY - 8], 0, tLine, '#CDBB9F', 1.15);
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
            splitTreeLine(ctx, [kx, kpY + 8], [kx, kpY + 22], [lx, leafY - 20], [lx, leafY], 0, lt, '#CDBB9F', 0.9);
            ctx.beginPath(); ctx.arc(lx, leafY, 2.4, 0, Math.PI * 2); ctx.fillStyle = col; ctx.globalAlpha = ta * 0.85; ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
        slot++;
      }
    }
  });
  T.timer = setTimeout(splitTreeDraw, 70);
}

function updateSplitLoading(info) {
  const ap = info || (typeof WIZ !== 'undefined' && WIZ && WIZ.aiSplitProgress) || {};
  const view = splitProgressView(ap);
  const txt = document.getElementById('splitLoadText');
  const bar = document.getElementById('splitLoadBar');
  if (txt) txt.textContent = view.line;
  if (bar) bar.style.width = view.pct + '%';
  if (splitLoadingActive()) {
    if (!SPLIT_TREE) splitTreeInit(); else splitTreeSyncProgress();
  }
}

function wizStep3() {
  const p = WIZ.params;
  if (WIZ.loading) return wizLoadingBody(p);
  const sp = WIZ.split;
  if (!sp) {
    const goalCard = '<div class="goal-card card" style="margin-top:14px"><div class="gl">学习目标</div>' +
      '<div class="gt">' + esc(WIZ.goal) + '</div>' +
      '<div class="gs">周期 <span class="b">' + p.days + '</span> 天 · 每日投入 <span class="b">' + p.minutes + '</span> 分钟 · ' +
      '休息日 <span class="b">' + p.restDays.map(d => ['日', '一', '二', '三', '四', '五', '六'][d]).join('/') + '</span></div></div>';
    if (WIZ.aiSplitState === 'loading') return wizLoadingBody(p);
    if (WIZ.aiSplitState === 'fail') {
      return goalCard +
        '<div class="ai-note" style="margin-top:26px"><span class="ai-dot"></span>AI 这次没拆成功：' + esc(WIZ.aiSplitFail || '网络或模型出了点问题') + '</div>' +
        '<p class="empty-txt" style="margin-top:10px;text-align:center">AI 服务暂不可用，可重试，或先用本地拆解继续</p>' +
        '<button class="btn-full" data-act="aiRetry" style="margin-top:16px">重试 AI 拆解</button>' +
        '<button class="btn-ghost" data-act="useLocalSplit" style="width:100%;margin-top:10px">先用本地拆解</button>';
    }
    ensureSplit(); return wizStep3();
  }
  const topics = sp.topics;
  const excluded = sp.excluded || {};
  const onN = topics.filter(t => !excluded[t.id]).length;
  const picked = WIZ.candidates.filter(c => c.checked);
  const minByStack = {};
  sp.items.forEach(i => { if (!excluded[i.topicId]) minByStack[i.stack] = (minByStack[i.stack] || 0) + i.minutes; });
  const sumMin = Object.keys(minByStack).reduce((a, k) => a + minByStack[k], 0) || 1;
  let acc = 0;
  const segs = Object.keys(minByStack).filter(k => minByStack[k] > 0).map(k => {
    const a = acc / sumMin * 360; acc += minByStack[k];
    const col = (picked.find(s => s.name === k) || {}).color;
    return (STACK_COLORS[col] || 'var(--blue)') + ' ' + a.toFixed(1) + 'deg ' + (acc / sumMin * 360).toFixed(1) + 'deg';
  }).join(', ');
  const totalItems = sp.items.filter(i => !excluded[i.topicId]).length;
  return '<div class="goal-card card" style="margin-top:14px"><div class="gl">学习目标</div>' +
    '<div class="gt">' + esc(WIZ.goal) + '</div>' +
    '<div class="gs">周期 <span class="b">' + p.days + '</span> 天 · 每日投入 <span class="b">' + p.minutes + '</span> 分钟 · ' +
    '休息日 <span class="b">' + p.restDays.map(d => ['日', '一', '二', '三', '四', '五', '六'][d]).join('/') + '</span></div></div>' +
    '<div class="sec-head"><span class="st">拆解结果 · ' + onN + ' 个知识点 · ' + totalItems + ' 项任务</span>' +
    '<span class="toggle-all" data-act="toggleAll">' + (onN === topics.length ? '取消全选' : '全选') + '</span></div>' +
    '<div class="card" style="padding:12px">' + topics.map((t, i) => {
      const items = sp.items.filter(x => x.topicId === t.id);
      const min = items.reduce((a, x) => a + x.minutes, 0);
      const on = !excluded[t.id];
      return '<div class="cand' + (on ? '' : ' off') + '" data-topic="' + t.id + '">' +
        '<div class="chk2' + (on ? '' : ' off') + '">' + ICON.check + '</div>' +
        '<div class="ct">' + esc(t.name) + '<small>' + esc(t.stack) + ' · ' + items.length + ' 个任务项 · 顺序号 ' + items[0].seq + '~' + items[items.length - 1].seq + '</small>' +
        '<div class="peek1">' + items[0].seq + '. ' + esc(items[0].title) + ' · ' + items[0].minutes + 'min' + (items.length > 1 ? ' 等 ' + items.length + ' 项' : '') + '</div></div>' +
        '<div class="cm">' + min + ' min</div></div>';
    }).join('') + '</div>' +
    '<div class="pie-card card"><div class="pie" style="background:conic-gradient(' + (segs || 'var(--track) 0 360deg') + ')"><b>' + sumMin + '</b></div>' +
    '<div class="legend">' + Object.keys(minByStack).filter(k => minByStack[k] > 0).map(k =>
      '<div class="li"><span class="d ln" style="background:' + (STACK_COLORS[(picked.find(s => s.name === k) || {}).color] || 'var(--blue)') + '"></span>' + esc(k) +
      '<b>' + Math.round(minByStack[k] / sumMin * 100) + '%</b></div>').join('') + '</div></div>' +
    (WIZ.aiSplitState === 'local'
      ? '<div class="ai-note" style="margin-top:12px"><span class="ai-dot"></span>这是本地拆解结果（AI 没拆成功）；启动代理后点 <b data-act="aiRetry" style="cursor:pointer;text-decoration:underline">重试 AI 拆解</b></div>'
      : (WIZ.aiSplitState === 'loading'
      ? '<div class="ai-note" style="margin-top:12px"><span class="ai-dot"></span>AI 正在拆解任务项（约 1~3 分钟），完成后会自动替换上面的列表，先别急着下一步</div>'
      : (WIZ.aiSplitState === 'done' ? '<div class="ai-note" style="margin-top:12px"><span class="ai-dot"></span>以上是 AI 拆解的结果（分钟已按预算校准）</div>'
      : (WIZ.aiSplitState === 'fail' ? '<div class="ai-note" style="margin-top:12px"><span class="ai-dot"></span>AI 没拆成功（通道没连上或超时），这是本地结果；启动 start-ai-proxy.bat 后点 <b data-act="aiRetry" style="cursor:pointer;text-decoration:underline">重试 AI 拆解</b></div>' : '')))) +
    '<div class="ai-note" style="margin-top:14px"><span class="ai-dot"></span>每天跟着循环走：学 → 练 → 做出来 → 收尾；刚好排满当天时间（' + (sp.ai ? 'AI 拆解' : '本地引擎 ' + sp.rounds + ' 轮') +
    (sp.res.leftMinutes > 0 ? '，还有 ' + sp.res.leftMinutes + ' 分钟没塞进去' : '') +
    (sp.res.tailEmpty > 1 ? '，末尾空 ' + sp.res.tailEmpty + ' 天' : '') + '）' + (WIZ.aiLoopNote ? ' · ' + esc(WIZ.aiLoopNote) : '') + '</div>';
}

function mountStep3(el) {
  if (splitLoadingActive()) { splitTreeInit(); return; }
  el.querySelectorAll('[data-act="aiRetry"]').forEach(n => n.addEventListener('click', () => {
    if (typeof aiLoopPlanStart === 'function') { WIZ.aiSplitState = 'loading'; WIZ.aiSplitFail = ''; WIZ.aiLoopFailed = true; renderView(); aiLoopPlanStart(); return; }
    if (typeof aiBeginSplit === 'function') { aiBeginSplit(); return; }
    if (typeof aiFillSplit !== 'function') return;
    WIZ.aiSplitSig = ''; WIZ.aiSplitState = 'loading'; renderView();
    aiFillSplit();
  }));
  el.querySelectorAll('[data-act="useLocalSplit"]').forEach(n => n.addEventListener('click', () => {
    if (typeof aiUseLocalSplit === 'function') { aiUseLocalSplit(); return; }
    ensureSplit(); WIZ.aiSplitState = 'local'; renderView();
  }));
  if (!WIZ.split) return;
  el.querySelectorAll('[data-topic]').forEach(n => n.addEventListener('click', () => {
    const id = n.dataset.topic;
    WIZ.split.excluded = WIZ.split.excluded || {};
    if (WIZ.split.excluded[id]) delete WIZ.split.excluded[id]; else WIZ.split.excluded[id] = true;
    if (WIZ.split.topics.every(t => WIZ.split.excluded[t.id])) { delete WIZ.split.excluded[id]; toast('至少留一个知识点'); }
    WIZ.preview = null;
    renderView();
  }));
  el.querySelector('[data-act="toggleAll"]').addEventListener('click', () => {
    const all = WIZ.split.topics.every(t => !(WIZ.split.excluded || {})[t.id]);
    WIZ.split.excluded = {};
    if (all) WIZ.split.topics.forEach(t => WIZ.split.excluded[t.id] = true);
    if (all) delete WIZ.split.excluded[WIZ.split.topics[0].id];
    WIZ.preview = null; renderView();
  });
  el.querySelector('[data-act="toPreview"]').addEventListener('click', () => {
    if (WIZ.aiSplitState === 'loading') { toast('AI 正在拆解任务项，拆完会自动显示'); return; }
    buildPreview();
    WIZ.step = 4; renderView();
  });
}

/* --------- 第 4 步：计划预览（手机端：点日期看当天，休息日在日历里拖） --------- */
function wizStep4() {
  const p = WIZ.params;
  let pv = WIZ.preview;
  if (!pv) { buildPreview(); pv = WIZ.preview; }
  if (!pv) return '<p class="empty-txt">预览还没生成。</p>';
  const legend = pv.stacks.map(s => '<span><i style="background:' + (STACK_COLORS[s.color] || 'var(--blue)') + '"></i>' + esc(s.name) + '</span>').join('');
  const today = D.todayKey();
  const calMonth = UI.pvMonth || p.start.slice(0, 7);
  const [cy, cm] = calMonth.split('-').map(Number);
  const sel = UI.pvDay;
  const pvEnd = D.key(D.addDays(D.date(pv.start), pv.days - 1));
  const calCells = monthCells(cy, cm, (d, key) => {
    if (key < pv.start || key > pvEnd) return '<i class="out"><s>' + d + '</s></i>';
    const items = (pv.schedule[key] || []);
    const rest = isRest(pv, key);
    const used = items.reduce((a, id) => a + ((pv.items.find(i => i.id === id) || {}).minutes || 0), 0);
    const over = used > pv.minutes * 1.2;
    const on = key === sel ? ' on' : '';
    const td = key === today ? ' today' : '';
    if (rest) return '<i class="rest drag' + td + on + '" data-pday="' + key + '"><s>' + d + '</s></i>';
    if (!items.length) return '<i class="off0' + td + on + '" data-pday="' + key + '"><s>' + d + '</s></i>';
    const col = (pv.items.find(i => i.id === items[0]) || {}).color;
    return '<i class="' + (over ? 'over' : '') + td + on + '" data-pday="' + key + '"><s>' + d + '</s>' +
      '<span class="db" style="background:' + (STACK_COLORS[col] || 'var(--blue)') + '"></span></i>';
  });

  const stat = pv.res;
  const pepText = '共 <em>' + pv.items.length + ' 项</em>，铺在 ' + stat.activeDays + ' 个活跃日上：' +
    pv.stacks.map(st => {
      const m = pv.items.filter(i => i.stack === st.name).reduce((a, i) => a + i.minutes, 0);
      const all = pv.items.reduce((a, i) => a + i.minutes, 0) || 1;
      return '「' + st.name + '」' + Math.round(m / all * 100) + '%';
    }).join('，') + '。' +
    (stat.overDays ? '标红的 ' + stat.overDays + ' 天装多了，把休息日往那几天拖一拖就能匀开。' : '');

  return '<div class="pv-leg">' + legend + '</div>' +
    '<div class="cal-hint">点日期看当天任务 · 休息日那格可直接拖到别的日子</div>' +
    '<div class="mnav" style="margin:6px 0 6px;justify-content:flex-end"><s data-pvm="-1">‹</s><b>' + cm + ' 月</b><s data-pvm="1">›</s></div>' +
    '<div class="cal2 card">' + calCells + '</div>' +
    pvDayPanel(pv, sel) +
    '<div class="pep" style="margin-top:14px">' + avatar(40, '', pickMood(pepText)) + '<div><div class="bub">' + pepText + '</div>' +
    '</div></div>' +
    '<button class="btn-full" data-act="enable">启用计划</button>';
}

/* 日历下方：未选日期时留白，选了才出当天任务 */
function pvDayPanel(pv, key) {
  if (!key) {
    return '<div class="pvpanel pvpanel-empty">' +
      '<div class="pv-hint">点击日期查看该日的任务项</div>' +
      '</div>';
  }
  const items = (pv.schedule[key] || []).map(id => pv.items.find(x => x.id === id)).filter(Boolean);
  const rest = isRest(pv, key);
  const used = items.reduce((a, x) => a + x.minutes, 0);
  const over = used > pv.minutes;
  const meta = rest ? '休息日 · 不排任务'
    : (items.length + ' 项 · ' + used + ' 分钟' + (over ? ' · 超出 ' + (used - pv.minutes) : ' · 弹性 ' + (pv.minutes - used)));
  return '<div class="pvpanel">' +
    '<div class="pv-ph"><b>' + D.mdCN(key) + ' ' + D.weekCN(key) + '</b><span>' + meta + '</span></div>' +
    (items.length
      ? '<div class="pv-list">' + items.map(it =>
        '<div class="pv-li"><span class="dot" style="background:' + (STACK_COLORS[it.color] || 'var(--blue)') + '"></span>' +
        '<div class="pv-t"><b>' + seqBadge(it.seq) + ' ' + esc(it.title) + '</b>' +
        '<small>' + esc(it.topic) + '</small></div>' +
        '<span class="st-tag">' + it.minutes + ' min</span></div>').join('') + '</div>'
      : '<div class="pv-hint">' + (rest ? '这天休息，没有任务。' : '这天没有排任务。') + '</div>') +
    '</div>';
}

function seqBadge(n) {
  const arr = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
  return n <= 20 ? arr[n - 1] : String(n);
}

function mountStep4(el) {
  const p = WIZ.params;
  el.querySelectorAll('[data-pvm]').forEach(n => n.addEventListener('click', () => {
    const cur = D.date((UI.pvMonth || p.start.slice(0, 7)) + '-01');
    const d = new Date(cur.getFullYear(), cur.getMonth() + (+n.dataset.pvm), 1);
    UI.pvMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    UI.pvDay = null;
    renderView();
  }));
  el.querySelectorAll('.cal2 i[data-pday]').forEach(n => n.addEventListener('click', () => {
    if (el.__justDragged && Date.now() - el.__justDragged < 350) return;
    const key = n.dataset.pday;
    UI.pvDay = UI.pvDay === key ? null : key;
    renderView();
  }));
  el.querySelector('[data-act="enable"]').addEventListener('click', enablePreview);
  bindRestDrag(el);
}

/* 手机端只允许在日历区拖「休息日」：落到哪天，中间的任务按顺序顺移 */
function bindRestDrag(el) {
  let drag = null;
  el.addEventListener('pointerdown', e => {
    const cell = e.target.closest('.cal2 i.rest[data-pday]');
    if (!cell) return;
    drag = { key: cell.dataset.pday, el: cell, x: e.clientX, y: e.clientY, started: false };
    e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.started && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 8) {
      drag.started = true;
      const g = document.createElement('div');
      g.className = 'drag-ghost'; g.textContent = '休息日';
      document.body.appendChild(g); drag.ghost = g;
      drag.el.classList.add('dragging');
      el.querySelectorAll('.cal2 i[data-pday]').forEach(c => c.classList.add('drop-target'));
    }
    if (!drag.started) return;
    drag.ghost.style.left = e.clientX + 'px';
    drag.ghost.style.top = e.clientY + 'px';
    const t = document.elementFromPoint(e.clientX, e.clientY);
    const cell = t && t.closest('.cal2 i[data-pday]');
    el.querySelectorAll('.cal2 i').forEach(c => c.classList.remove('drop-hi'));
    if (cell && cell !== drag.el) cell.classList.add('drop-hi');
  });
  const end = e => {
    if (!drag) return;
    const started = drag.started;
    if (drag.ghost) drag.ghost.remove();
    drag.el.classList.remove('dragging');
    el.querySelectorAll('.cal2 i').forEach(c => { c.classList.remove('drop-target'); c.classList.remove('drop-hi'); });
    const t = document.elementFromPoint(e.clientX, e.clientY);
    const cell = t && t.closest('.cal2 i[data-pday]');
    const d = drag; drag = null;
    if (!started || !cell || cell.dataset.pday === d.key) return;
    el.__justDragged = Date.now();
    const res = moveRestDay(WIZ.preview, d.key, cell.dataset.pday);
    if (!res.ok) { toast(res.msg); return; }
    UI.pvDay = cell.dataset.pday;
    renderView();
    toast('休息日挪到 ' + D.mdCN(cell.dataset.pday) + '，中间的任务按顺序顺移' + (res.norm ? '，' + res.norm + ' 天转为休息日' : ''));
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', () => { if (drag) { if (drag.ghost) drag.ghost.remove(); drag = null; } });
}

function enablePreview() {
  const p = WIZ.params;
  if (!p.start || p.start < D.todayKey()) { p.start = D.todayKey(); buildPreview(); }
  const pv = WIZ.preview;
  if (!pv || !pv.items.length) { toast('还没有可用的任务项'); return; }
  if (!startFits(p.days, p.start, null)) {
    openConflictSheet({
      days: p.days, current: p.start, excludeId: null,
      onAccept: (newStart) => {
        WIZ.params.start = newStart;
        WIZ.preview = null; buildPreview();
        renderView();
        enablePreview();
      },
      onPending: (newStart) => saveWizardAsPending(newStart)
    });
    return;
  }
  const cycle = {
    id: uid('cy'), name: p.name || genPlanName(WIZ.goal, pv.stacks), goal: WIZ.goal,
    start: p.start, days: p.days, minutes: p.minutes, restDays: pv.restDays.slice(),
    rhythm: p.rhythm, stacks: pv.stacks.slice(),
    topics: pv.topics, items: pv.items, schedule: pv.schedule, restOverride: pv.restOverride || {},
    status: 'active', createdAt: nowISO(), calibrate: WIZ.split ? WIZ.split.rounds : 2
  };
  S.cycles.push(cycle);
  if (typeof ensureBookLook === 'function') ensureBookLook(S);
  S.activeId = cycle.id;
  UI.date = D.todayKey();
  saveState();
  WIZ.reset();
  Nav.root('checkin');
  toast('计划已启用 · 今天的任务已经在打卡页了', 'ok');
}

function wizBack() {
  if (WIZ.loading) { clearTimeout(WIZ.splitTimer); WIZ.splitTimer = null; WIZ.loading = false; }
  if (WIZ.step > 1) { WIZ.step -= 1; renderView(); return; }
  confirmExitWizard();
}

/* 离开新建计划：任何一步、任何入口（返回 / 退出 / 侧栏跳转）都先问一句 */
function confirmExitWizard(after) {
  confirmModal('退出新建计划？', '这次填的目标和参数不会保留。', '退出', '继续填', () => {
    WIZ.reset();
    if (typeof after === 'function') after(); else Nav.root('checkin');
  });
}

/* 冲突时先存成待读，等空档到了再开 */
function saveWizardAsPending(newStart) {
  const p = WIZ.params, pv = WIZ.preview;
  const c = {
    id: uid('cy'), name: p.name || genPlanName(WIZ.goal, pv.stacks), goal: WIZ.goal,
    start: newStart, days: p.days, minutes: p.minutes, restDays: p.restDays.slice(),
    rhythm: p.rhythm, stacks: pv.stacks.slice(), topics: [], items: [], schedule: {},
    status: 'waiting', createdAt: nowISO()
  };
  S.cycles.push(c);
  if (typeof ensureBookLook === 'function') ensureBookLook(S);
  saveState();
  WIZ.reset();
  Nav.root('ledger');
  toast('已存为待读 · ' + D.mdCN(newStart) + ' 开始', 'ok');
}
