/* H5 原型徽章/手账/专注 helpers 的移植（来自 05-screens1.js / 05b-focus.js） */
const C = require('./core');

/* 与 assets/badges/badge-XX-*.png 序号一致 */
const NAMES = ['从零开始','第一盏灯','昨天忘了','先写一句','解构','暖心小狗','入定','合上第一本','双线开工','先放书架','早鸟','月亮知道','一干二净','心无旁骛','超额怪','初出茅庐','轻车熟路','融会贯通','炉火纯青'];

function badgeSrc(name, on) {
  const i = NAMES.indexOf(name);
  if (i < 0) return '';
  const n = i + 1 < 10 ? '0' + (i + 1) : String(i + 1);
  return '/assets/badges/badge-' + n + (on ? '-on' : '-off') + '.png';
}

/* 计划内 5 枚收集章（H5 collectBadges） */
function collectBadges(cyc) {
  if (!cyc) return [];
  const S = C.getS();
  const doneItems = (cyc.items || []).filter(i => C.taskOf(i.id).status === 'done');
  const early = doneItems.filter(i => new Date(C.taskOf(i.id).doneAt || 0).getHours() < 9).length;
  const night = doneItems.filter(i => new Date(C.taskOf(i.id).doneAt || 0).getHours() >= 22).length;
  let clean = 0, deep = 0, over = 0;
  Object.keys(cyc.schedule || {}).forEach(k => {
    const st = C.dayStats(cyc, k);
    const dayNote = ((S.notes || {})[cyc.id] || {})[k];
    if (st.total && st.done === st.total && !(cyc.deferFrom && cyc.deferFrom[k]) && dayNote && dayNote.settled) clean++;
    if (st.doneMin >= cyc.minutes * 1.2 && st.done > 0) over++;
  });
  const focByDay = {};
  ((S.focus) || []).forEach(f => {
    if (f.cycleId !== cyc.id) return;
    const segs = (f.phases || []).filter(p => p.type === 'focus').length;
    if (segs) focByDay[f.date] = (focByDay[f.date] || 0) + segs;
  });
  Object.keys(focByDay).forEach(k => { if (focByDay[k] >= 2) deep++; });
  return [
    { name: '早鸟', on: early > 0, n: early },
    { name: '月亮知道', on: night > 0, n: night },
    { name: '一干二净', on: clean > 0, n: clean },
    { name: '心无旁骛', on: deep > 0, n: deep },
    { name: '超额怪', on: over > 0, n: over }
  ];
}

function collectBadgeDesc(name) {
  return name === '早鸟' ? '在 9 点前完成任意一项'
    : name === '月亮知道' ? '在 22 点后完成任意一项'
    : name === '一干二净' ? '当天任务全部勾完并点了结算，且当天没有顺延出去的'
    : name === '心无旁骛' ? '当天完成 2 段及以上专注'
    : '当天完成分钟 ≥ 每日投入的 120%';
}

function fmtGotDate(key) {
  if (!key) return '';
  const p = String(key).split('-').map(Number);
  return p[0] + '年' + p[1] + '月' + p[2] + '日获得';
}

function badgeState(b, kind) {
  if (kind === 'plan') return (b.n > 0) ? ('获得数量：' + b.n + ' 枚') : '未解锁';
  if (!b.on) return '未解锁';
  return b.dateKey ? fmtGotDate(b.dateKey) : '已获得';
}

/* 手账每日页（有勾选或写了手记的日子，倒序） */
function journalPages(cyc) {
  const out = [];
  if (!cyc) return out;
  const S = C.getS();
  Object.keys(cyc.schedule || {}).sort().forEach(k => {
    const st = C.dayStats(cyc, k);
    const note = ((S.notes || {})[cyc.id] || {})[k];
    if (st.done > 0 || (note && note.note)) out.push({ key: k, st: st, note: note });
  });
  return out.sort((a, b) => a.key < b.key ? 1 : -1);
}

/* 周期内专注统计（与「计划完成分钟」分开算） */
function phaseElapsed(p, now) {
  const end = p.pausedAt || now;
  return Math.max(0, end - p.startAt - (p.pausedMs || 0));
}
function focusStats(cycle) {
  const S = C.getS();
  const list = (S.focus || []).filter(f => !cycle || f.cycleId === cycle.id);
  let ms = 0, seg = 0;
  list.forEach(f => (f.phases || []).forEach(p => {
    if (p.type !== 'focus') return;
    const d = p.ended ? (p.ms || 0) : Math.min(phaseElapsed(p, Date.now()), 24 * 3600 * 1000);
    ms += d;
    if (d >= 60000) seg++;
  }));
  return { min: Math.round(ms / 60000), seg: seg, count: list.length };
}

