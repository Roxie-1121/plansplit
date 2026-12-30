/* ==========================================================================
   并行时段：占用计算 / 最近空档 / 时间轴 / 冲突弹层 / 起始日选择
   硬上限 2：任何一天"进行中"的计划不超过 2 个，超限日期不可选
   ========================================================================== */
function cycleActiveOn(c, key) { return c.status === 'active' && key >= c.start && key <= cycleEndKey(c); }
function busyOn(key, excludeId) {
  let n = 0;
  (S.cycles || []).forEach(c => { if (c.id !== excludeId && cycleActiveOn(c, key)) n++; });
  return n;
}
/* 新计划按这个起始日排，整个窗口内每天是否都放得下（并行 ≤2） */
function startFits(days, startKey, excludeId) {
  const d0 = D.date(startKey);
  for (let i = 0; i < days; i++) {
    const k = D.key(D.addDays(d0, i));
    if (busyOn(k, excludeId) >= 2) return false;
  }
  return true;
}
/* 从 fromKey 起，第一个"整个窗口都放得下"的起始日；一年内都没有返回 null */
function findFreeStart(days, fromKey, excludeId) {
  let d = D.date(fromKey || D.todayKey());
  for (let i = 0; i < 365; i++) {
    const k = D.key(d);
    if (startFits(days, k, excludeId)) return k;
    d = D.addDays(d, 1);
  }
  return null;
}
function timelineHTML(fromKey, toKey, opt) {
  opt = opt || {};
  const start = D.date(fromKey), end = D.date(toKey);
  const total = Math.max(1, Math.round((end - start) / 86400000) + 1);
  let cells = '';
  for (let i = 0; i < total; i++) {
    const k = D.key(D.addDays(start, i));
    const n = busyOn(k, opt.excludeId);
    const cls = n >= 2 ? 'b2' : (n === 1 ? 'b1' : 'b0');
    cells += '<i class="tl ' + cls + (k === opt.marker ? ' mark' : '') + (k === D.todayKey() ? ' today' : '') + '"></i>';
  }
  return '<div class="timeline" style="grid-template-columns:repeat(' + total + ',1fr)">' + cells + '</div>';
}
function overlapList(fromKey, toKey, excludeId) {
  const out = [];
  (S.cycles || []).forEach(c => {
    if (c.id === excludeId || c.status !== 'active') return;
    const end = cycleEndKey(c);
    if (end >= fromKey && c.start <= toKey) out.push(c);
  });
  return out;
}

/* ---------- 冲突弹层 ---------- */
function openConflictSheet(o) {
  const today = D.todayKey();
  const end = D.key(D.addDays(D.date(o.current), o.days - 1));
  const rec = findFreeStart(o.days, today, o.excludeId);
  const hit = overlapList(o.current, end, o.excludeId);
  const stripFrom = today;
  const stripTo = D.key(D.addDays(D.date(end > today ? end : today), 20));
  if (!rec) {
    openLayer('<div class="sheet"><div class="sh-bar"></div>' +
      '<div class="sh-title">未来一年都排满了<small>并行上限 2 个</small></div>' +
      '<p class="fnote2" style="margin-top:10px">现在没有一个起始日能让这个计划完整排下。先到书架终止或等一个周期结束再开。</p>' +
      '</div>', { bottom: true });
    return;
  }
  const wrap = openLayer('<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">这段时间已有两个计划并行<small>并行上限 2 个</small></div>' +
    timelineHTML(stripFrom, stripTo, { excludeId: o.excludeId, marker: rec }) +
    '<div class="tl-axis"><span>' + D.md(stripFrom) + '</span><span>今天</span><span>' + D.md(stripTo) + '</span></div>' +
    '<div class="sh-lb">撞上的计划</div>' +
    (hit.length ? hit.map(c => '<div class="slot-row"><span class="dot"></span><b>' + esc(c.name) + '</b>' +
      '<small>' + D.md(c.start) + ' – ' + D.md(cycleEndKey(c)) + '</small></div>').join('') : '<p class="fnote2">—</p>') +
    '<div class="rec-box"><div class="rec-t">起始日修改至</div>' +
    '<div class="rec-d"><b>' + D.mdCN(rec) + ' ' + D.weekCN(rec) + '</b></div>' +
    '<div class="rec-s">那天起最多只有一个老计划在跑，排得下</div></div>' +
    '<p class="fnote2">只挪时段：期限 ' + o.days + ' 天、每日投入、知识点和任务项都不变。</p>' +
    '<button class="btn-full" id="useRec" style="width:100%;margin-top:12px">按 ' + D.md(rec) + ' 启用</button>' +
    '<div class="btn-row2" style="margin:10px 0 0"><div class="btn-ghost" data-act="pick">换个日子</div>' +
    (o.onPending ? '<div class="btn-ghost" data-act="pending">先存起来</div>' : '') + '</div></div>', { bottom: true });

  wrap.querySelector('#useRec').addEventListener('click', () => { closeLayer(wrap); o.onAccept(rec); });
  wrap.querySelector('[data-act="pick"]').addEventListener('click', () => {
    closeLayer(wrap);
    openStartPicker({ days: o.days, value: o.current, excludeId: o.excludeId, onPick: k2 => o.onAccept(k2) });
  });
  const pd = wrap.querySelector('[data-act="pending"]');
  if (pd) pd.addEventListener('click', () => { closeLayer(wrap); o.onPending(rec); });
}

