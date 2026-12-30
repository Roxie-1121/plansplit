/* 把小程序云端保存的整份 state（S）整理成给阿拆看的当前用户数据（与原型 chatUserData 字段对齐） */
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function cnDate(ms) {
  const d = new Date(ms + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
function addDaysKey(key, n) {
  const p = String(key || '').split('-').map(Number);
  if (p.length !== 3) return key;
  const t = Date.UTC(p[0], p[1] - 1, p[2]) + n * 86400000;
  const d = new Date(t);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
function activeCycleOf(state, today) {
  const cycles = (state && state.cycles) || [];
  const cur = cycles.find(function (c) { return c && c.id === state.activeId; });
  if (cur && cur.status === 'active' && cur.start <= today) return cur;
  return cycles.find(function (c) { return c && c.status === 'active' && c.start <= today; }) || null;
}
function dayStatsOf(state, cycle, key) {
  const ts = (state && state.ts) || {};
  const ids = (cycle && cycle.schedule && cycle.schedule[key]) || [];
  const items = (cycle && cycle.items) || [];
  const list = [];
  ids.forEach(function (id) {
    const it = items.find(function (x) { return x.id === id; });
    if (it) list.push(it);
  });
  let done = 0, min = 0, doneMin = 0;
  list.forEach(function (it) {
    min += it.minutes || 0;
    const st = ts[it.id] || {};
    if (st.status === 'done') { done++; doneMin += it.minutes || 0; }
  });
  return { list: list, total: list.length, done: done, min: min, doneMin: doneMin };
}
function buildChatUserData(state, opts) {
  state = state || {};
  opts = opts || {};
  const today = opts.today || cnDate(Date.now());
  const quota = opts.quota || {};
  const out = {
    date: today,
    aiChannel: 'cloud',
    chat: { limit: quota.limit || 10, left: (quota.left !== undefined ? quota.left : 'unknown') }
  };
  const cycles = state.cycles || [];
  out.cycles = cycles.map(function (c) {
    return {
      name: c.name, goal: c.goal, status: c.status, start: c.start, days: c.days, minutes: c.minutes,
      restDays: (c.restDays || []).join('/'), items: (c.items || []).length,
      done: (c.items || []).filter(function (it) { return ((state.ts || {})[it.id] || {}).status === 'done'; }).length
    };
  });
  out.waiting = cycles.filter(function (c) { return c.status === 'waiting'; }).length;
  out.archived = cycles.filter(function (c) { return c.status === 'archived'; }).length;
  out.trash = (state.trash || []).length;
  const cyc = activeCycleOf(state, today);
  if (cyc) {
    const st = dayStatsOf(state, cyc, today);
    const ts = state.ts || {};
    let backlog = 0;
    (cyc.items || []).forEach(function (it) { if ((ts[it.id] || {}).status === 'deferred') backlog += it.minutes || 0; });
    let totalDone = 0, totalCount = 0, totalDoneMin = 0, totalMin = 0;
    (cyc.items || []).forEach(function (it) {
      totalCount++; totalMin += it.minutes || 0;
      if ((ts[it.id] || {}).status === 'done') { totalDone++; totalDoneMin += it.minutes || 0; }
    });
    const pending = st.list.filter(function (it) { return (ts[it.id] || {}).status !== 'done'; });
    /* 连续打卡：今天有完成就从今天，否则从昨天起算（有完成的天数连续） */
    let streak = 0;
    let cur = st.done > 0 ? today : addDaysKey(today, -1);
    for (let n = 0; n < 400; n++) {
      const s2 = dayStatsOf(state, cyc, cur);
      if (s2.done > 0) { streak++; cur = addDaysKey(cur, -1); } else break;
    }
    const notes = ((state.notes || {})[cyc.id] || {})[today] || {};
    let focusMin = 0;
    (state.focus || []).forEach(function (f) {
      if (!f || f.date !== today) return;
      (f.phases || []).forEach(function (p) { if (p && p.type === 'focus' && p.ended) focusMin += (p.ms || 0); });
    });
    out.today = {
      plan: cyc.name,
      total: st.total, done: st.done, doneMin: st.doneMin, plannedMin: st.min,
      remaining: pending.length, remainingMin: Math.max(0, st.min - st.doneMin),
      backlogMin: backlog, canDeferToday: backlog < 200,
      cycleDone: totalDone, cycleTotal: totalCount, cyclePct: totalCount ? Math.round(totalDone / totalCount * 100) : 0,
      cycleDoneMin: totalDoneMin, cycleTotalMin: totalMin,
      streak: streak,
      settledToday: !!notes.settled, noteToday: notes.note || '',
      focusTodayMin: Math.round(focusMin / 60000),
      items: st.list.slice(0, 10).map(function (it) {
        const t = ts[it.id] || {};
        return { title: it.title, topic: it.topic, min: it.minutes, status: t.status || 'todo' };
      })
    };
  }
  return out;
}
module.exports = { buildChatUserData, cnDate, addDaysKey, activeCycleOf, dayStatsOf };
