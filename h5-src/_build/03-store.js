/* ==========================================================================
   状态层：localStorage 持久化 / 种子数据 / 查询与变更
   ========================================================================== */
const STORE_KEY = 'plansplit.mobile.exp.d.v1';
const STORE_REV = 4;   // 存档结构版本：不一致就丢弃旧数据，回到初始演示状态
const STORAGE_OK = (function () {
  try { window.localStorage.setItem('__ps_probe__', '1'); window.localStorage.removeItem('__ps_probe__'); return true; }
  catch (e) { return false; }
})();
let S = null;
const UI = {
  date: null,          // 打卡页当前查看日
  progDim: 'month',    // week | month | all
  heatMonth: null,     // 'YYYY-MM'
  pvDay: null,         // 预览页选中的日期
  pickMonth: null,     // 起始日选择器当前月
  multi: [],           // 多选中的 taskId
  dragging: null
};

function nowISO() { return new Date().toISOString(); }

/* ---------------- 计划手账颜色 / 书本尺寸：建本时固定，与当前小程序同步 ---------------- */
const BOOK_COLORS = ['c-cream', 'c-blue', 'c-ink', 'c-sage', 'c-orange', 'c-plum', 'c-teal', 'c-rose'];
function ensureBookLook(st) {
  if (!st || !Array.isArray(st.cycles)) return false;
  let changed = false;
  const used = {};
  st.cycles.forEach(c => { if (c && c.bookColor) used[c.bookColor] = 1; });
  st.cycles.forEach(c => {
    if (!c) return;
    if (!c.bookColor) {
      let pick = '';
      for (let i = 0; i < BOOK_COLORS.length; i++) {
        if (!used[BOOK_COLORS[i]]) { pick = BOOK_COLORS[i]; break; }
      }
      if (!pick) pick = BOOK_COLORS[st.cycles.indexOf(c) % BOOK_COLORS.length];
      c.bookColor = pick;
      used[pick] = 1;
      changed = true;
    }
    const name = String(c.name || '');
    if (!c.bookW) { c.bookW = 32 + (name.length % 4) * 5; changed = true; }
    if (!c.bookH) { c.bookH = 118 + ((Number(c.days) || 0) % 5) * 8; changed = true; }
  });
  return changed;
}
function bookColorOf(c) {
  if (c && c.bookColor) return c.bookColor;
  const key = String((c && (c.id || c.createdAt || c.name)) || '');
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return BOOK_COLORS[h % BOOK_COLORS.length];
}

/* ---------------- 种子数据 ---------------- */
function seedState() {
  /* 首次进入：空书架、空记录，一切从新建计划开始 */
  return {
    activeId: null,
    cycles: [],
    ts: {},
    notes: {},
    focus: [],
    trash: [],
    seenBadges: {},
    tour: {},
    createdAt: nowISO()
  };
}

function buildTopicList(items) {
  const map = {}, out = [];
  items.forEach(i => {
    if (!map[i.topicId]) {
      map[i.topicId] = { id: i.topicId, name: i.topic, stack: i.stack, color: i.color, order: i.stackTopicOrder, count: 0 };
      out.push(map[i.topicId]);
    }
    map[i.topicId].count++;
  });
  return out;
}