/* ---------- 起始日选择（超限日期不可选） ---------- */
function openStartPicker(o) {
  const today = D.todayKey();
  const curVal = o.value && o.value >= today ? o.value : today;
  /* 当前值放不下就跳到最近的空档并预选它 */
  const rec = startFits(o.days, curVal, o.excludeId) ? null : findFreeStart(o.days, today, o.excludeId);
  let picked = rec || curVal;
  let cur = picked.slice(0, 7);
  const wrap = openLayer('<div class="sheet" id="pickSheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">选起始日<small>灰掉的日子排不下</small></div>' +
    '<div class="mnav" style="justify-content:space-between;margin:12px 0 8px"><s data-pm="-1">‹</s><b id="pmLabel"></b><s data-pm="1">›</s></div>' +
    '<div class="cal3" id="pmGrid"></div>' +
    '<div class="pick-msg" id="pickMsg"></div>' +
    '<button class="btn-full" id="pickOk" style="width:100%;margin-top:12px">确定</button></div>', { bottom: true });

  function paint() {
    const [y, m] = cur.split('-').map(Number);
    wrap.querySelector('#pmLabel').textContent = y + ' 年 ' + m + ' 月';
    const today = D.todayKey();
    let html = '';
    html += monthCells(y, m, (d, key) => {
      const past = key < today;
      const ok = !past && startFits(o.days, key, o.excludeId);
      const cls = (past ? 'off' : (ok ? 'ok' : 'no')) + (key === picked ? ' on' : '');
      return '<i class="' + cls + '" data-k="' + key + '"><s>' + d + '</s></i>';
    });
    wrap.querySelector('#pmGrid').innerHTML = html;
    wrap.querySelectorAll('#pmGrid [data-k]').forEach(n => {
      const k = n.dataset.k;
      n.addEventListener('click', () => {
        if (n.classList.contains('off') || n.classList.contains('no')) return;
        picked = k;
        paint();
      });
    });
    const msg = wrap.querySelector('#pickMsg');
    const okNow = picked >= today && startFits(o.days, picked, o.excludeId);
    msg.textContent = okNow ? (D.mdCN(picked) + ' 起排得下') : '这个日期放不下，换一天';
    msg.classList.toggle('bad', !okNow);
    wrap.querySelector('#pickOk').classList.toggle('off', !okNow);
  }
  wrap.querySelectorAll('[data-pm]').forEach(n => n.addEventListener('click', () => {
    const [y, m] = cur.split('-').map(Number);
    const d = new Date(y, m - 1 + (+n.dataset.pm), 1);
    cur = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    UI.pickMonth = cur; paint();
  }));
  wrap.querySelector('#pickOk').addEventListener('click', () => {
    if (picked < D.todayKey() || !startFits(o.days, picked, o.excludeId)) return;
    closeLayer(wrap); o.onPick(picked);
  });
  paint();
}