/* 第一次组点亮日期（H5 firstBadgeDates） */
function firstBadgeDates() {
  const S = C.getS();
  const cycles = S.cycles || [];
  let firstCycle = null;
  cycles.forEach(x => { if (!firstCycle || String(x.createdAt || '') < String(firstCycle.createdAt || '')) firstCycle = x; });
  let lampKey = null;
  cycles.forEach(x => {
    const nb = (S.notes || {})[x.id] || {};
    Object.keys(nb).forEach(k => {
      if (nb[k] && nb[k].settled && (!lampKey || k < lampKey)) lampKey = k;
    });
  });
  return {
    '从零开始': firstCycle ? String(firstCycle.createdAt || firstCycle.start || '').slice(0, 10) || null : null,
    '第一盏灯': lampKey,
    '昨天忘了': S.firstDeferredSeenAt || null,
    '先写一句': S.firstNoteAt || null,
    '解构': S.firstSplitAt || null,
    '暖心小狗': S.firstChatAt || null,
    '入定': S.firstFocusAt || null,
    '合上第一本': S.firstArchiveAt || null,
    '双线开工': S.firstParallelAt || null,
    '先放书架': S.firstWaitingAt || null
  };
}

/* 技能等级点亮日期（第 need 个完成项） */
function skillLevelKey(need) {
  const S = C.getS();
  const arr = [];
  (S.cycles || []).forEach(c => (c.items || []).forEach(it => {
    const t = C.taskOf(it.id);
    if (t.status === 'done' && t.doneAt) arr.push(t.doneAt);
  }));
  arr.sort();
  if (arr.length < need) return null;
  return C.D.key(new Date(arr[need - 1]));
}

/* 徽章墙三组（H5 collectGlobal） */
function collectGlobal() {
  const cyc = C.activeCycle();
  const c = cyc ? collectBadges(cyc) : [];
  const S = C.getS();
  const cycles = S.cycles || [];
  const D = C.D;
  const fd = firstBadgeDates();
  const first = [
    { name: '从零开始', on: !!fd['从零开始'], date: fd['从零开始'] ? D.md(fd['从零开始']) : '从零开始', desc: '第一次建出一个计划周期。' },
    { name: '第一盏灯', on: !!fd['第一盏灯'], date: fd['第一盏灯'] ? D.md(fd['第一盏灯']) : '第一盏灯', desc: '第一次完成当日结算。' },
    { name: '昨天忘了', on: !!fd['昨天忘了'], date: fd['昨天忘了'] ? D.md(fd['昨天忘了']) : '昨天忘了', desc: '第一次在打卡页看到顺延来的任务。' },
    { name: '先写一句', on: !!fd['先写一句'], date: fd['先写一句'] ? D.md(fd['先写一句']) : '先写一句', desc: '第一次在手账里写下手记。' },
    { name: '解构', on: !!fd['解构'], date: fd['解构'] ? D.md(fd['解构']) : '解构', desc: '第一次把任务项拆成步骤。' },
    { name: '暖心小狗', on: !!fd['暖心小狗'], date: fd['暖心小狗'] ? D.md(fd['暖心小狗']) : '暖心小狗', desc: '第一次和「问问阿拆」说上话。' },
    { name: '入定', on: !!fd['入定'], date: fd['入定'] ? D.md(fd['入定']) : '入定', desc: '第一次开始一段专注。' },
    { name: '合上第一本', on: !!fd['合上第一本'], date: fd['合上第一本'] ? D.md(fd['合上第一本']) : '合上第一本', desc: '第一次把一本手账归档。' },
    { name: '双线开工', on: !!fd['双线开工'], date: fd['双线开工'] ? D.md(fd['双线开工']) : '双线开工', desc: '第一次同时进行两个计划。' },
    { name: '先放书架', on: !!fd['先放书架'], date: fd['先放书架'] ? D.md(fd['先放书架']) : '先放书架', desc: '第一次建出一个待读的计划。' }
  ];
  first.forEach(it => { it.dateKey = fd[it.name] || null; });
  let totalDone = 0;
  cycles.forEach(x => (x.items || []).forEach(it => { if (C.taskOf(it.id).status === 'done') totalDone++; }));
  const SKILLS = [
    { name: '初出茅庐', lv: 1, need: 8 },
    { name: '轻车熟路', lv: 2, need: 25 },
    { name: '融会贯通', lv: 3, need: 60 },
    { name: '炉火纯青', lv: 4, need: 100 }
  ];
  let curSkill = null, nextSkill = null;
  SKILLS.forEach(sk => { if (totalDone >= sk.need) curSkill = sk; else if (!nextSkill) nextSkill = sk; });
  const skillRow = SKILLS.filter(function (sk) { return totalDone >= sk.need; }).map(function (sk) {
    const isTop = curSkill && sk.lv === curSkill.lv;
    return {
      name: sk.name, art: sk.name, on: true, need: sk.need,
      sub: 'Lv' + sk.lv + (isTop && nextSkill ? ' · 再 ' + (nextSkill.need - totalDone) + ' 项升 Lv' + nextSkill.lv : (isTop ? ' · 已是最高级' : '')),
      desc: '累计完成 ' + sk.need + ' 项任务后点亮，当前 Lv' + sk.lv + '。'
    };
  });
  return {
    first: first,
    plan: (c.length ? c : []).map(bh => ({ name: bh.name, n: bh.n, on: bh.on, type: '收集章', desc: collectBadgeDesc(bh.name) })),
    skill: skillRow.map(it => Object.assign(it, { dateKey: it.need ? skillLevelKey(it.need) : null }))
  };
}