/* ---------------- 读写 ---------------- */
function loadState() {
  if (!STORAGE_OK) return seedState();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.rev === STORE_REV && parsed.cycles && parsed.cycles.length) return parsed;
    }
  } catch (e) { console.warn('读取失败', e); }
  return seedState();
}
function saveState() {
  if (!STORAGE_OK) return;
  S.rev = STORE_REV;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch (e) { /* 写入失败不打断操作 */ }
}
function resetDemo() {
  DAY_OFFSET = 0; saveDayOffset();
  S = seedState(); UI.date = D.todayKey();
  UI.multi = []; UI.progDim = 'month'; UI.heatMonth = null; UI.pvDay = null; UI.pickMonth = null;
  if (typeof WIZ !== 'undefined' && WIZ && typeof WIZ.reset === 'function') WIZ.reset();
  if (typeof CHAT !== 'undefined') { CHAT.msgs = null; CHAT.typing = false; CHAT.draft = ''; CHAT.keepFocus = false; }
  if (typeof COACH !== 'undefined') COACH = null;
  if (typeof BADGE_QUEUE !== 'undefined') BADGE_QUEUE.length = 0;
  if (typeof BADGE_SHOWING !== 'undefined') BADGE_SHOWING = false;
  const c = document.getElementById('coach'); if (c) c.innerHTML = '';
  const b = document.getElementById('badgeToast'); if (b) b.innerHTML = '';
  saveState();
}

/* ---------------- 查询 ---------------- */
function getCycle(id) { return S.cycles.find(c => c.id === id); }
function activeCycles() {
  const today = D.todayKey();
  return S.cycles.filter(c => c.status === 'active' && c.start <= today);
}
function activeCycle() {
  const today = D.todayKey();
  const cur = getCycle(S.activeId);
  if (cur && cur.status === 'active' && cur.start <= today) return cur;
  return activeCycles()[0] || null;
}
function itemById(cycle, id) { return cycle.items.find(i => i.id === id); }
function taskOf(id) { S.ts = S.ts || {}; return S.ts[id] || (S.ts[id] = { status: 'todo' }); }
function itemDay(cycle, id) {
  const sch = cycle.schedule;
  for (const k in sch) { if (sch[k] && sch[k].indexOf(id) >= 0) return k; }
  return null;
}
function dayItems(cycle, key) {
  const list = (cycle.schedule[key] || []).map(id => itemById(cycle, id)).filter(Boolean);
  /* 排序：未完成在前（顺延来的靠前），已完成的整组沉到最底；同组按原顺序号，撤销后自然回到原位 */
  const order = (a, b) => {
    const sa = taskOf(a.id), sb = taskOf(b.id);
    const da = sa.status === 'done' ? 1 : 0, db = sb.status === 'done' ? 1 : 0;
    if (da !== db) return da - db;
    const pa = (sa.status === 'deferred') ? 0 : 1, pb = (sb.status === 'deferred') ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return (a.order || 0) - (b.order || 0);
  };
  return list.sort(order);
}
function dayStats(cycle, key) {
  if (!cycle || !cycle.schedule) return { total: 0, done: 0, min: 0, doneMin: 0, list: [] };
  const list = dayItems(cycle, key);
  let done = 0, min = 0, doneMin = 0;
  list.forEach(i => {
    min += i.minutes;
    const st = taskOf(i.id);
    if (st.status === 'done') { done++; doneMin += i.minutes; }
  });
  return { list: list, total: list.length, done: done, min: min, doneMin: doneMin };
}
function todayKeyFor(cycle) { return D.todayKey(); }
function isRest(cycle, key) {
  if (!cycle) return false;
  if (cycle.restOverride && Object.prototype.hasOwnProperty.call(cycle.restOverride, key)) return !!cycle.restOverride[key];
  return (cycle.restDays || []).indexOf(D.date(key).getDay()) >= 0;
}
function setRest(cycle, key, v) {
  cycle.restOverride = cycle.restOverride || {};
  cycle.restOverride[key] = !!v;
}
function cycleEndKey(cycle) {
  if (!cycle) return ''; return D.key(D.addDays(D.date(cycle.start), (cycle.days || 1) - 1)); }
