/* ==========================================================================
   专注时钟 v2
   规则：不预设单轮时长（任务自带分钟数，按实际走过的时长计）
        一项做完 → 进休息 → 下一项；全做完自动收尾
        歌词式任务列表：完成一项即消失，整体上移，进行中居中高亮
   ========================================================================== */
let focusTimer = null;

function focusNow() { return Date.now(); }
function activeFocus() { return (S.focus || []).find(f => !f.endedAt) || null; }
function focusPhase(f) { return f.phases[f.cur] || null; }
function phaseElapsed(p, now) { const end = p.pausedAt || now; return Math.max(0, end - p.startAt - (p.pausedMs || 0)); }
function phaseRemain(p, now) { return Math.max(0, (p.dur || 0) - phaseElapsed(p, now)); }
function fmtMS(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function focusCycleOf(f) { return getCycle(f.cycleId); }
function focusTaskOf(f, id) { const c = focusCycleOf(f); return c ? itemById(c, id) : null; }
function focusRemaining(f) {
  return f.taskIds.filter(id => f.doneTaskIds.indexOf(id) < 0 && taskOf(id).status !== 'done')
    .map(id => focusTaskOf(f, id)).filter(Boolean);
}
function focusMinutes(f) {
  let ms = 0;
  f.phases.forEach(p => {
    if (p.type !== 'focus') return;
    ms += p.ended ? (p.ms || 0) : Math.min(phaseElapsed(p, focusNow()), 24 * 3600 * 1000);
  });
  return Math.max(0, Math.round(ms / 60000));
}
function focusSegments(f) {
  return f.phases.filter(p => p.type === 'focus' && (p.ended ? (p.ms || 0) : phaseElapsed(p, focusNow())) >= 60000).length;
}
/* 周期内专注统计：和「计划完成分钟」分开算 */
function focusStats(cycle) {
  const list = (S.focus || []).filter(f => !cycle || f.cycleId === cycle.id);
  let ms = 0, seg = 0;
  list.forEach(f => f.phases.forEach(p => {
    if (p.type !== 'focus') return;
    const d = p.ended ? (p.ms || 0) : Math.min(phaseElapsed(p, focusNow()), 24 * 3600 * 1000);
    ms += d;
    if (d >= 60000) seg++;
  }));
  return { min: Math.round(ms / 60000), seg: seg, count: list.length };
}

/* ---------- 配置层 ---------- */
function openFocusConfig(preId) {
  const cyc = activeCycle();
  if (!cyc) { toast('先有一个进行中的计划'); return; }
  if (activeFocus()) { openFocusRunner(activeFocus()); return; }
  const st = dayStats(cyc, D.todayKey());
  const todo = st.list.filter(i => taskOf(i.id).status !== 'done');
  if (!todo.length) { toast('今天没有待做的任务了，歇着吧'); return; }
  const sorted = todo.slice().sort((a, b) => a.minutes - b.minutes);
  const picked = preId ? [preId] : todo.map(i => i.id);      // 默认全选，按清单顺序做
  const order = preId ? [preId] : todo.map(i => i.id);
  const state = { breakMin: 5, taskIds: picked.slice() };
  const totalMin = () => todo.filter(i => state.taskIds.indexOf(i.id) >= 0).reduce((a, i) => a + i.minutes, 0);

  const wrap = openLayer('<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">开始专注<small>一项做完，歇一会儿，再做下一项</small></div>' +
    '<div class="sh-lb">这次做哪几项（按顺序来）</div>' +
    '<div class="flist" id="flist">' + order.map(id => {
      const i = todo.find(x => x.id === id);
      const on = state.taskIds.indexOf(id) >= 0;
      return '<div class="fli' + (on ? ' on' : '') + '" data-t="' + id + '">' +
        '<span class="fl-ck">' + (on ? ICON.check : '') + '</span>' +
        '<div class="fl-t"><b>' + esc(i.title) + '</b><small>' + esc(i.stack) + ' · ' + i.minutes + ' 分钟</small></div>' +
        '</div>';
    }).join('') + '</div>' +
    '<div class="sh-lb">每项之间休息</div><div class="chips-line" id="fbrk">' +
    [3, 5, 10].map(m => '<span class="' + (m === 5 ? 'on' : '') + '" data-b="' + m + '">' + m + ' 分钟</span>').join('') + '</div>' +
    '<div class="fsum" id="fsum"></div>' +
    '<button class="btn-full" id="beginFocus" style="width:100%;margin-top:12px;margin-bottom:6px">开始专注</button></div>',
    { bottom: true, onMount: w => {
      const paint = () => {
        w.querySelectorAll('[data-t]').forEach(n => {
          const on = state.taskIds.indexOf(n.dataset.t) >= 0;
          n.classList.toggle('on', on);
          n.querySelector('.fl-ck').innerHTML = on ? ICON.check : '';
        });
        w.querySelector('#fsum').textContent = state.taskIds.length
          ? ('约 ' + totalMin() + ' 分钟的内容 · 中间穿插 ' + (state.taskIds.length - 1) + ' 次休息')
          : '至少选一项';
        w.querySelector('#beginFocus').classList.toggle('off', !state.taskIds.length);
      };
      w.querySelectorAll('[data-t]').forEach(n => n.addEventListener('click', () => {
        const id = n.dataset.t, i = state.taskIds.indexOf(id);
        if (i >= 0) state.taskIds.splice(i, 1); else state.taskIds.push(id);
        paint();
      }));
      w.querySelectorAll('[data-b]').forEach(c => c.addEventListener('click', () => {
        state.breakMin = +c.dataset.b;
        w.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x === c));
      }));
      w.querySelector('#beginFocus').addEventListener('click', () => {
        if (!state.taskIds.length) { toast('至少选一项再开始'); return; }
        closeLayer(w); startFocus(state, order);
      });
      paint();
    }});
  if (typeof tourShowGroup === 'function') tourShowGroup('focus');
}