/* 单日掉落的章（H5 dayBadgesOf） */
function dayBadgesOf(cyc, key, st) {
  const out = [];
  const S = C.getS();
  const done = st.list.filter(i => C.taskOf(i.id).status === 'done');
  let early = false, night = false;
  done.forEach(i => {
    const h = new Date(C.taskOf(i.id).doneAt || 0).getHours();
    if (h < 9) early = true;
    if (h >= 22) night = true;
  });
  const note = ((S.notes || {})[cyc.id] || {})[key] || {};
  const clean = st.total > 0 && st.done === st.total && !(cyc.deferFrom && cyc.deferFrom[key]) && !!note.settled;
  const segs = (S.focus || []).filter(f => f.cycleId === cyc.id && f.date === key)
    .reduce((a, f) => a + (f.phases || []).filter(p => p.type === 'focus').length, 0);
  const over = st.done > 0 && st.doneMin >= cyc.minutes * 1.2;
  const fd = firstBadgeDates();
  Object.keys(fd).forEach(n => { if (fd[n] === key) out.push(n); });
  if (early) out.push('早鸟');
  if (night) out.push('月亮知道');
  if (clean) out.push('一干二净');
  if (segs >= 2) out.push('心无旁骛');
  if (over) out.push('超额怪');
  return out;
}


/* ===== H5 badgeListNow / primeSeenBadges / scanBadges 移植：新点亮的徽章进通知队列 ===== */
function badgeListNow() {
  const out = [];
  try {
    const g = collectGlobal();
    (g.first || []).forEach(function (b) { if (b.on) out.push({ key: 'f:' + b.name, name: b.name, desc: b.desc }); });
    (g.skill || []).forEach(function (b) { if (b.on) out.push({ key: 's:' + b.name, name: b.name, desc: b.desc }); });
    const cyc = C.activeCycle();
    if (cyc && typeof dayBadgesOf === 'function') {
      const today = C.D.todayKey();
      const fdToday = firstBadgeDates();
      dayBadgesOf(cyc, today, C.dayStats(cyc, today)).forEach(function (name) {
        if (fdToday[name] === today) return;
        out.push({ key: 'pd:' + cyc.id + ':' + today + ':' + name, name: name, desc: collectBadgeDesc(name) });
      });
    }
  } catch (e) {}
  return out;
}
function primeSeenBadges() {
  const S = C.getS();
  if (!S) return false;
  S.seenBadges = S.seenBadges || {};
  let changed = false;
  badgeListNow().forEach(function (x) { if (!S.seenBadges[x.key]) { S.seenBadges[x.key] = C.D.todayKey(); changed = true; } });
  return changed;
}
function scanBadges() {
  const S = C.getS();
  if (!S) return [];
  S.seenBadges = S.seenBadges || {};
  const fresh = [];
  badgeListNow().forEach(function (x) {
    if (!S.seenBadges[x.key]) { S.seenBadges[x.key] = C.D.todayKey(); fresh.push(x); }
  });
  return fresh;
}

module.exports = {
  NAMES: NAMES, badgeListNow: badgeListNow, primeSeenBadges: primeSeenBadges, scanBadges: scanBadges, badgeSrc: badgeSrc, collectBadges: collectBadges, collectBadgeDesc: collectBadgeDesc,
  fmtGotDate: fmtGotDate, badgeState: badgeState, journalPages: journalPages, focusStats: focusStats,
  firstBadgeDates: firstBadgeDates, skillLevelKey: skillLevelKey, collectGlobal: collectGlobal, dayBadgesOf: dayBadgesOf
};