/* 日状态：rest（休息日/无任务）| empty（活跃却空，理论上会被归一）| pending | done */
function dayState(cycle, key) {
  const st = dayStats(cycle, key);
  if (st.total === 0) return isRest(cycle, key) ? 'rest' : 'empty';
  return st.done === st.total ? 'done' : 'pending';
}
/* 无任务日归一：活跃却一天都没任务 → 转休息 */
function normalizeDay(cycle, key) {
  if (!key) return false;
  if (key < cycle.start || key > cycleEndKey(cycle)) return false;
  if ((cycle.schedule[key] || []).length) return false;
  if (isRest(cycle, key)) return false;
  setRest(cycle, key, true);
  delete cycle.schedule[key];
  return true;
}
/* 到期收尾：生成报告 + 归档 + 释放并行名额 */
function finishCycle(cycle, auto) {
  const st = cycleDoneStats(cycle);
  if (!S.firstArchiveAt) S.firstArchiveAt = D.todayKey();
  cycle.status = 'archived';
  cycle.report = { pct: st.pct, done: st.done, total: st.total, at: D.todayKey(), auto: !!auto };
  if (S.activeId === cycle.id) {
    const next = S.cycles.find(c => c.status === 'active' && c.id !== cycle.id);
    S.activeId = next ? next.id : null;
  }
  saveState();
  return cycle.report;
}
function cycleDoneStats(cycle) {
  let done = 0, total = cycle.items.length, doneMin = 0, totalMin = 0;
  cycle.items.forEach(i => {
    totalMin += i.minutes;
    if (taskOf(i.id).status === 'done') { done++; doneMin += i.minutes; }
  });
  return { done: done, total: total, doneMin: doneMin, totalMin: totalMin, pct: total ? Math.round(done / total * 100) : 0 };
}
function streakDays(cycle) {
  let n = 0;
  let d = D.date(D.todayKey());
  for (let i = 0; i < cycle.days; i++) {
    const k = D.key(d);
    if (isRest(cycle, k)) { d = D.addDays(d, -1); continue; }
    const st = dayStats(cycle, k);
    if (st.total > 0 && st.done === st.total) { n++; d = D.addDays(d, -1); }
    else break;
  }
  return n;
}

/* ---------------- 变更 ---------------- */
function completeItem(cycle, id) {
  const st = taskOf(id);
  /* 记住完成前是不是「顺延来的」：撤销时要回到顺延状态，否则积压/标签会丢 */
  st.wasDeferred = (st.status === 'deferred');
  st.status = 'done'; st.doneAt = nowISO(); st.deferDays = st.deferDays || 0;
  saveState();
}
function undoItem(cycle, id) {
  const st = taskOf(id);
  st.status = st.wasDeferred ? 'deferred' : 'todo';
  delete st.wasDeferred; delete st.doneAt;
  if (cycle) {
    const k = itemDay(cycle, id);
    const book = S.notes && S.notes[cycle.id];
    if (k && book && book[k]) delete book[k].settled;
  }
  saveState();
}