/* ---------- 开始 ---------- */
function startFocus(state, order) {
  const cyc = activeCycle();
  if (!cyc) { toast('现在没有进行中的计划，去书架挑一本继续'); return; }
  const ids = state.taskIds.slice();
  if (order) ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const f = {
    id: uid('fo'), cycleId: cyc.id, date: D.todayKey(),
    taskIds: ids, plan: { breakMin: state.breakMin },
    startedAt: nowISO(), endedAt: null, result: null, doneTaskIds: [],
    phases: [], cur: 0
  };
  const first = focusTaskOf(f, ids[0]);
  pushPhase(f, 'focus', ids[0], (first ? first.minutes : 25) * 60000);
  S.focus = S.focus || [];
  S.focus.unshift(f);
  if (!S.firstFocusAt) S.firstFocusAt = D.todayKey();
  saveState();
  openFocusRunner(f);
  toast('开始专注 · 从「' + (first ? first.title : '') + '」开始', 'ok');
}
function pushPhase(f, type, taskId, dur) {
  f.phases.push({ type: type, taskId: taskId || null, dur: dur || 0, startAt: focusNow(), pausedMs: 0, pausedAt: null, ended: false, ms: 0 });
  f.cur = f.phases.length - 1;
  saveState();
}

/* ---------- 运行层（歌词式） ---------- */
function focusLines(f) {
  const cur = focusPhase(f);
  const left = focusRemaining(f);
  const lines = [];
  if (cur && cur.type === 'break') lines.push({ type: 'rest', on: true });
  left.forEach((t, i) => {
    lines.push({ type: 'task', id: t.id, item: t, on: !!(cur && cur.type === 'focus' && cur.taskId === t.id) });
    if (i < left.length - 1) lines.push({ type: 'rest', on: false });
  });
  return lines;
}
function openFocusRunner(f) {
  stopFocusTicker();
  lastTrackY = null;
  const layer = document.getElementById('layer');
  layer.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'focus-ov';
  el.id = 'focusOv';
  layer.appendChild(el);
  paintFocusRunner(f);
  startFocusTicker();
  if (typeof tourShowGroup === 'function') tourShowGroup('focusrun');
}
function closeFocusOverlay() {
  const ov = document.getElementById('focusOv');
  if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
}
function paintFocusRunner(f) {
  const ov = document.getElementById('focusOv');
  if (!ov) return;
  const cur = focusPhase(f);
  if (!cur) return;
  const isBreak = cur.type === 'break';
  const left = focusRemaining(f);
  const doneN = f.doneTaskIds.length;
  const totalN = f.taskIds.length;
  const lines = focusLines(f);

  ov.innerHTML =
    '<div class="fo-top"><span>' + (isBreak ? '休息中' : '第 ' + (doneN + 1) + ' / ' + totalN + ' 项') + '</span>' +
    '<span class="fo-min" data-act="foMin">最小化</span></div>' +
    '<div class="fo-ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" class="bg"/>' +
    '<circle cx="100" cy="100" r="86" class="fg" id="foRing"/></svg>' +
    '<div class="fo-center"><b id="foTime">' + fmtMS(isBreak ? phaseRemain(cur, focusNow()) : phaseElapsed(cur, focusNow())) + '</b>' +
    '<small id="foClockSub">' + (isBreak ? '休息 ' + f.plan.breakMin + ' 分钟' : (cur.dur ? '这一项预计 ' + Math.round(cur.dur / 60000) + ' 分钟' : '')) + '</small></div></div>' +
    '<div class="fo-lyrics" id="foLyrics"><div class="fo-track" id="foTrack">' +
    lines.map(l => l.type === 'rest'
      ? '<div class="fo-line rst' + (l.on ? ' on' : '') + '"><i></i><span>休息 ' + f.plan.breakMin + ' 分钟</span><i></i></div>'
      : '<div class="fo-line tsk' + (l.on ? ' on' : '') + '" data-id="' + l.id + '"><b>' + esc(l.item.title) + '</b>' +
        '<small>' + esc(l.item.stack) + ' · ' + l.item.minutes + ' 分钟</small></div>').join('') +
    '</div></div>' +
    '<div class="fo-acts">' +
    (isBreak
      ? '<button class="fo-btn ghost" data-act="foPause">' + (cur.pausedAt ? '继续' : '暂停') + '</button>' +
        '<button class="fo-btn" data-act="foSkip">跳过休息</button>'
      : '<button class="fo-btn ghost" data-act="foPause">' + (cur.pausedAt ? '继续' : '暂停') + '</button>' +
        '<button class="fo-btn" data-act="foDone">完成这项</button>') +
    '</div>' +
    '<div class="fo-foot"><span data-act="foEnd">结束专注</span></div>';

  ov.querySelectorAll('[data-act]').forEach(n => n.addEventListener('click', () => {
    const a = n.dataset.act;
    if (a === 'foMin') { closeFocusOverlay(); renderView(); toast('专注还在跑，打卡页顶部可以回来'); }
    if (a === 'foPause') toggleFocusPause(f);
    if (a === 'foDone') completeFocusTask(f);
    if (a === 'foSkip') nextTaskAfterBreak(f);
    if (a === 'foEnd') askEndFocus(f);
  }));
  centerLyrics();
  updateFocusTick();
}
let lastTrackY = null;
function centerLyrics() {
  const box = document.getElementById('foLyrics');
  const track = document.getElementById('foTrack');
  if (!box || !track) return;
  const act = track.querySelector('.fo-line.on') || track.querySelector('.fo-line');
  if (!act) return;
  const y = Math.round(box.clientHeight * 0.32 - (act.offsetTop + act.offsetHeight / 2));
  if (lastTrackY === null) {
    /* 首帧直接落位，不吃过渡 */
    track.style.transition = 'none';
    track.style.transform = 'translateY(' + y + 'px)';
    void track.offsetHeight;
    requestAnimationFrame(() => { track.style.transition = ''; });
  } else {
    /* 换项：从上一个位置滑到新位置，做出「整体上移」 */
    track.style.transition = 'none';
    track.style.transform = 'translateY(' + lastTrackY + 'px)';
    void track.offsetHeight;
    requestAnimationFrame(() => {
      track.style.transition = '';
      track.style.transform = 'translateY(' + y + 'px)';
    });
  }
  lastTrackY = y;
}
function startFocusTicker() {
  stopFocusTicker();
  focusTimer = setInterval(updateFocusTick, 250);
}
function stopFocusTicker() { if (focusTimer) { clearInterval(focusTimer); focusTimer = null; } }
function updateFocusTick() {
  const f = activeFocus();
  if (!f) { stopFocusTicker(); closeFocusOverlay(); return; }
  const cur = focusPhase(f);
  if (!cur) { stopFocusTicker(); return; }
  const now = focusNow();
  const isBreak = cur.type === 'break';
  const t = document.getElementById('foTime');
  if (t) t.textContent = fmtMS(isBreak ? phaseRemain(cur, now) : phaseElapsed(cur, now));
  const sub = document.getElementById('foClockSub');
  if (sub) {
    if (isBreak) sub.textContent = '休息 ' + f.plan.breakMin + ' 分钟';
    else {
      const over = phaseElapsed(cur, now) - cur.dur;
      sub.textContent = over > 0 ? '超出预计 ' + fmtMS(over) : '这一项预计 ' + Math.round(cur.dur / 60000) + ' 分钟';
      sub.classList.toggle('over', over > 0);
    }
  }
  const ring = document.getElementById('foRing');
  if (ring) {
    const ratio = isBreak
      ? 1 - phaseRemain(cur, now) / (cur.dur || 1)
      : Math.min(1, phaseElapsed(cur, now) / (cur.dur || 1));
    const C = 2 * Math.PI * 86;
    ring.setAttribute('stroke-dasharray', C.toFixed(1));
    ring.setAttribute('stroke-dashoffset', (C * (1 - clamp(ratio, 0, 1))).toFixed(1));
    ring.classList.toggle('over', !isBreak && phaseElapsed(cur, now) > cur.dur);
  }
  const fbar = document.querySelector('.focusbar-time');
  if (fbar) fbar.textContent = (isBreak ? '休息 ' : '专注 ') + fmtMS(isBreak ? phaseRemain(cur, now) : phaseElapsed(cur, now));
  const pb = document.querySelector('.focusbar');
  if (pb) pb.classList.toggle('paused', !!cur.pausedAt);
  if (isBreak && phaseRemain(cur, now) <= 0 && !cur.ended) nextTaskAfterBreak(f);
}