function nextActiveDay(cycle, fromKey) {
  let d = D.addDays(D.date(fromKey), 1);
  for (let i = 0; i < cycle.days + 7; i++) {
    const k = D.key(d);
    if (!isRest(cycle, k)) return k;
    d = D.addDays(d, 1);
  }
  return D.key(d);
}
/* 顺延落点：明天起第一个「已排 + 本项 ≤ 每日投入」的活跃日，都满则退到最近活跃日，且不越过周期末 */
function pickDeferDay(cycle, minutes) {
  const end = cycleEndKey(cycle);
  let d = D.addDays(D.date(D.todayKey()), 1);
  let fallback = null;
  for (let i = 0; i < (cycle.days || 30) + 7; i++) {
    const k = D.key(d);
    if (k > end) break;
    if (!isRest(cycle, k)) {
      if (!fallback) fallback = k;
      const used = (cycle.schedule[k] || []).reduce((a, id2) => a + ((itemById(cycle, id2) || {}).minutes || 0), 0);
      if (used + minutes <= cycle.minutes) return { key: k, over: false };
    }
    d = D.addDays(d, 1);
  }
  return { key: fallback || end, over: true };
}
function deferItem(cycle, id, fromKey) {
  const it = itemById(cycle, id);
  const target = pickDeferDay(cycle, it ? it.minutes : 0);
  const from = fromKey || itemDay(cycle, id);
  moveItemRaw(cycle, id, target.key);
  const st = taskOf(id);
  st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
  if (!S.firstDeferAt) S.firstDeferAt = D.todayKey();
  if (from && from !== target.key) {
    cycle.deferFrom = cycle.deferFrom || {};
    cycle.deferFrom[from] = (cycle.deferFrom[from] || 0) + 1;
    normalizeDay(cycle, from);
  }
  saveState();
  return target;
}
function moveItemRaw(cycle, id, toKey) {
  for (const k in cycle.schedule) {
    const i = cycle.schedule[k].indexOf(id);
    if (i >= 0) cycle.schedule[k].splice(i, 1);
  }
  if (!cycle.schedule[toKey]) cycle.schedule[toKey] = [];
  cycle.schedule[toKey].push(id);
  setRest(cycle, toKey, false);
}
function deleteItem(cycle, id) {
  const it = itemById(cycle, id);
  const dayKey = itemDay(cycle, id);
  for (const k in cycle.schedule) {
    const i = cycle.schedule[k].indexOf(id);
    if (i >= 0) cycle.schedule[k].splice(i, 1);
  }
  cycle.items = cycle.items.filter(x => x.id !== id);
  delete S.ts[id];
  normalizeDay(cycle, dayKey);
  saveState();
  return dayKey;
}
/* ---------- 回收站：只存被删掉的已归档手账，7 天内可恢复 ---------- */
function deleteCycleToTrash(id) {
  const c = getCycle(id);
  if (!c) return { ok: false, msg: '没找到这本书' };
  if (c.status !== 'archived') return { ok: false, msg: '只有已归档的手账才能删除' };
  S.cycles = S.cycles.filter(x => x.id !== id);
  S.trash = (S.trash || []).filter(t => t && t.cycle);
  S.trash.unshift({ id: uid('tr'), name: c.name, cycle: c, archivedAt: (c.report && c.report.at) || c.endDate || D.todayKey(), deletedAt: nowISO() });
  if (S.activeId === id) S.activeId = null;
  saveState();
  return { ok: true };
}
function restoreTrashBook(trId) {
  const idx = S.trash.findIndex(t => t.id === trId && t.cycle);
  if (idx < 0) return;
  const t = S.trash[idx];
  S.trash.splice(idx, 1);
  S.cycles.push(t.cycle);
  if (typeof ensureBookLook === 'function') ensureBookLook(S);
  saveState();
}
function purgeTrashBook(trId) {
  S.trash = (S.trash || []).filter(t => t.id !== trId);
  saveState();
}
function trashDaysLeft(t) {
  const ms = Date.now() - new Date(t.deletedAt || nowISO()).getTime();
  return Math.max(0, 7 - Math.floor(ms / 86400000));
}
function purgeExpiredTrash() {
  const before = (S.trash || []).length;
  S.trash = (S.trash || []).filter(t => t && t.cycle && trashDaysLeft(t) > 0);
  return before !== S.trash.length;
}


/* 合法拖拽区间（用于拖起时高亮）*/
function allowedDropRange(cycle, id) {
  const it = itemById(cycle, id);
  if (!it) return null;
  const same = cycle.items.filter(x => x.stack === it.stack).sort((a, b) => a.order - b.order);
  const idx = same.findIndex(x => x.id === id);
  const prev = same[idx - 1], next = same[idx + 1];
  return {
    min: prev ? itemDay(cycle, prev.id) : cycle.start,
    maxEx: next ? itemDay(cycle, next.id) : D.key(D.addDays(D.date(cycleEndKey(cycle)), 1))
  };
}

/* 任务项拖拽：序号边界校验 + 无任务日归一 + 超载提醒 */
function canMoveItem(cycle, id, toKey) {
  const it = itemById(cycle, id);
  if (!it) return { ok: false, msg: '任务不见了' };
  const same = cycle.items.filter(x => x.stack === it.stack).sort((a, b) => a.order - b.order);
  const idx = same.findIndex(x => x.id === id);
  const prev = same[idx - 1], next = same[idx + 1];
  const prevDay = prev ? itemDay(cycle, prev.id) : null;
  const nextDay = next ? itemDay(cycle, next.id) : null;
  const t = toKey;
  if (prevDay && t < prevDay) return { ok: false, msg: '任务先后顺序不能乱：只能拖在前置任务之后、后置任务之前哦' };
  if (nextDay && t >= nextDay) return { ok: false, msg: '任务先后顺序不能乱：只能拖在前置任务之后、后置任务之前哦' };
  if (prevDay && t === prevDay) return { ok: true, afterPrev: prev.id };
  return { ok: true };
}
function moveItemTo(cycle, id, toKey, afterId) {
  const fromKey = itemDay(cycle, id);
  if (!fromKey || fromKey === toKey) return { ok: false };
  const check = canMoveItem(cycle, id, toKey);
  if (!check.ok) return check;
  const wasRest = isRest(cycle, toKey);
  moveItemRaw(cycle, id, toKey);
  if (afterId) {
    const arr = cycle.schedule[toKey];
    const i = arr.indexOf(id);
    if (i >= 0) { arr.splice(i, 1); const j = arr.indexOf(afterId); arr.splice(j >= 0 ? j + 1 : arr.length, 0, id); }
  }
  const over = dayStats(cycle, toKey).min > cycle.minutes * 1.2;
  let emptied = false;
  if ((cycle.schedule[fromKey] || []).length === 0) { setRest(cycle, fromKey, true); delete cycle.schedule[fromKey]; emptied = true; }
  saveState();
  return { ok: true, wasRest: wasRest, over: over, emptied: emptied, from: fromKey };
}

/* 休息日拖拽：中间任务块按顺序轮转顺移 */
function moveRestDay(cycle, fromKey, toKey) {
  const endKey = cycleEndKey(cycle);
  if (fromKey < cycle.start || toKey < cycle.start || fromKey > endKey || toKey > endKey) {
    return { ok: false, msg: '只在计划周期内的日期里挪休息日' };
  }
  if (fromKey === toKey) return { ok: false, msg: '原地不用动哦' };
  if (isRest(cycle, toKey)) return { ok: false, msg: '目标日期也是休息日，不用调哦' };
  const a = fromKey < toKey ? fromKey : toKey;
  const b = fromKey < toKey ? toKey : fromKey;
  const keys = [];
  let d = D.date(a);
  while (D.key(d) <= b) { keys.push(D.key(d)); d = D.addDays(d, 1); }
  const activeKeys = keys.filter(k => !isRest(cycle, k));
  const blocks = activeKeys.map(k => (cycle.schedule[k] || []).slice());
  setRest(cycle, fromKey, false);
  setRest(cycle, toKey, true);
  const newActive = keys.filter(k => !isRest(cycle, k));
  keys.forEach(k => { if (isRest(cycle, k)) delete cycle.schedule[k]; });
  newActive.forEach((k, i) => {
    const block = blocks[i] || [];
    if (block.length) cycle.schedule[k] = block; else delete cycle.schedule[k];
  });
  // 无任务日归一
  let norm = 0;
  newActive.forEach(k => { if ((cycle.schedule[k] || []).length === 0) { setRest(cycle, k, true); norm++; } });
  saveState();
  return { ok: true, norm: norm };
}

/* 过期未处理 → 自动顺延到最近活跃日 */