/* ---------- 操作 ---------- */
function toggleFocusPause(f) {
  const cur = focusPhase(f);
  if (cur.pausedAt) { cur.pausedMs = (cur.pausedMs || 0) + (focusNow() - cur.pausedAt); cur.pausedAt = null; }
  else cur.pausedAt = focusNow();
  saveState();
  paintFocusRunner(f);
}
function endPhase(f) {
  const cur = focusPhase(f);
  if (!cur || cur.ended) return;
  cur.ended = true;
  cur.ms = phaseElapsed(cur, focusNow());
  saveState();
}
function completeFocusTask(f) {
  const cur = focusPhase(f);
  if (!cur || cur.type !== 'focus') return;
  const cyc = focusCycleOf(f);
  endPhase(f);
  completeItem(cyc, cur.taskId);
  f.doneTaskIds.push(cur.taskId);
  saveState();
  const left = focusRemaining(f);
  if (!left.length) { finishFocus(f, 'done'); return; }
  pushPhase(f, 'break', null, f.plan.breakMin * 60000);
  paintFocusRunner(f);
  toast('完成 1 项 · 先歇 ' + f.plan.breakMin + ' 分钟', 'ok');
}
function nextTaskAfterBreak(f) {
  const cur = focusPhase(f);
  if (!cur || cur.type !== 'break') return;
  endPhase(f);
  const left = focusRemaining(f);
  if (!left.length) { finishFocus(f, 'done'); return; }
  pushPhase(f, 'focus', left[0].id, left[0].minutes * 60000);
  paintFocusRunner(f);
  toast('开始「' + left[0].title + '」', '');
}
function askEndFocus(f) {
  const ov = document.getElementById('focusOv');
  if (!ov) return;
  const host = document.createElement('div');
  host.className = 'fo-prompt on';
  host.innerHTML = '<div class="fo-pcard"><b>结束这次专注？</b><p>已经专注 ' + focusMinutes(f) + ' 分钟，已完成的打卡不会丢。</p>' +
    '<div class="fo-prow"><button class="fo-btn ghost" data-x="1">继续专注</button><button class="fo-btn" data-x="0">结束</button></div></div>';
  ov.appendChild(host);
  host.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.x === '1') { host.remove(); return; }
    host.remove(); finishFocus(f, 'quit');
  }));
}
function finishFocus(f, result) {
  if (f.endedAt) return;
  const cur = focusPhase(f);
  if (cur && !cur.ended) endPhase(f);
  f.endedAt = nowISO();
  f.result = result;
  saveState();
  stopFocusTicker();
  closeFocusOverlay();
  renderView();
  openFocusSummary(f);
}