/* ===== 顺延积压冻结：>200 触发；冻结期间不出现下一日计划；≤100 解除 ===== */
function _ovItem(cycle, id) {
  if (typeof itemById === 'function') { const it = itemById(cycle, id); if (it) return it; }
  return (cycle.items || []).find(function (x) { return x.id === id; });
}
function _ovDayMin(cycle, key) {
  let m = 0;
  (cycle.schedule && cycle.schedule[key] ? cycle.schedule[key] : []).forEach(function (id) {
    const t = taskOf(id); const it = _ovItem(cycle, id);
    if (t && t.status !== 'done' && it) m += it.minutes;
  });
  return m;
}
function _ovShiftFuture(cycle, fromKey) {
  const sch = {};
  Object.keys(cycle.schedule || {}).forEach(function (k) {
    const nk = k >= fromKey ? D.key(D.addDays(D.date(k), 1)) : k;
    (cycle.schedule[k] || []).forEach(function (id) { (sch[nk] = sch[nk] || []).push(id); });
  });
  cycle.schedule = sch;
  if (cycle.restOverride) {
    const ro = {};
    Object.keys(cycle.restOverride).forEach(function (k) {
      const nk = k >= fromKey ? D.key(D.addDays(D.date(k), 1)) : k;
      ro[nk] = cycle.restOverride[k];
    });
    cycle.restOverride = ro;
  }
  /* 冻结整体后移：天数的分母不变，把计划起点也往后挪一天，保证 第 x / xx 天 的 x 和 xx 都不变 */
  if (cycle.start) cycle.start = D.key(D.addDays(D.date(cycle.start), 1));
}
function normalizeOverdue(cycle) {
  const today = D.todayKey();
  const overdue = [];
  Object.keys(cycle.schedule || {}).forEach(function (k) {
    if (k >= today) return;
    (cycle.schedule[k] || []).forEach(function (id) {
      const st = taskOf(id);
      if (st && st.status !== 'done') overdue.push({ id: id, k: k });
    });
  });
  const hold = (cycle.hold && cycle.hold.on) ? cycle.hold : null;
  if (hold && (!hold.since || today > hold.since)) {
    let overdueMin = 0;
    overdue.forEach(function (o) { const it = _ovItem(cycle, o.id); if (it) overdueMin += it.minutes; });
    if (overdueMin > 100) {
      /* 还在 100 以上：整体后移一天；不加入今天原计划，当前任务池强制落到今天（休息日也保留） */
      _ovShiftFuture(cycle, today);
      overdue.forEach(function (o) {
        moveItemRaw(cycle, o.id, today);
        const st = taskOf(o.id);
        st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
        if (o.k && o.k !== today) {
          cycle.deferFrom = cycle.deferFrom || {};
          cycle.deferFrom[o.k] = (cycle.deferFrom[o.k] || 0) + 1;
        }
      });
      if (typeof setRest === 'function') setRest(cycle, today, false);
      hold.since = today; cycle.hold = hold;
      saveState(); return overdue.length;
    }
    cycle.hold = null;
  }
  if (overdue.length) {
    let target = today;
    if (isRest(cycle, target)) target = nextActiveDay(cycle, D.key(D.addDays(D.date(target), -1)));
    overdue.forEach(function (o) {
      moveItemRaw(cycle, o.id, target);
      const st = taskOf(o.id);
      st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
      if (o.k && o.k !== target) {
        cycle.deferFrom = cycle.deferFrom || {};
        cycle.deferFrom[o.k] = (cycle.deferFrom[o.k] || 0) + 1;
      }
    });
  }
  if (!(cycle.hold && cycle.hold.on)) {
    if (_ovDayMin(cycle, today) > 200) cycle.hold = { on: true, since: today };
  }
  saveState();
  return overdue.length;
}