/* ---------- 小结 ---------- */
function openFocusSummary(f) {
  const mins = focusMinutes(f);
  const n = f.doneTaskIds.length;
  const seg = focusSegments(f);
  let write = true;
  const wrap = openLayer('<div class="modal"><b>这一场专注收工了</b>' +
    '<div class="fsum-grid"><div><b>' + mins + '</b><small>专注分钟</small></div>' +
    '<div><b>' + n + '</b><small>完成项</small></div>' +
    '<div><b>' + seg + '</b><small>专注段数</small></div></div>' +
    '<label class="fwrite"><input type="checkbox" id="fw" checked> 顺手写进今天的手记</label>' +
    '<div class="mrow"><button class="mb" id="fagain">再来一场</button></div></div>');
  const doWrite = () => { if (write) writeFocusNote(f, mins, n); };
  wrap.querySelector('#fw').addEventListener('change', e => { write = e.target.checked; });
  wrap.querySelector('#fagain').addEventListener('click', () => { doWrite(); closeLayer(wrap); openFocusConfig(); });
  wrap.addEventListener('click', e => { if (e.target === wrap) doWrite(); });
}
function writeFocusNote(f, mins, n) {
  if (!mins && !n) return;
  const cyc = focusCycleOf(f);
  if (!cyc) return;
  const book = S.notes[cyc.id] = S.notes[cyc.id] || {};
  const cur = book[f.date] || {};
  const line = '专注 ' + mins + ' 分钟' + (n ? '，清了 ' + n + ' 项' : '') + '。';
  if ((cur.note || '').indexOf(line) >= 0) return;
  book[f.date] = Object.assign({}, cur, { note: (cur.note ? cur.note.replace(/\s*$/, '') + '\n' : '') + line, focus: true });
  saveState();
}

/* ---------- 打卡页悬浮条 ---------- */
function focusBarHTML() {
  const f = activeFocus();
  if (!f) return '';
  const cur = focusPhase(f);
  if (!cur) return '';
  const isBreak = cur.type === 'break';
  return '<div class="focusbar' + (cur.pausedAt ? ' paused' : '') + '" data-act="focusBar">' +
    '<span class="focusbar-dot"></span>' +
    '<b class="focusbar-time">' + (isBreak ? '休息 ' : '专注 ') +
    fmtMS(isBreak ? phaseRemain(cur, focusNow()) : phaseElapsed(cur, focusNow())) + '</b>' +
    '<span class="focusbar-go">回到专注</span></div>';
}
function resumeFocusIfAny() {
  const f = activeFocus();
  if (!f) return;
  const cur = focusPhase(f);
  if (cur && !cur.ended && focusNow() - cur.startAt > (cur.dur || 0) + 3 * 3600 * 1000) { finishFocus(f, 'aborted'); return; }
  startFocusTicker();
}