/* ---------- 暂停计划 / 继续计划 ---------- */
function pauseCycle(c) {
  if (!c || c.status !== 'active') return;
  c.status = 'waiting';
  c.paused = true;
  c.pausedAt = D.todayKey();
  c.pausedStart = c.start;
  if (S.activeId === c.id) {
    const next = S.cycles.find(x => x.status === 'active' && x.id !== c.id);
    S.activeId = next ? next.id : null;
  }
  saveState();
}
/* 继续：已完成的留在历史页，未完成的按新起始日重排；期限/每日投入/栈都不变 */
function resumePlan(c, startKey) {
  const remaining = (c.items || []).filter(i => (taskOf(i.id) || {}).status !== 'done');
  const templateKey = (c.stacks[0] || {}).templateKey || resolveTemplate(c.goal);
  const selected = c.stacks.map((s, i) => ({ name: s.name, weight: s.weight, color: s.color, templateKey: templateKey || '__generic__', stackIndex: i }));
  const cfg = { selected: selected, start: startKey, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm };
  const res = pack(cfg, remaining);
  const keep = {};
  Object.keys(c.schedule || {}).forEach(k => {
    const ids = (c.schedule[k] || []).filter(id => (taskOf(id) || {}).status === 'done');
    const nt = (S.notes[c.id] || {})[k];
    if (ids.length || (nt && nt.note)) keep[k] = ids;
  });
  const merged = Object.assign({}, keep);
  res.days.forEach(d => { if (d.items.length) merged[d.key] = d.items.map(i => i.id); });
  c.schedule = merged;
  c.start = startKey;
  c.status = 'active';
  c.paused = false;
  c.resumedAt = D.todayKey();
  if (S.activeId == null) S.activeId = c.id;
  saveState();
  return res;
}

/* ---------- 周期状态同步：没到起始日的一律当作待读 ---------- */
function syncCycleStatus() {
  const today = D.todayKey();
  let changed = false;
  (S.cycles || []).forEach(c => {
    if (!c || c.status === 'archived') return;
    if (c.status === 'active' && c.start > today) {
      c.status = 'waiting'; c.autoWait = true; changed = true;
    } else if (c.status === 'waiting' && c.autoWait && c.start <= today && today <= cycleEndKey(c) && activeCycles().length < 2) {
      c.status = 'active'; c.autoWait = false; changed = true;
    }
  });
  if (activeCycles().length >= 2 && !S.firstParallelAt) { S.firstParallelAt = today; changed = true; }
  if ((S.cycles || []).some(c => c && c.status === 'waiting') && !S.firstWaitingAt) { S.firstWaitingAt = today; changed = true; }
  if (changed) {
    const cur = getCycle(S.activeId);
    if (!cur || cur.status !== 'active') {
      const next = (S.cycles || []).find(c => c.status === 'active' && c.start <= today);
      S.activeId = next ? next.id : null;
    }
    saveState();
  }
  return changed;
}
const DAY_KEY = 'plansplit.dayOffset';
function loadDayOffset() {
  try { if (STORAGE_OK) DAY_OFFSET = parseInt(localStorage.getItem(DAY_KEY) || '0', 10) || 0; } catch (e) {}
}
function saveDayOffset() {
  try { if (STORAGE_OK) localStorage.setItem(DAY_KEY, String(DAY_OFFSET)); } catch (e) {}
}

/* 积压冻结：当日未完成（含顺延）>200 触发；冻结期间 >100 不能继续顺延 */
function deferWouldOverflow(cycle, ids) {
  if (cycle && cycle.hold && cycle.hold.on) {
    if (_ovDayMin(cycle, D.todayKey()) > 100) return true;
  }
  const set = ids || [];
  let pending = 0;
  (cycle.items || []).forEach(function (it) {
    if (set.indexOf(it.id) >= 0) return;
    const t = taskOf(it.id);
    if (t.status === 'deferred') pending += it.minutes;
  });
  set.forEach(function (id) {
    const it = _ovItem(cycle, id);
    if (!it) return;
    const t = taskOf(id);
    if (t.status === 'done' || t.status === 'deferred') return;
    pending += it.minutes;
  });
  return pending > 200;
}
