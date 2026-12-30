/* ==========================================================================
   屏幕 1 · 打卡 / 2 · 进度 / 3 · 书架 / 4 · 问问阿拆
   ========================================================================== */
const SCREENS = {};

function monthCells(year, month, fill) {
  // month: 1-12；返回 7 列网格（周一起）
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  let lead = (first.getDay() + 6) % 7;
  let out = '';
  for (let i = 0; i < lead; i++) out += '<i class="blank"></i>';
  for (let d = 1; d <= days; d++) {
    const key = D.key(new Date(year, month - 1, d));
    out += fill(d, key, new Date(year, month - 1, d));
  }
  return out;
}

function taskCard(cyc, it) {
  const st = taskOf(it.id);
  const done = st.status === 'done';
  const deferred = st.status === 'deferred';
  const cls = 'task' + (done ? ' done' : '') + (UI.multi.indexOf(it.id) >= 0 ? ' sel' : '');
  const seq = String(it.seq).padStart(2, '0');
  return '<div class="' + cls + '" data-task="' + it.id + '">' +
    '<div class="chk" data-act="chk" data-id="' + it.id + '">' + ICON.check + '</div>' +
    '<div class="tinfo">' +
    '<div class="tname"><span class="no">' + seq + '</span>' + esc(it.title) + '</div>' +
    '<div class="tsub">' + (it.kindLabel ? '<span class="kind-tag">' + esc(it.kindLabel) + '</span>' : '') + '<span class="kp">' + esc(it.stack) + ' · ' + esc(it.topic) + '</span>' +
    (deferred ? '<span class="defer-tag">已顺延 ' + (st.deferDays || 1) + ' 天</span>' : '') +
    (done ? '<span class="st-tag ok">已完成</span>' : (st.steps ? '<span class="st-tag">已拆 ' + st.steps.length + ' 步</span>' : '')) +
    '</div></div>' +
    '<div class="mins">' + it.minutes + '<i>min</i></div>' +
    '</div>';
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* ---------------------------------- 打卡 ---------------------------------- */
SCREENS.checkin = {
  render(params) {
    const cyc = activeCycle();
    if (!cyc) {
      return '<div class="view">' + STATUS_BAR + '<div class="scroll">' +
        '<div class="topbar"><div class="topbar-texts"><div class="h1">打卡</div></div></div>' +
        '<div class="empty">' +
        '<div class="empty-ic">◎</div><b>还没有进行中的计划</b>' +
        '<p>当前只显示进行中的计划。先新建一个，或到书架开启一个计划再回来。</p>' +
        '<button class="btn-full" data-go="wizard" style="margin-top:18px">去新建计划</button>' +
        '<button class="btn-ghost" data-go="ledger" style="margin-top:12px">去书架看看</button>' +
        '</div></div>' +
        '<div class="dock">' + tabbar('checkin') + '</div></div>';
    }
    if (cyc.status === 'waiting') {
      return '<div class="view">' + STATUS_BAR + '<div class="scroll">' +
        '<div class="topbar"><div class="topbar-texts"><div class="h1">打卡</div><div class="topbar-sub">' + esc(cyc.name) + ' · 待读</div></div></div>' +
        '<div class="empty"><div class="empty-ic">◔</div><b>这本书还没翻开</b>' +
        '<p>「' + esc(cyc.name) + '」还没有排任务。到书架点开这本书，点「开启这个周期」，我按它的参数把任务排出来。</p>' +
        '<button class="btn-full" data-go="ledger" style="margin-top:18px">去书架开启</button></div></div>' +
        '<div class="dock">' + tabbar('checkin') + '</div><div class="homebar"></div></div>';
    }
    const today = D.todayKey();
    const dayIdx = clamp(D.daysBetween(cyc.start, today) + 1, 1, cyc.days);
    const st = dayStats(cyc, today);
    const deferredN = st.list.filter(i => taskOf(i.id).status === 'deferred').length;
    if (deferredN > 0 && !S.firstDeferredSeenAt) { S.firstDeferredSeenAt = today; saveState(); }
    const doneN = st.done;
    const leftMin = st.min - st.doneMin;
    const backlog = st.list.filter(i => taskOf(i.id).status !== 'done').reduce((a, i) => {
      const s = taskOf(i.id); return a + (s.status === 'deferred' ? i.minutes : 0);
    }, 0);
    const dstate = dayState(cyc, today);
    const settled = !!(S.notes[cyc.id] && S.notes[cyc.id][today] && S.notes[cyc.id][today].settled);
    const allDone = dstate === 'done';
    const ringDeg = st.total ? Math.round(doneN / st.total * 360) : 0;
    const others = activeCycles().filter(c => c.id !== cyc.id);
    const other = others[0];

    const tabCycs = other ? [cyc, other].sort((a, b) => S.cycles.indexOf(a) - S.cycles.indexOf(b)) : [];
    const tabs = other ? ('<div class="plantabs">' + tabCycs.map(c => {
      const isActive = c.id === cyc.id;
      const color = (typeof bookColorOf === 'function') ? bookColorOf(c) : 'c-cream';
      const sub = isActive
        ? ('第 ' + dayIdx + ' 天 / ' + cyc.days + ' 天 · 今日 ' + st.total + ' 项')
        : ('第 ' + clamp(D.daysBetween(c.start, today) + 1, 1, c.days) + ' 天 / ' + c.days + ' 天');
      return '<div class="ptab2 ' + color + (isActive ? ' active' : '') + '"' +
        (isActive ? '' : ' data-cycle="' + c.id + '"') +
        ' title="' + esc(c.name) + '">' +
        '<b class="h5-b">' + esc(c.name) + '</b>' +
        '<small class="h5-small">' + sub + '</small></div>';
    }).join('') + '</div>') : '';

    const pepText = pickPep(cyc, today, false);

    const doneList = st.list.filter(i => taskOf(i.id).status === 'done');
    const activeList = st.list.filter(i => taskOf(i.id).status !== 'done');
    const stacksHtml = groupByStack(cyc, activeList) + groupDone(cyc, doneList);


    const body = (
      '<div class="pep">' + avatar(40, '', pickMood(pepText)) + '<div><div class="bub">' + pepText + '</div>' +
      '</div></div>' +
      '<div class="overview card">' +
      '<div class="ring" style="background:conic-gradient(var(--orange) 0 ' + ringDeg + 'deg, var(--track) ' + ringDeg + 'deg 360deg)"><b>' + doneN + '<i>/' + st.total + '</i></b></div>' +
      '<div class="ov-num"><div class="big">今日完成<b>' + doneN + '</b>项<i> · ' + (allDone ? '全部处理完' : '还剩 ' + (st.total - doneN) + ' 项') + '</i></div>' +
      '<div class="sub">剩余 <span class="b">' + leftMin + '</span> 分钟 · 积压 <span class="b">' + backlog + '</span> 分钟' +
      '</div></div></div>' +
      '<div class="mul-hint">长按任务卡进入多选 · 点击任务卡可进行任务再拆解</div>' +
      (st.total === 0 ? '<div class="rest-empty"><div class="rest-ill">' +
        '<div class="rest-steam s1"></div><div class="rest-steam s2"></div><div class="rest-leaf"></div>' +
        '<div class="rest-cup"></div><div class="rest-handle"></div><div class="rest-saucer"></div>' +
        '</div><span class="rest-t">今日无任务</span></div>' : '') + stacksHtml);

    const footerBtns = UI.multi.length
      ? '<div class="mbar">' +
        '<button class="mb ghost" data-mact="cancel">取消</button>' +
        '<button class="mb ghost" data-mact="defer">顺延</button>' +
        '<button class="mb" data-mact="done">完成 ' + UI.multi.length + ' 项</button>' +
        '</div>'
      : '<div class="settlebar"><button class="btn-settle' + ((st.total > 0 && !settled && doneN * 2 >= st.total) ? '' : ' off') + '" data-act="settle">' +
        (st.total === 0 ? '无任务' : (settled ? '已结算' : '结算')) + '</button></div>';

    return '<div class="view">' + STATUS_BAR +
      '<div class="scroll" style="padding-bottom:190px">' +
      '<div class="topbar"><div class="topbar-texts"><div class="h1">打卡</div><div class="topbar-sub">' + D.mdCN(today) + ' ' + D.weekCN(today) +
      ' · 第 <b class="dnum">' + dayIdx + '</b> / <b class="dnum">' + cyc.days + '</b> 天</div></div>' +
      '<div class="topacts tri">' +
      '<div class="trash-ic main" data-act="focus" title="开始专注">' + ICON.timer + '</div>' +
      '<div class="trash-ic" data-act="note" title="写今日手记">' + ICON.note + '</div>' +
      '</div></div>' +
      tabs + focusBarHTML() + body +
      '</div>' +
      '<div class="dock">' + footerBtns + '<div style="height:9px"></div>' + tabbar('checkin') + '</div>' +
      '<div class="homebar"></div></div>';
  },

  mount(el, params) {
    el.querySelectorAll('[data-cycle]').forEach(n => n.addEventListener('click', () => {
      const c = getCycle(n.dataset.cycle);
      if (!c) return;
      if (c.status === 'waiting') { toast('「' + c.name + '」还没开启，先去书架开启它'); return; }
      S.activeId = c.id; saveState(); renderView();
    }));
    el.querySelector('[data-act="settle"]') && el.querySelector('[data-act="settle"]').addEventListener('click', () => {
      const cyc = activeCycle();
      if (!cyc) { toast('现在没有进行中的计划'); return; }
      const today = D.todayKey();
      const st = dayStats(cyc, today);
      if (st.total === 0) { toast('今天没有任务'); return; }
      const settledNow = !!(S.notes[cyc.id] && S.notes[cyc.id][today] && S.notes[cyc.id][today].settled);
      if (settledNow) { Nav.go('journal', { cycleId: cyc.id, page: 0 }); return; }
      if (st.done >= st.total) { openSettleSheet(); return; }
      if (st.done * 2 < st.total) { toast('完成一半就能结算，剩下的可顺延到明天'); return; }
      const rest = st.list.filter(i => taskOf(i.id).status !== 'done');
      const restMin = rest.reduce((a, i) => a + i.minutes, 0);
      if (deferWouldOverflow(cyc, rest.map(i => i.id))) {
        toast('剩下的顺延后积压会超过 4 小时，不能再顺延了——先做掉或删掉几条', 'warn');
        return;
      }
      confirmModal('还剩 ' + rest.length + ' 项 · 顺延到明天？', '结算后这 ' + rest.length + ' 项（' + restMin + ' 分钟）会顺延到下一个活跃日，当天进度按已完成的算。', '顺延并结算', '再想想', () => {
        rest.forEach(i => deferItem(cyc, i.id, today));
        saveState(); renderView();
        openSettleSheet(rest.length);
      });
    });
    el.querySelector('[data-act="note"]') && el.querySelector('[data-act="note"]').addEventListener('click', () => openNoteSheet(D.todayKey()));
    el.querySelector('[data-act="focus"]') && el.querySelector('[data-act="focus"]').addEventListener('click', () => openFocusConfig());
    el.querySelector('[data-act="focusBar"]') && el.querySelector('[data-act="focusBar"]').addEventListener('click', () => {
      const f = activeFocus(); if (f) openFocusRunner(f);
    });
    el.querySelectorAll('[data-mact]').forEach(b => b.addEventListener('click', () => {
      const act = b.dataset.mact;
      const cyc = activeCycle();
      if (act === 'cancel') { UI.multi = []; renderView(); return; }
      if (act === 'defer') {
        if (deferWouldOverflow(cyc, UI.multi)) { toast('再顺延积压就要超过 200 分钟了，先做掉几条', 'warn'); return; }
        const n = UI.multi.length;
        let over = false, day = null;
        UI.multi.forEach(id => { const r = deferItem(cyc, id, D.todayKey()); over = over || r.over; day = r.key; });
        UI.multi = []; saveState(); renderView();
        toast(n + ' 项已顺延到 ' + D.md(day) + (over ? '（那天会超一点，自己看着办）' : ''), over ? 'warn' : '');
        return;
      }
      if (act === 'done') {
        UI.multi.forEach(id => completeItem(cyc, id));
        const n = UI.multi.length; UI.multi = []; saveState(); renderView();
        toast('已把 ' + n + ' 项记为完成', 'ok');
      }
    }));
    bindTaskCards(el, params);
    if (params.settle) setTimeout(openSettleSheet, 260);
  }
};

function groupDone(cyc, list) {
  if (!list || !list.length) return '';
  const min = list.reduce((a, i) => a + i.minutes, 0);
  return '<div class="stack done-stack">' +
    '<div class="stack-head"><span class="dot" style="background:#9BB59E"></span>' +
    '<span class="sname">已完成</span><span class="smin">' + list.length + ' 项 · ' + min + ' MIN</span></div>' +
    '<div class="tlist">' + list.map(i => taskCard(cyc, i)).join('') + '</div></div>';
}

function groupByStack(cyc, list) {
  const map = {};
  list.forEach(i => { (map[i.stack] = map[i.stack] || []).push(i); });
  return Object.keys(map).map((name, idx) => {
    const items = map[name];
    const min = items.reduce((a, i) => a + i.minutes, 0);
    const color = (items[0] && items[0].color) || 'blue';
    return '<div class="stack' + (idx % 2 ? ' orange' : '') + '">' +
      '<div class="stack-head"><span class="dot" style="background:' + (STACK_COLORS[color] || 'var(--blue)') + '"></span>' +
      '<span class="sname">' + esc(name) + '</span><span class="smin">' + items.length + ' 项 · ' + min + ' MIN</span></div>' +
      '<div class="tlist">' + items.map(i => taskCard(cyc, i)).join('') + '</div></div>';
  }).join('');
}


/* 实验 B/D：今日循环引导（读今日任务上的 kindLabel，不增加任何用户操作） */
function loopHintHtml(list) {
  const arr = (list || []).filter(function (i) { return i && i.kindLabel; });
  if (!arr.length) return '';
  const labels = [];
  arr.forEach(function (it) { if (labels.indexOf(it.kindLabel) < 0) labels.push(it.kindLabel); });
  const typeLabel = arr[0].typeLabel || '';
  return '<div class="loop-hint">' +
    '<div class="lh-top"><span class="lh-t">今天的循环</span>' + (typeLabel ? '<span class="lh-type">' + esc(typeLabel) + '</span>' : '') + '</div>' +
    '<div class="lh-steps">' + labels.map(function (l, i) { return (i ? '<span class="lh-arrow">→</span>' : '') + '<span class="lh-step">' + esc(l) + '</span>'; }).join('') + '</div>' +
    '<div class="lh-tip">跟着这 ' + labels.length + ' 步走，做完就算今天完成。</div>' +
    '</div>';
}

function bindTaskCards(el, params) {
  el.querySelectorAll('.task').forEach(card => {
    const id = card.dataset.task;
    const chk = card.querySelector('.chk');
    if (chk) chk.addEventListener('click', e => {
      e.stopPropagation();
      const cyc = activeCycle();
      const st = taskOf(id);
      if (UI.multi.length) { toggleMulti(id); return; }
      if (st.status === 'done') { confirmModal('撤销这次打卡？', '撤销后这条任务回到待完成。', '撤销', '不了', () => { undoItem(cyc, id); renderView(); toast('已撤销，任务回到待完成'); }); return; }
      completeItem(cyc, id); renderView();
      toast('完成 · ' + ((itemById(cyc, id) || {}).minutes || 0) + ' 分钟进账', 'ok');
    });
    let timer = null, moved = false;
    card.addEventListener('pointerdown', e => {
      if (e.target.closest('.chk')) return;
      moved = false;
      timer = setTimeout(() => { timer = null; if (!moved) { toggleMulti(id); } }, 480);
    });
    card.addEventListener('pointermove', () => { moved = true; if (timer) { clearTimeout(timer); timer = null; } });
    card.addEventListener('pointerup', e => {
      if (timer) { clearTimeout(timer); timer = null; }
    });
    card.addEventListener('click', e => {
      if (e.target.closest('.chk')) return;
      if (UI.multi.length) { toggleMulti(id); return; }
      if (moved) return;
      Nav.go('task', { id: id });
    });
  });
}

function toggleMulti(id) {
  const i = UI.multi.indexOf(id);
  if (i >= 0) UI.multi.splice(i, 1); else UI.multi.push(id);
  renderView();
  if (UI.multi.length) toast('已选中 ' + UI.multi.length + ' 项');
}

function openTrashSheet() {
  const list = (S.trash || []).filter(t => t && t.cycle);
  const html = '<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">回收站<small>删掉的已归档手账 · 7 天内可恢复</small></div>' +
    (list.length ? list.map(t =>
      '<div class="tr-row"><div><b>' + esc(t.name) + '</b><small>' +
      D.md(t.cycle.start) + ' – ' + D.md(cycleEndKey(t.cycle)) + ' · 还剩 ' + trashDaysLeft(t) + ' 天</small></div>' +
      '<button class="mini-btn" data-restore="' + t.id + '">恢复</button>' +
      '<button class="mini-btn danger" data-purge="' + t.id + '">彻底删除</button></div>').join('')
      : '<p class="empty-txt">空的。已归档的手账删掉后会先放这儿，7 天内都能捞回来。</p>') +
    '</div>';
  openLayer(html, { bottom: true, onMount: w => {
    w.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => {
      restoreTrashBook(b.dataset.restore); closeAllLayers(); renderView(); toast('已把这本书放回书架（仍为归档只读）', 'ok');
    }));
    w.querySelectorAll('[data-purge]').forEach(b => b.addEventListener('click', () => {
      const t = list.find(x => x.id === b.dataset.purge);
      confirmModal('彻底删除这本书？', '「' + (t ? esc(t.name) : '') + '」删除后不可恢复，手记、贴纸和报告都会一起没掉。', '彻底删除', '再想想', () => {
        purgeTrashBook(b.dataset.purge); closeAllLayers(); renderView(); toast('已彻底删除');
      });
    }));
  }});
}

function openNoteSheet(dateKey) {
  const cyc = activeCycle();
  if (!cyc) return;
  S.notes = S.notes || {};
  const book = S.notes[cyc.id] = S.notes[cyc.id] || {};
  const cur = book[dateKey] || {};
  const isToday = dateKey === D.todayKey();
  const wrap = openLayer('<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">' + (isToday ? '今日手记' : D.mdCN(dateKey) + ' 的手记') +
    '<small>随时可写 · 不用等打卡做完</small></div>' +
    '<textarea class="sh-note2" id="noteBox" placeholder="今天学到了什么？一句话就够…（80 字内）">' + esc(cur.note || '') + '</textarea>' +
    '<button class="btn-full" id="saveNote" style="width:100%;margin-top:14px">保存手记</button></div>',
    { bottom: true, onMount: w => {
      w.querySelector('#noteBox').addEventListener('input', () => {
        const nb = w.querySelector('#noteBox');
        if (nb.value.length > 80) { nb.value = nb.value.slice(0, 80); limitToast(80); }
      });
      w.querySelector('#saveNote').addEventListener('click', () => {
        let txt = w.querySelector('#noteBox').value.trim();
        if (txt.length > 80) { txt = txt.slice(0, 80); limitToast(80); }
        S.notes[cyc.id] = S.notes[cyc.id] || {};
        S.notes[cyc.id][dateKey] = Object.assign({}, S.notes[cyc.id][dateKey] || {}, { note: txt, at: nowISO() });
        if (txt && !S.firstNoteAt) S.firstNoteAt = D.todayKey();
        saveState(); closeLayer(w); renderView();
        toast(txt ? '手记存好了' : '手记清空了', 'ok');
      });
    }});
}

function openSettleSheet(movedN) {
  const cyc = activeCycle();
  if (!cyc) { toast('现在没有进行中的计划，去书架挑一本继续'); return; }
  const today = D.todayKey();
  const st = dayStats(cyc, today);
  const dayIdx = clamp(D.daysBetween(cyc.start, today) + 1, 1, cyc.days);
  const deferredIn = st.list.filter(i => taskOf(i.id).status === 'deferred').length;
  const prev = (S.notes[cyc.id] && S.notes[cyc.id][today]) || {};
  const settleLine = pickPep(cyc, today, true, movedN ? { moved: movedN } : null);
  const batchIdx0 = stickerBatchChoiceIndex(today);
  const wrap = openLayer('<div class="sheet settle-sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">结算 · ' + D.mdCN(today) + '（第 ' + dayIdx + ' 天）<small>' + dayIdx + '/' + cyc.days + '</small></div>' +
    (settleLine ? '<div class="pep sh-pep">' + avatar(34, '', pickMood(settleLine)) + '<div><div class="bub">' + settleLine + '</div></div></div>' : '') +
    '<div class="sh-kpi"><div><b>' + st.done + '</b><small>完成（项）</small></div>' +
    '<div><b>' + deferredIn + '</b><small>顺延来的</small></div>' +
    '<div><b>' + st.doneMin + '</b><small>共投入（分钟）</small></div></div>' +
    '<div class="sh-lb">今日手记<span class="sh-lb-hint">一句话就够</span></div>' +
    '<textarea class="sh-note2" id="settleNote" placeholder="今天学到了什么？写一句就够了…（80 字内）">' + esc(prev.note || '') + '</textarea>' +
    '<div class="sh-lb">今日贴纸<span class="sh-lb-hint">选 3 个贴到手账上 · 可不选</span><span class="sh-lb-link" id="stkShuffle">换一批</span></div>' +
    '<div class="stk-pick" id="stkPick">' + STICKER_BATCHES[batchIdx0].map(e =>
      '<button type="button" class="stk-b' + ((prev.stickers || []).some(x => x.e === e) ? ' on' : '') + '" data-stk="' + e + '">' + e + '</button>').join('') + '</div>' +
    '<button class="btn-full settle-save" id="saveSettle">保存结算</button></div>',
    { bottom: true, onMount: w => {
      let pickedStk = (prev.stickers || []).map(x => x.e).slice(0, 3);
      let batchIdx = batchIdx0;
      const bindStickers = () => {
        w.querySelectorAll('[data-stk]').forEach(b => b.addEventListener('click', () => {
          const e = b.dataset.stk;
          const i = pickedStk.indexOf(e);
          if (i >= 0) pickedStk.splice(i, 1);
          else if (pickedStk.length >= 3) { toast('最多贴 3 个'); return; }
          else pickedStk.push(e);
          w.querySelectorAll('[data-stk]').forEach(x => x.classList.toggle('on', pickedStk.indexOf(x.dataset.stk) >= 0));
        }));
      };
      bindStickers();
      const shuffleEl = w.querySelector('#stkShuffle');
      if (shuffleEl) shuffleEl.addEventListener('click', () => {
        batchIdx = (batchIdx + 1) % STICKER_BATCHES.length;
        stickerBatchChoiceSet(today, batchIdx);
        pickedStk = pickedStk.filter(e => STICKER_BATCHES[batchIdx].indexOf(e) >= 0);
        const picker = w.querySelector('#stkPick');
        picker.innerHTML = STICKER_BATCHES[batchIdx].map(e =>
          '<button type="button" class="stk-b' + (pickedStk.indexOf(e) >= 0 ? ' on' : '') + '" data-stk="' + e + '">' + e + '</button>').join('');
        bindStickers();
      });
      w.querySelector('#settleNote').addEventListener('input', () => {
        const nb = w.querySelector('#settleNote');
        if (nb.value.length > 80) { nb.value = nb.value.slice(0, 80); limitToast(80); }
      });
      w.querySelector('#saveSettle').addEventListener('click', () => {
        let txt = w.querySelector('#settleNote').value.trim();
        if (txt.length > 80) { txt = txt.slice(0, 80); limitToast(80); }
        S.notes[cyc.id] = S.notes[cyc.id] || {};
        const merged = Object.assign({}, S.notes[cyc.id][today] || {}, {
          note: txt || prev.note || '', photos: 0, settled: true, done: st.done, minutes: st.doneMin
        });
        /* 贴纸：选了就随机落三个空白位；没选就清掉 */
        const oldStk = merged.stickers || [];
        if (pickedStk.length) {
          const keep = {};
          oldStk.forEach(s => { if (pickedStk.indexOf(s.e) >= 0) keep[s.e] = s; });
          const slots = STICKER_SLOTS.slice().sort(() => Math.random() - 0.5);
          merged.stickers = pickedStk.map((e, i) => {
            const o = keep[e];
            return o ? o : { e: e, x: slots[i].x, y: slots[i].y, r: Math.round(Math.random() * 14 - 7) };
          });
        } else merged.stickers = [];
        S.notes[cyc.id][today] = merged;
        if (merged.note && !S.firstNoteAt) S.firstNoteAt = D.todayKey();
        st.list.forEach(i => { const s = taskOf(i.id); if (s.status === 'done') s.settled = true; });
        saveState(); closeLayer(w); renderView();
        toast('结算已保存 · 今天这一页进手账了', 'ok');
      });
    }});
}

/* ---------------------------------- 进度 ---------------------------------- */
/* 投入曲线：按当前统计范围，累计实际完成分钟 vs 计划累计分钟 */
/* 投入曲线：与当前小程序同一套口径与版式（W/H 已从 rpx 折成 H5 的 px） */
function buildCumulativeChart(cyc, fromKey, toKey) {
  const endAll = cycleEndKey(cyc);
  const cFrom = fromKey > cyc.start ? fromKey : cyc.start;
  const cTo = toKey < endAll ? toKey : endAll;
  const dates = [];
  if (cFrom <= cTo) {
    let d = D.date(cFrom);
    while (D.key(d) <= cTo) { dates.push(D.key(d)); d = D.addDays(d, 1); }
  }
  const actualByDay = {};
  (cyc.items || []).forEach(function (it) {
    const st = taskOf(it.id);
    if (!st || st.status !== 'done') return;
    let k = '';
    if (st.doneAt) {
      const dt = new Date(st.doneAt);
      if (!isNaN(dt.getTime())) { const kk = D.key(dt); if (kk >= cFrom && kk <= cTo) k = kk; }
    }
    if (!k) { const kk = itemDay(cyc, it.id); if (kk && kk >= cFrom && kk <= cTo) k = kk; }
    if (k) actualByDay[k] = (actualByDay[k] || 0) + (Number(it.minutes) || 0);
  });
  let act = 0, plan = 0;
  const series = dates.map(function (k) {
    act += actualByDay[k] || 0;
    if ((cyc.schedule[k] || []).length && !isRest(cyc, k)) plan += Number(cyc.minutes) || 0;
    return { key: k, actual: act, plan: plan };
  });
  const out = { actualTotal: act, planTotal: plan, empty: !series.length, labels: [], actSegs: [], planSegs: [], dot: null, baseTop: 0, today: null };
  if (!series.length) return out;
  const W = 190, H = 62, PL = 4.5, PR = 4.5, PT = 5, PB = 13;
  const max = Math.max(plan, act, 1);
  const n = series.length;
  const px = function (i) { return PL + (n > 1 ? (W - PL - PR) * i / (n - 1) : (W - PL - PR) / 2); };
  const py = function (v) { return H - PB - (H - PT - PB) * (v / max); };
  const segsFor = function (key, prefix) {
    const arr = [];
    for (let i = 0; i < n - 1; i++) {
      const x1 = px(i), y1 = py(series[i][key]), x2 = px(i + 1), y2 = py(series[i + 1][key]);
      const dx = x2 - x1, dy = y2 - y1;
      arr.push({ id: prefix + i, left: +x1.toFixed(1), top: +y1.toFixed(1), width: +Math.sqrt(dx * dx + dy * dy).toFixed(1), deg: +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1) });
    }
    return arr;
  };
  out.actSegs = segsFor('actual', 'a');
  out.planSegs = segsFor('plan', 'p');
  const idxs = n === 1 ? [0] : (n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1]);
  out.labels = idxs.map(function (i) { return D.md(series[i].key); });
  out.dot = { left: +(px(n - 1) - 4).toFixed(1), top: +(py(series[n - 1].actual) - 4).toFixed(1) };
  out.baseTop = H - PB;
  const todayKey = D.todayKey();
  const todayIdx = series.findIndex(function (s) { return s.key === todayKey; });
  if (todayIdx >= 0) out.today = { left: +px(todayIdx).toFixed(1), top: 0, height: out.baseTop, labelTop: out.baseTop + 2 };
  return out;
}

function cumulativeChartHtml(cyc, fromKey, toKey) {
  const chart = buildCumulativeChart(cyc, fromKey, toKey);
  const head = '<div class="card km-chart">' +
    '<div class="km-chart-head"><span class="kt">投入曲线</span><span class="km-chart-dot">·</span><span class="km-chart-sub">累计完成 <b class="km-num">' + chart.actualTotal + '</b> / 计划 <b class="km-num">' + chart.planTotal + '</b> min</span></div>' +
    '<div class="km-chart-legend"><span class="km-lg"><i class="km-line-dot"></i><span>实际</span></span><span class="km-lg"><i class="km-line-dash"></i><span>计划</span></span></div>';
  if (chart.empty) return head + '<div class="km-chart-empty">当前统计范围不在本周期内</div></div>';
  const today = chart.today;
  const planSegs = chart.planSegs.map(function (s) {
    return '<div class="km-seg plan" style="left:' + s.left + 'px;top:' + s.top + 'px;width:' + s.width + 'px;transform:rotate(' + s.deg + 'deg)"></div>';
  }).join('');
  const actSegs = chart.actSegs.map(function (s) {
    return '<div class="km-seg actual" style="left:' + s.left + 'px;top:' + s.top + 'px;width:' + s.width + 'px;transform:rotate(' + s.deg + 'deg)"></div>';
  }).join('');
  const plot = '<div class="km-chart-plot">' +
    '<div class="km-base" style="top:' + chart.baseTop + 'px"></div>' +
    (today ? '<div class="km-today-line" style="left:' + today.left + 'px;top:' + today.top + 'px;height:' + today.height + 'px"></div>' : '') +
    planSegs + actSegs +
    (chart.dot ? '<div class="km-chart-dotend" style="left:' + chart.dot.left + 'px;top:' + chart.dot.top + 'px"></div>' : '') +
    (today ? '<div class="km-today-label" style="left:' + today.left + 'px;top:' + today.labelTop + 'px">今日</div>' : '') +
    '</div>' +
    '<div class="km-chart-x">' + chart.labels.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>';
  return head + plot + '</div>';
}

/* 目标地图：知识点 → 知识栈 → 目标（三级，独立页面） */
function targetMapLabelLines(label, width, fontSize) {
  const chars = Array.from(String(label || ''));
  const maxW = Math.max(24, width - 8);
  let lines = 1, used = 0;
  chars.forEach(function (ch) {
    const w = ch.charCodeAt(0) > 255 ? fontSize * 1.02 : fontSize * 0.58;
    if (used > 0 && used + w > maxW) { lines++; used = w; } else used += w;
  });
  return lines;
}
function targetMapNodeHeight(label, width, tier) {
  const fontSize = tier === 0 ? 11 : 11.5;
  const lines = targetMapLabelLines(label, width, fontSize);
  const base = tier === 0 ? 38 : 34;
  return Math.max(base, lines * (fontSize * 1.36) + 12);
}
function cleanKpPathLabel(raw, goal, stack, planName) {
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
function targetMapBuild(cyc) {
  const items = (cyc.items || []).slice().sort(function (x, y) { return (x.order || 0) - (y.order || 0); });
  if (!items.length) return { leaves: [], root: null, stacks: [], total: 0, lit: 0 };
  const kpMap = {}, kpList = [];
  items.forEach(function (it, idx) {
    const stack = it.stack || '知识栈';
    const topic = it.topic || '知识点';
    const kpId = stack + '|' + (it.topicId || topic);
    let kp = kpMap[kpId];
    if (!kp) {
      kp = {
        id: 'kp_' + kpId, label: cleanKpPathLabel(topic, cyc.goal || cyc.name, stack, cyc.name), tier: 0, children: [], done: false, order: idx,
        stack: stack, stackIndex: it.stackIndex != null ? it.stackIndex : 999,
        kpOrder: it.stackTopicOrder != null ? it.stackTopicOrder : 999, items: []
      };
      kpMap[kpId] = kp; kpList.push(kp);
    }
    kp.items.push(it);
    if (idx < kp.order) kp.order = idx;
    if (it.stackTopicOrder != null && it.stackTopicOrder < kp.kpOrder) kp.kpOrder = it.stackTopicOrder;
    if (it.stackIndex != null && it.stackIndex < kp.stackIndex) kp.stackIndex = it.stackIndex;
  });
  kpList.forEach(function (kp) {
    let done = kp.items.length > 0;
    kp.items.forEach(function (it) { if (taskOf(it.id).status !== 'done') done = false; });
    kp.done = done;
    delete kp.items;
  });
  const stacks = {}, stackList = [];
  kpList.forEach(function (kp) {
    let st = stacks[kp.stack];
    if (!st) {
      st = { id: 'st_' + kp.stack, label: kp.stack, tier: 1, children: [], done: false, order: kp.order, stackIndex: kp.stackIndex };
      stacks[kp.stack] = st; stackList.push(st);
    }
    st.children.push(kp);
    if (kp.order < st.order) st.order = kp.order;
    if (kp.stackIndex < st.stackIndex) st.stackIndex = kp.stackIndex;
  });
  stackList.sort(function (x, y) { return x.stackIndex - y.stackIndex || x.order - y.order; });
  stackList.forEach(function (st) {
    st.children.sort(function (x, y) { return x.kpOrder - y.kpOrder || x.order - y.order; });
    st.done = st.children.length > 0 && st.children.every(function (c) { return c.done; });
  });
  const leaves = [];
  stackList.forEach(function (st) { st.children.forEach(function (kp) { leaves.push(kp); }); });
  const root = {
    id: 'goal', label: cyc.goal || cyc.name || '目标', tier: 2, children: stackList,
    done: stackList.length > 0 && stackList.every(function (st) { return st.done; })
  };
  return { leaves: leaves, root: root, stacks: stackList, total: leaves.length, lit: leaves.filter(function (l) { return l.done; }).length };
}
function targetMapLayout(data) {
  const widths = [125, 88, 80];
  const gapX = 18, gapY = 10, padX = 8, padY = 8, headH = 22;
  const cols = [];
  let x = padX;
  for (let t = 0; t < 3; t++) { cols.push(x); x += widths[t] + (t < 2 ? gapX : 0); }
  let y = padY;
  data.leaves.forEach(function (l) {
    l.x = cols[0]; l.w = widths[0]; l.h = targetMapNodeHeight(l.label, widths[0], 0); l.top = y; l.cy = y + l.h / 2;
    y += l.h + gapY;
  });
  function place(node) {
    node.children.forEach(place);
    if (node.children.length) {
      let sum = 0; node.children.forEach(function (c) { sum += c.cy; });
      node.cy = sum / node.children.length;
    }
    node.x = cols[node.tier]; node.w = widths[node.tier];
    node.h = targetMapNodeHeight(node.label, node.w, node.tier);
    node.top = node.cy - node.h / 2;
  }
  place(data.root);
  let maxBottom = 0;
  (function scan(node) {
    if (node.children && node.children.length) node.children.forEach(scan);
    if (node.top + node.h > maxBottom) maxBottom = node.top + node.h;
  })(data.root);
  data.geom = { cols: cols, widths: widths, canvasW: cols[2] + widths[2] + padX, canvasH: Math.ceil(maxBottom + padY + 4) };
}
function targetMapInner(cyc) {
  const data = targetMapBuild(cyc);
  if (!data.root) {
    return '<div class="tm-tree-scroll"><div class="empty"><div class="empty-ic">◎</div><b>还没有知识点可以画</b><p>计划里还没有知识点。</p></div></div>';
  }
  targetMapLayout(data);
  const geo = data.geom;
  const nodes = [];
  (function walk(node) { nodes.push(node); node.children.forEach(walk); })(data.root);
  const links = [];
  (function walk(node) {
    node.children.forEach(function (child) {
      const x1 = child.x + child.w, y1 = child.cy;
      const x2 = node.x, y2 = node.cy;
      const mid = (x1 + x2) / 2;
      links.push('<path class="tm-link' + (node.done ? ' lit' : '') + '" d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        ' C' + mid.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mid.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>');
      walk(child);
    });
  })(data.root);
  const cols = ['知识点', '知识栈', '目标'];
  const heads = '<div class="tm-heads" style="width:' + geo.canvasW + 'px">' + cols.map(function (t, i) {
    return '<div class="tm-headcol" style="left:' + geo.cols[i] + 'px;width:' + geo.widths[i] + 'px">' + t + '</div>';
  }).join('') + '</div>';
  const nodeHtml = nodes.map(function (node) {
    const cls = 'tm-node tm-t' + node.tier + (node.done ? ' lit' : '');
    return '<div class="' + cls + '" style="left:' + node.x + 'px;top:' + node.top.toFixed(1) + 'px;width:' + node.w + 'px;height:' + node.h.toFixed(1) + 'px" title="' + esc(node.label) + '">' +
      '<b>' + esc(node.label) + '</b></div>';
  }).join('');
  const svg = '<svg class="tm-svg" width="' + geo.canvasW + '" height="' + geo.canvasH + '" viewBox="0 0 ' + geo.canvasW + ' ' + geo.canvasH + '">' + links.join('') + '</svg>';
  return '<div class="tm-summary"><span class="tm-count">已点亮 <b class="tm-count-num">' + data.lit + ' / ' + data.total + '</b> 个知识点</span>' +
    '<span class="tm-legend"><span><i class="tm-dot"></i>未点亮</span><span><i class="tm-dot lit"></i>已点亮</span></span></div>' +
    heads +
    '<div class="tm-tree-scroll"><div class="tm-canvas" style="width:' + geo.canvasW + 'px;height:' + geo.canvasH + 'px">' +
    svg + nodeHtml + '</div></div>';
}
SCREENS.targetmap = {
  render(params) {
    params = params || {};
    const cyc = (params.cycleId && getCycle(params.cycleId)) || activeCycle();
    const spacer = '<span class="tm-nav-spacer"></span>';
    if (!cyc) {
      return '<div class="view">' + STATUS_BAR + '<div class="tm-page">' + navbar('目标地图', spacer, true) +
        '<div class="tm-tree-scroll"><div class="empty"><div class="empty-ic">◎</div><b>没有正在进行的计划</b><p>目标地图只展示当前进行中的计划。</p></div></div>' +
        '</div><div class="homebar"></div></div>';
    }
    return '<div class="view">' + STATUS_BAR +
      '<div class="tm-page">' + navbar('目标地图', spacer, true) + targetMapInner(cyc) + '</div>' +
      '<div class="homebar"></div></div>';
  }
};

SCREENS.progress = {
  render() {
    const cyc = activeCycle();
    if (!cyc) {
      return '<div class="view">' + STATUS_BAR + '<div class="scroll">' +
        '<div class="topbar"><div class="topbar-texts"><div class="h1">进度</div></div></div>' +
        '<div class="empty"><div class="empty-ic">◎</div>' +
        '<b>还没有可以看的数据</b><p>当前只统计进行中的计划。启用一个计划并打卡，进度就会自己长出来。</p>' +
        '<button class="btn-full" data-go="wizard" style="margin-top:18px">去新建计划</button>' +
        '<button class="btn-ghost" data-go="ledger" style="margin-top:12px">去书架看看</button>' +
        '</div></div><div class="dock">' + tabbar('progress') + '</div></div>';
    }
    const today = D.todayKey();
    const dim = UI.progDim;
    const progOthers = activeCycles().filter(c => c.id !== cyc.id).slice(0, 1);
    const progTabCycs = progOthers.length ? [cyc].concat(progOthers).sort((a, b) => S.cycles.indexOf(a) - S.cycles.indexOf(b)) : [];
    const progTabs = progOthers.length
      ? '<div class="plantabs">' + progTabCycs.map(c => {
        const isActive = c.id === cyc.id;
        const color = (typeof bookColorOf === 'function') ? bookColorOf(c) : 'c-cream';
        return '<div class="ptab2 ' + color + (isActive ? ' active' : '') + '"' +
          (isActive ? '' : ' data-cycle="' + c.id + '"') +
          ' title="' + esc(c.name) + '">' +
          '<b class="h5-b">' + esc(c.name) + '</b>' +
          '<small class="h5-small">第 ' + clamp(D.daysBetween(c.start, today) + 1, 1, c.days) + ' 天 / ' + c.days + ' 天</small></div>';
      }).join('') + '</div>'
      : '';
    let from = cyc.start, to = D.key(D.addDays(D.date(cyc.start), cyc.days - 1));
    if (dim === 'week') {
      const woff = (D.date(today).getDay() + 6) % 7;
      const mon = D.addDays(D.date(today), -woff);
      from = D.key(mon); to = D.key(D.addDays(mon, 6));
    }
    if (dim === 'month') { const d = D.date(today); from = D.key(new Date(d.getFullYear(), d.getMonth(), 1)); to = D.key(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
    const scope = cyc.items.filter(i => { const k = itemDay(cyc, i.id); return k && k >= from && k <= to; });
    const doneN = scope.filter(i => taskOf(i.id).status === 'done').length;
    const totalN = scope.length || 1;
    const pct = Math.round(doneN / totalN * 100);
    const full = cycleDoneStats(cyc);
    const shownPct = dim === 'all' ? full.pct : pct;
    const shownDone = dim === 'all' ? full.done : doneN;
    const shownTotal = dim === 'all' ? full.total : scope.length;
    const doneMin = cyc.items.filter(i => taskOf(i.id).status === 'done' && (dim === 'all' || (itemDay(cyc, i.id) >= from && itemDay(cyc, i.id) <= to))).reduce((a, i) => a + i.minutes, 0);
    const hours = +(doneMin / 60).toFixed(1);
    const REFS = [
      { base: 5, unit: '首', noun: '单曲', label: '5 分钟/首' },
      { base: 15, unit: '节', noun: '微课', label: '15 分钟/节' },
      { base: 30, unit: '集', noun: '情景喜剧', label: '30 分钟/集' },
      { base: 60, unit: '集', noun: '纪录片', label: '1 小时/集' },
      { base: 120, unit: '部', noun: '电影', label: '2 小时/部' },
      { base: 480, unit: '个', noun: '工作日', label: '8 小时/天' },
      { base: 2400, unit: '门', noun: '系统课', label: '40 小时/门' }
    ];
    let refItem = null;
    REFS.forEach(r => { if (doneMin >= r.base) refItem = r; });
    const refHas = !!refItem;
    let refNum = '', refUnit = '', refNoun = '', refLabel = '', refPlain = '';
    if (!refItem) {
      refPlain = doneMin <= 0 ? '学第一分钟，这里就开始长数字' : '刚起步 · 再学一会儿就够「1 首单曲」了';
    } else {
      const num = doneMin / refItem.base;
      refNum = String(num >= 10 ? Math.round(num) : (Math.round(num * 10) / 10));
      refUnit = refItem.unit; refNoun = refItem.noun; refLabel = refItem.label;
    }
    const scopeLabel = dim === 'week' ? '本周' : dim === 'month' ? '本月' : '本周期';
    const activeN = Object.keys(cyc.schedule).filter(k => k >= from && k <= to && !isRest(cyc, k) && (cyc.schedule[k] || []).length).length;
    const avg = activeN ? (doneN / activeN).toFixed(1) : '0';

    const now = D.today();
    const heatMonth = UI.heatMonth || (now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'));
    const [hy, hm] = heatMonth.split('-').map(Number);
    const heatCells = monthCells(hy, hm, (d, key) => {
      const inside = key >= cyc.start && key <= D.key(D.addDays(D.date(cyc.start), cyc.days - 1));
      if (!inside) return '<i class="off0"><s>' + d + '</s></i>';
      const td = key === D.todayKey() ? ' today' : '';
      if (isRest(cyc, key)) return '<i class="rest' + td + '" data-restday="' + key + '"><s>' + d + '</s></i>';
      const st = dayStats(cyc, key);
      if (!st.total) return '<i class="' + td + '"><s>' + d + '</s></i>';
      const goalMin = Math.max(1, Number(cyc.minutes) || Number(st.min) || 1);
      const r = st.doneMin / goalMin;
      const cls = r <= 0 ? '' : r < 0.5 ? 'h1' : r < 1 ? 'h2' : r <= 1.01 ? 'h3' : 'h4';
      return '<i class="' + cls + (key === D.todayKey() ? ' today' : '') + '" data-day="' + key + '"><s>' + d + '</s></i>';
    });

    const collect = collectBadges(cyc);
    const inputChartHtml = cumulativeChartHtml(cyc, from, to);

    return '<div class="view">' + STATUS_BAR +
      '<div class="scroll">' +
      '<div class="topbar topbar-plan"><div class="topbar-texts"><div class="h1">进度</div><div class="topbar-sub">周期第 <b class="dnum">' + clamp(D.daysBetween(cyc.start, today) + 1, 1, cyc.days) + '</b> 天 / 总 <b class="dnum">' + cyc.days + '</b> 天</div></div></div>' +
      progTabs +
      '<div class="seg seg-dim"><span class="' + (dim === 'week' ? 'on' : '') + '" data-dim="week">周</span>' +
      '<span class="' + (dim === 'month' ? 'on' : '') + '" data-dim="month">月</span>' +
      '<span class="' + (dim === 'all' ? 'on' : '') + '" data-dim="all">总体</span></div>' +

      '<div class="kpi-hero card"><div class="batt-wrap"><div class="batt">' +
      '<div class="fill" style="width:' + Math.max(2, shownPct) + '%"></div>' +
      '<span class="tk" style="left:25%"><i class="l">25</i></span><span class="tk" style="left:50%"><i class="l">50</i></span>' +
      '<span class="tk" style="left:75%"><i class="l">75</i></span></div></div>' +
      '<div class="kh"><b>' + shownDone + '<i> / ' + shownTotal + ' 项</i></b>' +
      '<span class="kh-pct">' + scopeLabel + ' <em>' + shownPct + '%</em></span>' +
      '<div class="s">活跃日 <span class="b">' + activeN + '</span> · 日均 <span class="b">' + avg + '</span> 项</div></div></div>' +

      '<div class="kpi-two km-grid">' +
      inputChartHtml +
      '<div class="card km-entry" data-act="kmap">' +
      '<div class="kt">目标地图</div>' +
      '<div class="km-entry-tip">点击进入</div>' +
      '<div class="km-ico">' +
        '<svg width="60" height="49" viewBox="0 0 44 36" fill="none"><path d="M5 18L19 8M5 18L19 28M19 8L39 3M19 8L39 13M19 28L39 23M19 28L39 33" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="5" cy="18" r="2.5" fill="currentColor"/><circle cx="19" cy="8" r="2.3" fill="currentColor"/><circle cx="19" cy="28" r="2.3" fill="currentColor"/><circle cx="39" cy="3" r="2" fill="currentColor"/><circle cx="39" cy="13" r="2" fill="currentColor"/><circle cx="39" cy="23" r="2" fill="currentColor"/><circle cx="39" cy="33" r="2" fill="currentColor"/></svg>' +
      '</div>' +
      '</div>' +
      '<div class="card km-total"><div class="kt">总时长积累</div><div class="kv" style="margin-top:9.9px"><b style="font-size:25.3px">' + (doneMin < 60 ? doneMin : hours) + '</b> ' + (doneMin < 60 ? '分钟' : '小时') + '</div>' +
      '<div class="kv-sub">专注另算：' + (function(){ var fs2 = focusStats(cyc); return fs2.min + ' 分钟 · ' + fs2.seg + ' 段'; })() + '</div></div>' +
      '<div class="card km-ref"><div class="kt">时间参照</div><div class="kv" style="margin-top:9.9px">' + (refHas ? ('<em class="ref-n">' + refNum + '</em> ' + refUnit + refNoun) : refPlain) + '</div>' +
      (refHas ? ('<div class="kv-sub">（' + refLabel + '）</div>') : '') + '</div>' +
      '</div>' +
      '<div class="heat"><div class="heat-top"><div class="heat-title">打卡热力 · 按月</div>' +
      '<div class="mnav"><s data-heat="-1">‹</s><b>' + hm + ' 月</b><s data-heat="1">›</s></div></div>' +
      '<div class="cal card">' + heatCells + '</div>' +
      '<div class="heat-lg"><span><i style="background:#DFDBCF"></i>还没开始</span><span><i style="background:#F6DFC9"></i>开了个头</span>' +
      '<span><i style="background:#F0C39A"></i>过半</span><span><i style="background:#EAA470"></i>刚好达标</span>' +
      '<span><i style="background:#E28A48"></i>超额完成</span>' +
      '<span><i style="background:repeating-linear-gradient(45deg,#F2EEE4 0 3px,#E5E0D2 3px 6px)"></i>休息日</span>' +
      '<span class="heat-tip">休息日可拖动至其他日期</span></div></div>' +

      '<div class="sec-head"><span class="st">手账 · 一个周期一本</span><span class="more" data-act="journal">整本可点 ›</span></div>' +
      '<div class="jcard card" data-act="journal"><div class="jbook"><span class="jt">' + esc(cyc.name) + '</span><span class="js">周期 1</span></div>' +
      '<div class="jinfo"><b>翻开手账</b><p>图在上、手记在下，一页一日；往回翻就是走过的每一天。</p>' +
      '<span class="jl">已记 ' + journalPages(cyc).length + ' 页 · 空日子不记入</span></div></div>' +

      '<div class="sec-head"><span class="st">这个计划里攒下的</span><span class="quota">收集章 ' + collect.filter(c => c.on).length + '</span></div>' +
      '<div class="badges card">' +
      '<div class="bt2" style="margin-top:2px">收集章 · 打卡行为掉落<span>一天各限一枚</span></div>' +
      '<div class="row">' + collect.map(c =>
        '<div class="bw' + (c.on ? '' : ' off') + '" data-badge="' + esc(collectBadgeDesc(c.name)) + '" data-badge-name="' + esc(c.name) + '" data-badge-state="' + esc(badgeState(c, 'plan')) + '" data-badge-on="' + (c.on ? '1' : '0') + '"><div class="stamp bstamp ' + (c.on ? 'lit' : 'q') + '">' + (badgeSvg(c.name, c.on) || (c.on ? c.name : '?')) + (c.n ? '<i class="bs-n">×' + c.n + '</i>' : '') + '</div></div>').join('') + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="dock">' + tabbar('progress') + '</div><div class="homebar"></div></div>';
  },
  mount(el) {
    bindBadgeClicks(el);
    el.querySelectorAll('[data-cycle]').forEach(n => n.addEventListener('click', () => {
      const c = getCycle(n.dataset.cycle);
      if (!c) return;
      if (c.status === 'waiting') { toast('「' + c.name + '」还没开启，先去书架开启它'); return; }
      S.activeId = c.id; saveState(); renderView();
    }));
    el.querySelectorAll('[data-dim]').forEach(n => n.addEventListener('click', () => { UI.progDim = n.dataset.dim; renderView(); }));
    el.querySelectorAll('[data-heat]').forEach(n => n.addEventListener('click', () => {
      const now = D.date((UI.heatMonth || D.todayKey().slice(0, 7)) + '-01');
      const d = new Date(now.getFullYear(), now.getMonth() + (+n.dataset.heat), 1);
      UI.heatMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      renderView();
    }));
    el.querySelectorAll('[data-day]').forEach(n => n.addEventListener('click', () => openDaySheet(n.dataset.day)));
    bindHeatRestDrag(el);
    el.querySelectorAll('[data-act="kmap"]').forEach(n => n.addEventListener('click', () => { const c = activeCycle(); if (c) Nav.go('targetmap', { cycleId: c.id }); }));
    el.querySelectorAll('[data-act="journal"]').forEach(n => n.addEventListener('click', () => {
      const cyc = activeCycle();
      if (!cyc) { toast('现在没有进行中的计划'); return; }
      const pages = journalPages(cyc);
      Nav.go('journal', { cycleId: cyc.id, date: pages.length ? pages[0].key : D.todayKey() });
    }));
  }
};

/* 进度页月历：可以拖休息日（只限今天之后的日期，不能拖到今天） */
function bindHeatRestDrag(el) {
  let drag = null;
  el.addEventListener('pointerdown', e => {
    const cell = e.target.closest('.cal i.rest[data-restday]');
    if (!cell) return;
    drag = { key: cell.dataset.restday, el: cell, x: e.clientX, y: e.clientY, started: false };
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
      el.querySelectorAll('.cal i[data-day]').forEach(c => c.classList.add('drop-target'));
    }
    if (!drag.started) return;
    drag.ghost.style.left = e.clientX + 'px';
    drag.ghost.style.top = e.clientY + 'px';
    const t = document.elementFromPoint(e.clientX, e.clientY);
    const cell = t && t.closest('.cal i[data-day]');
    el.querySelectorAll('.cal i').forEach(c => { c.classList.remove('drop-hi'); c.classList.remove('drop-no'); });
    if (cell && cell !== drag.el) {
      const todayStr = D.todayKey();
      const bad = cell.dataset.day === todayStr || drag.key <= todayStr || cell.dataset.day <= todayStr;
      cell.classList.add(bad ? 'drop-no' : 'drop-hi');
    }
  });
  const end = e => {
    if (!drag) return;
    const started = drag.started;
    if (drag.ghost) drag.ghost.remove();
    drag.el.classList.remove('dragging');
    el.querySelectorAll('.cal i').forEach(c => { c.classList.remove('drop-target'); c.classList.remove('drop-hi'); c.classList.remove('drop-no'); });
    const t = started ? document.elementFromPoint(e.clientX, e.clientY) : null;
    const cell = t && t.closest('.cal i[data-day]');
    const d = drag; drag = null;
    if (!started || !cell || cell.dataset.day === d.key) return;
    const toKey = cell.dataset.day;
    const todayStr = D.todayKey();
    if (toKey === todayStr) { toast('不能把休息日挪到今天'); return; }
    if (d.key <= todayStr || toKey <= todayStr) { toast('只能调整今天之后的休息日'); return; }
    const cyc = activeCycle();
    if (!cyc) return;
    const res = moveRestDay(cyc, d.key, toKey);
    if (!res.ok) { toast(res.msg); return; }
    renderView();
    toast('休息日挪到 ' + D.mdCN(toKey) + '，中间的任务按顺序顺移' + (res.norm ? '，' + res.norm + ' 天转为休息日' : ''));
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function restCountIn(cyc, from, to) {
  let n = 0, d = D.date(from);
  const end = to;
  while (D.key(d) <= end) { if (isRest(cyc, D.key(d))) n++; d = D.addDays(d, 1); }
  return n;
}

function collectBadges(cyc) {
  if (!cyc) return [];
  const doneItems = cyc.items.filter(i => taskOf(i.id).status === 'done');
  const early = doneItems.filter(i => new Date(taskOf(i.id).doneAt || 0).getHours() < 9).length;
  const night = doneItems.filter(i => new Date(taskOf(i.id).doneAt || 0).getHours() >= 22).length;
  let clean = 0, deep = 0, over = 0;
  Object.keys(cyc.schedule || {}).forEach(k => {
    const st = dayStats(cyc, k);
    const dayNote = (S.notes[cyc.id] || {})[k];
    if (st.total && st.done === st.total && !(cyc.deferFrom && cyc.deferFrom[k]) && dayNote && dayNote.settled) clean++;
    if (st.doneMin >= cyc.minutes * 1.2 && st.done > 0) over++;
  });
  /* 心无旁骛：当天完成 2 段及以上专注 */
  const focByDay = {};
  (S.focus || []).forEach(f => {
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

function journalPages(cyc) {
  const out = [];
  if (!cyc) return out;
  Object.keys(cyc.schedule).sort().forEach(k => {
    const st = dayStats(cyc, k);
    const note = (S.notes[cyc.id] || {})[k];
    if (st.done > 0 || (note && note.note)) out.push({ key: k, st: st, note: note });
  });
  return out.sort((a, b) => a.key < b.key ? 1 : -1);
}

function openDaySheet(key) {
  const cyc = activeCycle();
  if (!cyc) { toast('现在没有进行中的计划'); return; }
  const st = dayStats(cyc, key);
  const rest = isRest(cyc, key);
  const flex = Math.max(0, cyc.minutes - st.min);
  const html = '<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">' + D.mdCN(key) + ' ' + D.weekCN(key) + '<small>' + (rest ? '休息日' : '活跃日') + ' · 共 ' + st.total + ' 项</small></div>' +
    (st.total ? '<div class="day-list">' + st.list.map(i => {
      const s = taskOf(i.id);
      return '<div class="day-li"><span class="dot" style="background:' + (STACK_COLORS[i.color] || 'var(--blue)') + '"></span>' +
        '<div class="dl-t"><b>' + esc(i.title) + '</b><small>' + esc(i.topic) + ' · ' + i.minutes + ' min</small></div>' +
        '<span class="st-tag ' + (s.status === 'done' ? 'ok' : '') + '">' + (s.status === 'done' ? '已完成' : s.status === 'deferred' ? '已顺延' : '待完成') + '</span></div>';
    }).join('') + '</div>' : '<p class="empty-txt">这天没有排任务。</p>') +
    '<div class="sumrow">' + (rest ? '休息日 · 不参与装填' : '合计 ' + st.min + ' 分钟 · ' + (st.min > cyc.minutes ? '超出 ' + (st.min - cyc.minutes) + ' 分钟' : '弹性 ' + flex + ' 分钟')) + '</div>' +
    '</div>';
  openLayer(html, { bottom: true });
}

/* ---------------------------------- 书架 ---------------------------------- */
SCREENS.ledger = {
  render() {
    if (!S.cycles.length) {
      return '<div class="view">' + STATUS_BAR + '<div class="scroll">' +
        '<div class="topbar"><div class="topbar-texts"><div class="h1">书架</div><div class="topbar-sub">在读、待读、已归档，都在这儿</div></div>' +
        '</div>' +
        '<div class="empty"><div class="empty-ic">▤</div><b>书架还是空的</b>' +
        '<p>新建一个计划，它就会出现在第一层「在读」里；读完的书会归到第二层。</p>' +
        '<button class="btn-full" data-go="wizard" style="margin-top:18px">去新建计划</button></div></div>' +
        '<div class="dock">' + tabbar('ledger') + '</div></div>';
    }
    const live = S.cycles.filter(c => c.status === 'active' || c.status === 'waiting');
    const done = S.cycles.filter(c => c.status === 'archived');
    const book = (c, i) => {
      const h = Number(c.bookH) || (118 + ((Number(c.days) || 0) % 5) * 8);
      const w = Number(c.bookW) || (32 + (String(c.name || '').length % 4) * 5);
      const liveCls = c.status === 'active' ? ' live' : (c.status === 'waiting' ? ' wait' : '');
      const cls = c.bookColor || (typeof bookColorOf === 'function' ? bookColorOf(c) : 'c-cream');
      return '<div class="bk' + liveCls + ' ' + cls + '" style="width:' + w + 'px;height:' + h + 'px" data-book="' + c.id + '">' +
        (c.status !== 'archived' ? '<span class="sdot"></span>' : '') +
        (c.status === 'waiting' ? '<span class="wtag">待读</span>' : '') +
        '<span class="t">' + esc(c.name) + '</span></div>';
    };
    const collect = collectGlobal();

    return '<div class="view">' + STATUS_BAR +
      '<div class="scroll">' +
      '<div class="topbar"><div class="topbar-texts"><div class="h1">书架</div><div class="topbar-sub">在读、待读、已归档，都在这儿</div></div>' +
      '<div class="topacts tri"><div class="trash-ic" data-act="trash">' + ICON.trash + '<span class="n">' + S.trash.length + '</span></div></div></div>' +
      '<div class="bookcase">' +
      '<div class="case-row"><div class="rowhead"><span class="lv">第一层 · 在读 · 待读</span></div>' +
      '<div class="case-books">' + live.map(book).join('') + '</div><div class="plank"></div></div>' +
      '<div class="case-row"><div class="rowhead"><span class="lv">第二层 · 已归档 · 只读</span></div>' +
      '<div class="case-books">' + done.map(book).join('') + '</div><div class="plank"></div></div>' +
      '</div>' +
      '<div class="badges card" style="margin-top:14px">' +
      '<div class="bt" style="margin-top:2px">徽章墙<span>点击章面看详情</span></div>' +
      '<div class="bt2">第一次 · 全局只亮一次<span>' + collect.first.filter(b => b.on).length + ' / ' + collect.first.length + '</span></div>' +
      '<div class="brow">' + collect.first.map(b =>
        '<div class="bw' + (b.on ? '' : ' off') + '" data-badge="' + esc(b.desc) + '" data-badge-name="' + esc(b.name) + '" data-badge-state="' + esc(badgeState(b, 'first')) + '" data-badge-on="' + (b.on ? '1' : '0') + '"><div class="stamp bstamp ' + (b.on ? 'lit' : 'q') + '">' + (badgeSvg(b.name, b.on) || b.name) + '</div><small>' + (b.on ? b.date : '') + '</small></div>').join('') + '</div>' +
      '<div class="bt2">计划内 · 按类型计数<span>先总后分</span></div>' +
      '<div class="brow">' + collect.plan.map(b =>
        '<div class="bw" data-badge="' + esc(b.desc) + '" data-badge-name="' + esc(b.name) + '" data-badge-state="' + esc(badgeState(b, 'plan')) + '" data-badge-on="' + (b.on ? '1' : '0') + '"><div class="stamp bstamp ' + (b.on ? 'lit' : 'q') + '">' + (badgeSvg(b.name, b.on) || b.name) +
        (b.n ? '<i class="bs-n">×' + b.n + '</i>' : '') + '</div></div>').join('') + '</div>' +
      (collect.skill.length ? '<div class="bt2">技能等级 · 跨计划累计<span>达到等级点亮</span></div>' +
      '<div class="brow">' + collect.skill.map(b =>
        '<div class="bw' + (b.on ? '' : ' off') + '" data-badge="' + esc(b.desc) + '" data-badge-name="' + esc(b.name) + '" data-badge-state="' + esc(badgeState(b, 'skill')) + '" data-badge-on="' + (b.on ? '1' : '0') + '"><div class="stamp bstamp ' + (b.on ? 'lit' : 'q') + '">' + (badgeSvg(b.art || b.name, b.on) || b.name) + '</div><small class="skill-sub">' + b.sub + '</small></div>').join('') + '</div>' : '') +
      '</div>' +
      '</div>' +
      '<div class="dock">' + tabbar('ledger') + '</div><div class="homebar"></div></div>';
  },
  mount(el) {
    const tb = el.querySelector('[data-act="trash"]');
    if (tb) tb.addEventListener('click', openTrashSheet);
    el.querySelectorAll('[data-book]').forEach(b => b.addEventListener('click', () => {
      const c = getCycle(b.dataset.book);
      if (!c) return;
      Nav.go('journal', { cycleId: c.id, page: 0 });
    }));
    bindBadgeClicks(el);
  }
};

/* 第一次组各章点亮的日期（YYYY-MM-DD，没有就是 null）；徽章墙与手账「今天的章」共用同一口径 */
function firstBadgeDates() {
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
function skillLevelKey(need) {
  const arr = [];
  (S.cycles || []).forEach(c => (c.items || []).forEach(it => {
    const t = taskOf(it.id);
    if (t.status === 'done' && t.doneAt) arr.push(t.doneAt);
  }));
  arr.sort();
  if (arr.length < need) return null;
  return D.key(new Date(arr[need - 1]));
}
function bindBadgeClicks(el) {
  el.querySelectorAll('[data-badge]').forEach(b => b.addEventListener('click', () => {
    const on = b.dataset.badgeOn === '1';
    openLayer('<div class="modal bdetail"><div class="bd-head"><b>' + esc(b.dataset.badgeName || '徽章') + '</b>' +
      '<em class="bd-state' + (on ? ' on' : '') + '">' + esc(b.dataset.badgeState || '') + '</em></div>' +
      '<p>' + esc(b.dataset.badge || '') + '</p></div>');
  }));
}

function collectGlobal() {
  const cyc = activeCycle();
  const c = cyc ? collectBadges(cyc) : [];
  const cycles = S.cycles || [];

  /* 第一次：全部按真实数据判断，没有任何记录时一律未点亮 */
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

  /* 技能等级：按累计完成项数点亮 */
  let totalDone = 0;
  cycles.forEach(x => (x.items || []).forEach(it => { if (taskOf(it.id).status === 'done') totalDone++; }));
  const SKILLS = [
    { name: '初出茅庐', lv: 1, need: 8 },
    { name: '轻车熟路', lv: 2, need: 25 },
    { name: '融会贯通', lv: 3, need: 60 },
    { name: '炉火纯青', lv: 4, need: 100 }
  ];
  let curSkill = null, nextSkill = null;
  SKILLS.forEach(sk => { if (totalDone >= sk.need) curSkill = sk; else if (!nextSkill) nextSkill = sk; });
  const skillRow = SKILLS.map(function (sk) {
    const on = totalDone >= sk.need;
    const isTop = on && curSkill && sk.lv === curSkill.lv;
    return {
      name: sk.name, art: sk.name, on: on, need: sk.need,
      sub: on
        ? ('Lv' + sk.lv + (isTop && nextSkill ? ' · 再 ' + (nextSkill.need - totalDone) + ' 项升 Lv' + nextSkill.lv : (isTop ? ' · 已是最高级' : '')))
        : ('Lv' + sk.lv),
      desc: on ? ('累计完成 ' + sk.need + ' 项任务后点亮，当前 Lv' + sk.lv + '。') : ('累计完成 ' + sk.need + ' 项任务后点亮。')
    };
  });

  return {
    first: first,
    plan: (c.length ? c : []).map(b => ({
      name: b.name, n: b.n, on: b.on, type: '收集章', desc: collectBadgeDesc(b.name)
    })),
    skill: skillRow.map(it => Object.assign(it, { dateKey: it.need ? skillLevelKey(it.need) : null }))
  };
}

function openCycleSheet(id) {
  const c = getCycle(id);
  const st = cycleDoneStats(c);
  const pct = c.status === 'archived' ? (c.report ? c.report.pct : st.pct) : st.pct;
  const rows = c.status === 'archived'
    ? '<div class="sheet-kv"><span>完成率</span><b>' + pct + '%</b></div>'
    : (c.status === 'waiting'
      ? '<div class="sheet-kv"><span>起始日</span><b class="kv-link" data-act="editstart">' + D.mdCN(c.start && c.start >= D.todayKey() ? c.start : D.key(D.addDays(D.today(), 1))) + ' ›</b></div>' +
        '<div class="sheet-kv"><span>每日投入</span><b>' + c.minutes + ' 分钟</b></div>' +
        '<div class="sheet-kv"><span>周期</span><b>' + c.days + ' 天</b></div>'
      : '<div class="sheet-kv"><span>完成进度</span><b>' + st.done + ' / ' + st.total + ' 项</b></div>' +
        '<div class="sheet-kv"><span>每日投入</span><b>' + c.minutes + ' 分钟</b></div>' +
        '<div class="sheet-kv"><span>周期</span><b>' + D.mdCN(c.start) + ' 起 · ' + c.days + ' 天</b></div>');
  const pausedInfo = c.paused
    ? '<div class="sheet-kv"><span>状态</span><b>已暂停 · 还剩 ' + (c.items || []).filter(i => taskOf(i.id).status !== 'done').length + ' 项</b></div>'
    : '';
  const actions = c.status === 'active'
    ? '<div class="mrow" style="margin-top:14px"><button class="mb ghost" data-act="report">查看报告</button><button class="mb ghost" data-act="stop">终止周期</button></div>' +
      '<button class="btn-full" data-act="open" style="margin-top:10px">进入这个周期</button>'
    : c.status === 'waiting'
      ? pausedInfo + '<button class="btn-full" data-act="startwait" style="margin-top:14px">' + (c.paused ? '继续这个计划' : '开启这个周期') + '</button>'
      : '<button class="btn-full" data-act="next" style="margin-top:14px">续订计划</button>';
  const wrap = openLayer('<div class="sheet"><div class="sh-bar"></div>' +
    '<div class="sh-title">' + esc(c.name) + '<small>' + (c.status === 'active' ? '进行中' : c.status === 'waiting' ? '待读' : '已完成') + '</small></div>' +
    rows + actions + '</div>',
    { bottom: true, onMount: w => {
      const q = s => w.querySelector('[data-act="' + s + '"]');
      q('open') && q('open').addEventListener('click', () => { S.activeId = c.id; saveState(); closeAllLayers(); Nav.root('checkin'); });
      q('startwait') && q('startwait').addEventListener('click', () => { closeAllLayers(); openStartWaiting(c); });
      q('editstart') && q('editstart').addEventListener('click', () => {
        closeAllLayers();
        openStartPicker({ days: c.days, value: c.start, excludeId: c.id, onPick: k => {
          c.start = k; saveState(); renderView();
          toast('起始日改为 ' + D.mdCN(k) + ' · 其他参数没动', 'ok');
        }});
      });
      q('report') && q('report').addEventListener('click', () => { closeAllLayers(); openReport(c); });
      q('stop') && q('stop').addEventListener('click', () => { closeAllLayers(); openStop(c); });
      q('next') && q('next').addEventListener('click', () => {
        closeAllLayers();
        const pre = buildPrefillFromCycle(c);
        Nav.root('wizard');
        if (!pre.ok) { toast('这本没留下可参考的数据，按新计划开始'); return; }
        toast('已按上期完成率预填：' + pre.weights.map(x => x.name + ' ' + x.weight + '%').join(' · '));
      });
    }});
}

function openStartWaiting(c, preStart) {
  const templateKey = (c.stacks[0] || {}).templateKey || resolveTemplate(c.goal);
  const selected = c.stacks.map((s, i) => ({ name: s.name, weight: s.weight, color: s.color, templateKey: templateKey || '__generic__', stackIndex: i }));
  /* 默认明天；从冲突层进来时才带日期 */
  let start = (preStart && preStart >= D.todayKey()) ? preStart : D.key(D.addDays(D.today(), 1));
  const wrap = openLayer('<div class="sheet" id="waitSheet"></div>', { bottom: true });
  const sheet = wrap.querySelector('.sheet');

  const paint = () => {
    const fit = startFits(c.days, start, c.id);
    const rec = fit ? null : findFreeStart(c.days, D.todayKey(), c.id);
    const remaining = c.paused ? (c.items || []).filter(i => taskOf(i.id).status !== 'done') : null;
    const plan = fit
      ? (c.paused
        ? { items: remaining, res: pack({ selected: selected, start: start, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm }, remaining) }
        : planCycle({ goal: c.goal, selected: selected, start: start, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm }))
      : null;
    const firstDays = plan ? plan.res.days.filter(d => d.items.length).slice(0, 3) : [];
    sheet.innerHTML = '<div class="sh-bar"></div>' +
      '<div class="sh-title">' + (c.paused ? '继续这个计划' : '先看看排出来什么样') + '<small>' + esc(c.name) + '</small></div>' +
      '<div class="wait-start" data-act="pickstart">' +
        '<div class="ws-l"><span>起始日</span><b>' + D.mdCN(start) + ' ' + D.weekCN(start) + '</b></div>' +
        '<span class="ws-go">改 ›</span></div>' +
      (fit ? '' :
        '<div class="ws-warn">这天排不下，已经有 2 个计划在并行。' +
        (rec ? '最近的空档是 <b>' + D.mdCN(rec) + '</b> <span class="ws-use" data-rec="' + rec + '">改到那天</span>' : '未来一年都没有空档。') + '</div>') +
      (plan ? '<div class="sh-kpi"><div><b>' + plan.items.length + '</b><small>任务项</small></div>' +
        '<div><b>' + plan.res.activeDays + '</b><small>活跃日</small></div>' +
        '<div><b>' + c.minutes + '</b><small>分钟/天</small></div></div>' +
        '<div class="day-list">' + firstDays.map(d =>
          '<div class="day-li"><span class="dot" style="background:' + (STACK_COLORS[(d.items[0] || {}).color] || 'var(--blue)') + '"></span>' +
          '<div class="dl-t"><b>' + D.md(d.key) + ' ' + D.weekCN(d.key) + ' · ' + d.items.length + ' 项</b>' +
          '<small>' + d.items.slice(0, 2).map(i => esc(i.title)).join(' / ') + (d.items.length > 2 ? ' …' : '') + '</small></div>' +
          '<span class="st-tag">' + d.used + ' min</span></div>').join('') + '</div>' +
        '<p class="fnote2" style="margin-top:10px">启用后从 ' + D.mdCN(start) + ' 开始，想调随时改。</p>' : '') +
      '<button class="btn-full' + (fit ? '' : ' off') + '" id="doStart" style="width:100%;margin-top:6px">就这样，启用</button>';
    sheet.querySelector('[data-act="pickstart"]').addEventListener('click', () => {
      openStartPicker({ days: c.days, value: start, excludeId: c.id, onPick: k => { start = k; paint(); } });
    });
    const useRec = sheet.querySelector('[data-rec]');
    if (useRec) useRec.addEventListener('click', () => { start = useRec.dataset.rec; paint(); });
    sheet.querySelector('#doStart').addEventListener('click', () => {
      if (!startFits(c.days, start, c.id)) { toast('这个日期排不下，换个日子'); return; }
      closeLayer(wrap);
      if (c.paused) {
        resumePlan(c, start);
        Nav.root('checkin');
        toast('已继续 · ' + D.mdCN(start) + ' 起排未完成的 ' + ((c.items || []).filter(i => taskOf(i.id).status !== 'done').length) + ' 项', 'ok');
        return;
      }
      const p2 = planCycle({ goal: c.goal, selected: selected, start: start, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm });
      applyWaiting(c, p2, start);
    });
  };
  paint();
}

function applyWaiting(c, plan, start) {
  c.items = plan.items; c.schedule = {}; c.start = start;
  plan.res.days.forEach(d => { if (d.items.length) c.schedule[d.key] = d.items.map(i => i.id); });
  c.topics = buildTopicList(plan.items);
  c.status = 'active'; c.calibrate = plan.round;
  S.activeId = c.id; saveState();
  Nav.root('checkin'); toast('「' + c.name + '」已开启，从 ' + D.mdCN(start) + ' 开始', 'ok');
}

function openReport(c) {
  const st = cycleDoneStats(c);
  const pct = c.report ? c.report.pct : st.pct;
  const total = c.items.length || (c.report ? c.report.total : 0);
  const done = c.report ? c.report.done : st.done;
  const endKey = cycleEndKey(c);

  /* 打卡表现 */
  const dayKeys = Object.keys(c.schedule || {}).filter(k => (c.schedule[k] || []).length);
  const fullDays = dayKeys.filter(k => { const s = dayStats(c, k); return s.total > 0 && s.done === s.total; }).length;
  let longest = 0, run = 0, prevD = null;
  dayKeys.slice().sort().forEach(k => {
    const s = dayStats(c, k);
    if (s.done > 0) {
      const d = D.date(k);
      run = (prevD && Math.round((d - prevD) / 86400000) === 1) ? run + 1 : 1;
      prevD = d;
      if (run > longest) longest = run;
    } else { run = 0; prevD = null; }
  });

  /* 时间 */
  const doneMin = st.doneMin;
  const totalMin = st.totalMin;
  const foc = focusStats(c);

  /* 手账页数 / 贴纸 */
  const pages = journalPages(c).length;
  let stickers = 0;
  const notesBook = (S.notes || {})[c.id] || {};
  Object.keys(notesBook).forEach(k => { stickers += ((notesBook[k] || {}).stickers || []).length; });

  /* 最投入的一天 */
  let bestKey = null, bestMin = 0;
  dayKeys.forEach(k => { const s = dayStats(c, k); if (s.doneMin > bestMin) { bestMin = s.doneMin; bestKey = k; } });

  const row = (label, val) => '<div class="rep-row"><span>' + label + '</span><b>' + val + '</b></div>';
  const weak = c.items.filter(i => taskOf(i.id).status !== 'done');

  openLayer('<div class="modal" style="max-height:78vh;overflow:auto"><b>周期报告 · ' + esc(c.name) + '</b>' +
    '<p style="margin:4px 0 10px">' + D.md(c.start) + ' – ' + D.md(endKey) + ' · 共 ' + c.days + ' 天</p>' +
    '<div class="rep-kpi"><div><b>' + pct + '%</b><small>完成率</small></div>' +
    '<div><b>' + done + '<i> / ' + total + '</i></b><small>完成项</small></div>' +
    '<div><b>' + doneMin + '</b><small>投入分钟</small></div>' +
    '<div><b>' + dayKeys.length + '</b><small>活跃日</small></div></div>' +
    '<div class="rep-block"><b>各知识点完成情况</b>' +
    (c.topics || []).slice(0, 8).map(t => {
      const items = c.items.filter(i => i.topicId === t.id);
      const dn = items.filter(i => taskOf(i.id).status === 'done');
      const p = items.length ? Math.round(dn.length / items.length * 100) : 0;
      return '<div class="rep-topic"><div class="rep-row"><span>' + esc(t.name) + '</span><b>' + dn.length + ' / ' + items.length + ' 项</b></div>' +
        '<i class="rep-bar"><u style="width:' + p + '%"></u></i></div>';
    }).join('') + '</div>' +
    '<div class="rep-block"><b>打卡</b>' +
    row('全程打卡天数', dayKeys.filter(k => dayStats(c, k).done > 0).length + ' / ' + dayKeys.length + ' 天') +
    row('完成当天全部任务', fullDays + ' 天') +
    row('最长连续打卡', longest + ' 天') + '</div>' +
    '<div class="rep-block"><b>时间投入</b>' +
    row('计划总投入', totalMin + ' 分钟') +
    row('实际完成', doneMin + ' 分钟（' + (totalMin ? Math.round(doneMin / totalMin * 100) : 0) + '%）') +
    row('专注另算', foc.min + ' 分钟 · ' + foc.seg + ' 段') + '</div>' +
    '<div class="rep-block"><b>手账</b>' +
    row('已记', pages + ' 页') +
    row('贴了贴纸', stickers + ' 张') + '</div>' +
    (bestKey ? '<div class="rep-block"><b>最投入的一天</b>' + row(D.mdCN(bestKey) + ' ' + D.weekCN(bestKey), '完成 ' + dayStats(c, bestKey).done + ' 项 · ' + bestMin + ' 分钟') + '</div>' : '') +
    (weak.length ? '<p class="fnote2" style="margin-top:10px">还有 ' + weak.length + ' 项没做，可以续订把它们排进下一个周期。</p>' : '') +
    (c.status === 'archived' ? '<button class="btn-ghost" id="delBook" style="width:100%;margin-top:14px">删除这本书</button>' : '') +
    '</div>', { onMount: w => {
      const db = w.querySelector('#delBook');
      if (!db) return;
      db.addEventListener('click', () => {
        confirmModal('删除这本书？', '「' + esc(c.name) + '」会放进回收站，7 天内还能恢复。', '删除', '留着', () => {
          const res = deleteCycleToTrash(c.id);
          if (!res.ok) { toast(res.msg || '删不掉'); return; }
          closeAllLayers(); Nav.root('ledger'); toast('已放进回收站，7 天内可恢复');
        });
      });
    }});
}

function openStop(c) {
  confirmModal('终止这个周期？',
    '终止会立刻生成终结报告，未完成项如实标记为未完成，周期归档到「已完成」并释放一个并行名额。这一步不可撤销。',
    '终止并归档', '再想想', () => {
      finishCycle(c, false);
      if (!activeCycle()) Nav.root('ledger'); else renderView();
      toast('已终止并归档，名额释放了');
    });
}

/* --------------------------------- 问问阿拆 -------------------------------- */
const CHAT = { msgs: null, typing: false, day: '', daySep: '' };
/* H5 聊天记录：localStorage 保存，按凌晨 4 点切日 */
const CHAT_STORE_KEY = 'plansplit.chat.v1';
function h5ChatDayKey(ms) {
  const d = new Date(ms || Date.now());
  d.setHours(d.getHours() - 4);
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}
function h5ChatDaySep(ms) {
  const d = new Date(ms || Date.now());
  return '今天 ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
}
function h5ReadChat() {
  try { const v = JSON.parse(localStorage.getItem(CHAT_STORE_KEY) || 'null'); return (v && typeof v === 'object') ? v : null; } catch (e) { return null; }
}
function h5SaveChat() {
  try { localStorage.setItem(CHAT_STORE_KEY, JSON.stringify({ day: CHAT.day, daySep: CHAT.daySep, msgs: CHAT.msgs || [] })); } catch (e) {}
}
/* 每用户每日 10 次 AI 对话额度（本地日切、随 S 持久化） */
function chatQuotaLeft() {
  const today = D.todayKey();
  if (!S.chatQuota || S.chatQuota.date !== today) S.chatQuota = { date: today, used: 0 };
  return Math.max(0, 10 - (S.chatQuota.used || 0));
}
function chatQuotaUse() {
  const today = D.todayKey();
  if (!S.chatQuota || S.chatQuota.date !== today) S.chatQuota = { date: today, used: 0 };
  S.chatQuota.used = (S.chatQuota.used || 0) + 1;
  saveState();
}
/* 需要本地执行的明确指令（顺延/移至明日）；其余问题交给 AI */
function chatLocalIntent(v) {
  const t = String(v || '').replace(/\s/g, '');
  const isQ = /[?？]|吗|呢|怎么|为什么|为何|是什么|什么意思|多少|几个|哪些|哪个/.test(t);
  const wantsMove = /挪|顺延|移|推/.test(t);
  const polite = /帮我|麻烦|请你|请把|把/.test(t);
  const moveCmd = wantsMove && (/帮我|麻烦|请你?|把|全部|全都|剩下的?|全/.test(t) ||
    /(挪|顺延|移|推)(到|去)(明天|明日|后面|之后)/.test(t) || /^(挪|顺延)(吧|一下)/.test(t));
  if (moveCmd && (!isQ || polite)) return replyFor(v);
  if (wantsMove && !isQ) return replyFor(v);
  return null;
}
/* 导航栏阿拆红点 = 有未读回复：只有「不在聊天页时收到阿拆回复」才点亮，进聊天页即熄灭 */
let CHAT_UNREAD = false;

function chatInit() {
  const now = Date.now();
  const day = h5ChatDayKey(now);
  if (!CHAT.msgs || CHAT.day !== day) {
    const saved = h5ReadChat();
    if (saved && saved.day === day && Array.isArray(saved.msgs) && saved.msgs.length) {
      CHAT.msgs = saved.msgs;
      CHAT.daySep = saved.daySep || h5ChatDaySep(now);
    } else {
      CHAT.msgs = [{ who: 'az', text: '把那些觉得遥不可及的目标拆解成每天可以完成的小事，一步一个脚印，量变或许会带来质变哦~<br>阿拆就在这里见证你的成长。' }];
      CHAT.daySep = h5ChatDaySep(now);
    }
    CHAT.day = day;
  }
  h5SaveChat();
  if (!CHAT._resetTimer) {
    const now = Date.now();
    const next = new Date(now);
    next.setHours(4, 0, 0, 0);
    if (next.getTime() <= now) next.setDate(next.getDate() + 1);
    CHAT._resetTimer = setTimeout(function () {
      CHAT._resetTimer = null;
      CHAT.day = '';
      CHAT.msgs = null;
      chatInit();
      const cur = (typeof Nav !== 'undefined') ? Nav.cur() : null;
      if (cur && cur.name === 'chat' && typeof renderView === 'function') renderView();
    }, Math.max(1000, next.getTime() - now + 200));
  }
}


SCREENS.chat = {
  render() {
    chatInit();
    CHAT_UNREAD = false;
    const cyc = activeCycle();
    const st = cyc ? dayStats(cyc, D.todayKey()) : { total: 0, done: 0, min: 0, doneMin: 0 };
    return '<div class="view">' + STATUS_BAR +
      '<div class="chatwrap">' +
      '<div style="padding:10px 16px 0">' + navbar('问问阿拆', '<span class="online">在线</span>', false) + '</div>' +
      '<div class="chat-body" id="chatBody">' +
      '<div class="day-sep">' + (CHAT.daySep || h5ChatDaySep(Date.now())) + '</div>' +
      CHAT.msgs.map(m => {
        if (m.who === 'sys') return '<div class="sys-line">' + m.text + '</div>';
        if (m.who === 'me') return '<div class="msg me"><div class="bub">' + m.text + '</div></div>';
        return '<div class="msg az">' + avatar(34, '', pickMood(m.text)) + '<div class="bub">' + m.text + '</div></div>';
      }).join('') +
      (CHAT.typing ? '<div class="msg az">' + avatar(34) + '<div class="bub typing"><i></i><i></i><i></i></div></div>' : '') +
      '</div>' +
      '<div class="chip-row"><span class="chip" data-ask="怎么拆解每日任务">怎么拆解每日任务</span>' +
      '<span class="chip" data-ask="积压是什么意思">积压是什么意思</span>' +
      '<span class="chip" data-ask="顺延是什么意思">顺延是什么意思</span></div>' +
      '<div class="chat-quota">今日对话剩余 <b>' + chatQuotaLeft() + '</b>/10 次</div>' +
      '<div class="chat-input"><input class="chat-inp" id="chatInp" placeholder="问问阿拆，或者让她帮你调计划…" />' +
      '<span class="send" data-act="send">' + ICON.send + '</span></div>' +
      '</div>' +
      '<div class="dock" style="position:static;margin:0 13px 20px">' + tabbar('chat') + '</div>' +
      '<div class="homebar"></div></div>';
  },
  mount(el) {
    const body = el.querySelector('#chatBody');
    body.scrollTop = body.scrollHeight;
    const inp = el.querySelector('#chatInp');
    inp.value = CHAT.draft || '';
    inp.addEventListener('input', () => {
      if (inp.value.length > 120) { inp.value = inp.value.slice(0, 120); limitToast(120); }
      CHAT.draft = inp.value;
    });
    if (CHAT.keepFocus) setTimeout(() => { const i2 = document.querySelector('#chatInp'); if (i2) i2.focus(); }, 40);
    const decideReply = (v) => {
      /* ① 明确指令走本地（不耗 AI 额度） */
      const local = chatLocalIntent(v);
      if (local) return { local: local };
      /* ② 每日 10 次 AI 对话额度 */
      if (typeof chatQuotaLeft !== 'function' || chatQuotaLeft() <= 0) {
        CHAT.msgs.push({ who: 'sys', text: '今天和阿拆的 AI 对话 10 次用完了，下面先用本地规则答复（明天 0 点恢复）' });
        return { local: replyFor(v) };
      }
      /* ③ 通道没开就不白扣额度 */
      if (typeof aiChatAsk !== 'function' || typeof AI_UP === 'undefined' || AI_UP === false) {
        CHAT.msgs.push({ who: 'sys', text: (typeof AI_UP !== 'undefined' && AI_UP === false) ? 'AI 服务没连上，先用本地规则答复；切回本页会自动重连' : 'AI 暂时用不了，先用本地规则答复' });
        return { local: replyFor(v) };
      }
      return { ai: true };
    };
    const send = () => {
      chatInit();
      let v = (inp.value || '').trim();
      if (!v) return;
      if (CHAT.typing) { toast('阿拆还在回上一条，稍等一下'); return; }
      if (v.length > 120) { v = v.slice(0, 120); limitToast(120); }
      CHAT.msgs.push({ who: 'me', text: esc(v) });
      if (!S.firstChatAt) { S.firstChatAt = D.todayKey(); saveState(); }
      inp.value = ''; CHAT.draft = ''; CHAT.keepFocus = true;
      renderView();
      const finish = (msg) => {
        CHAT.typing = false;
        CHAT.msgs.push(msg);
        const cur = Nav.cur();
        if (!cur || cur.name !== 'chat') CHAT_UNREAD = true;
        renderView();
      };
      const path = decideReply(v);
      if (path.local) { finish(path.local); return; }
      /* AI 回答：先扣一次额度（每次 AI 调用都算，失败也不会超 10 次/天） */
      chatQuotaUse();
      const hist = CHAT.msgs.filter(m => m.who === 'me' || m.who === 'az');
      const histSend = hist.slice(Math.max(0, hist.length - 7), hist.length - 1);
      CHAT.typing = true;
      renderView();
      aiChatAsk(v, histSend).then(function (reply) {
        if (reply) { finish({ who: 'az', text: esc(reply).replace(/\n+/g, '<br>') }); return; }
        CHAT.msgs.push({ who: 'sys', text: 'AI 这次没答上（' + (typeof aiFailShort === 'function' ? aiFailShort() : '网络或模型异常') + '），先用本地规则答复' });
        finish(replyFor(v));
      });
    };
    el.querySelector('[data-act="send"]').addEventListener('click', send);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    el.querySelectorAll('[data-ask]').forEach(c => c.addEventListener('click', () => { inp.value = c.dataset.ask; send(); }));
  }
};

function replyFor(text) {
  const cyc = activeCycle();
  const st = cyc ? dayStats(cyc, D.todayKey()) : { total: 0, done: 0, min: 0, doneMin: 0 };
  const left = st.total - st.done;
  const leftMin = st.min - st.doneMin;
  const t = text.replace(/\s/g, '');
  const isQ = /[?？]|吗|呢|怎么|为什么|为何|是什么|什么意思|多少|几个|哪些|哪个/.test(t);
  const wantsMove = /挪|顺延|移|推/.test(t);
  const polite = /帮我|麻烦|请你|请把|把/.test(t);
  const moveCmd = wantsMove && (/帮我|麻烦|请你?|把|全部|全都|剩下的?|全/.test(t) ||
    /(挪|顺延|移|推)(到|去)(明天|明日|后面|之后)/.test(t) || /^(挪|顺延)(吧|一下)/.test(t));

  /* 概念 / 规则问题先答，绝不顺手去动任务 */
  if (/拆解|拆任务|拆成步骤/.test(t)) {
    return { who: 'az', text: '拆解在任务详情里：点开任意一条任务卡，右上角「再拆解」会换个思路把这条任务拆成 3 个小步骤（按时间切段 / 按难度递进 / 按步骤流程化，挑一版点「选择此版」）。每条最多再拆 5 次，拆出来的步骤可逐条打勾，步骤本身不能再往下拆。' };
  }
  if (/积压/.test(t) && !(moveCmd && polite)) {
    return { who: 'az', text: '积压 = 顺延过来但还没做的分钟数。<em>4 小时</em>以内都算正常推进；到 4 小时就不能再顺延了，得先做掉一些，或者把某天的投入调小一点——不硬撑。' };
  }
  if (/扣|影响|完成率|进度/.test(t) && !(moveCmd && polite)) {
    return { who: 'az', text: '顺延不扣完成率，只是把任务挪到后面。<em>完成率按「已完成 ÷ 全部任务」算</em>，早晚做完都算数；真正会掉的是连续打卡天数。' };
  }
  if (/怎么|怎样|如何/.test(t) && wantsMove && !moveCmd) {
    return { who: 'az', text: '顺延有两种：① 打卡页长按任务卡进多选，选好点「顺延」；② 直接跟我说「帮我挪到明天」，我把今天剩下的整体挪到下一个活跃日（积压上限 4 小时）。' };
  }
  /* 明确指令才动手 */
  if (moveCmd && (!isQ || polite)) {
    if (!cyc) return { who: 'az', text: '现在还没有进行中的计划，先建一个吧。' };
    const todos = st.list.filter(i => taskOf(i.id).status !== 'done');
    if (!todos.length) return { who: 'az', text: '今天的都清完了，没有能挪的啦。' };
    if (deferWouldOverflow(cyc, todos.map(i => i.id))) return { who: 'az', text: '再挪积压就超过 <em>200 分钟</em>了，先做掉几条，我再帮你挪。' };
    todos.forEach(i => deferItem(cyc, i.id, D.todayKey()));
    const min = todos.reduce((a, i) => a + i.minutes, 0);
    CHAT.msgs.push({ who: 'sys', text: '已将 ' + todos.length + ' 项任务移至明日 · 积压 ' + min + ' 分钟' });
    return { who: 'az', text: '挪好了，<em>' + todos.length + ' 项</em>整体顺延到下一个活跃日，会排在最前面。今天剩下的时间就还给休息。' };
  }
  if (wantsMove && !isQ) {
    return { who: 'az', text: '要我把今天剩下的都挪到下一个活跃日吗？说「帮我挪到明天」我就动手。' };
  }
  if (/累|不想|烦/.test(t)) {
    return { who: 'az', text: '累了就先歇会儿。要做的话挑最短的那项；实在不想做，说「帮我挪到明天」，我一次挪到下一个活跃日。' };
  }
  if (/还剩|剩几|多少|今天|今日/.test(t)) {
    return { who: 'az', text: '今天共 ' + st.total + ' 项，已完成 <em>' + st.done + '</em> 项，还剩 ' + left + ' 项、' + leftMin + ' 分钟。挑最短的那条先动，剩下会自己变轻。' };
  }
  if (/明天|明日/.test(t)) {
    if (!cyc) return { who: 'az', text: '现在还没有进行中的计划，先建一个吧。' };
    const tk = D.todayKey();
    const nk = Object.keys(cyc.schedule || {}).map(k => ({ k: k, n: (cyc.schedule[k] || []).length }))
      .filter(x => x.k > tk && x.n > 0).sort((a, b) => (a.k < b.k ? -1 : 1))[0];
    if (!nk) return { who: 'az', text: '后面没有排任务了。' };
    const ts = dayStats(cyc, nk.k);
    return { who: 'az', text: D.md(nk.k) + ' 排了 ' + (ts.total || (cyc.schedule[nk.k] || []).length) + ' 项、' + (ts.min || 0) + ' 分钟，不用现在操心。' };
  }
  if (/调|改|加练|多/.test(t)) {
    return { who: 'az', text: '要调计划的话，去「新建」重新走一遍四步向导，或者在计划预览页拖格子——拖的时候我会守住顺序，不会让你后置的内容提前学。' };
  }
  if (/你好|在吗|hi|hello/i.test(t)) {
    return { who: 'az', text: '在的。今天还剩 ' + left + ' 项，' + leftMin + ' 分钟。要不要我按「最短优先」帮你排一下？' };
  }
  if (/下一步|先做哪|做什么|学什么/.test(t)) {
    if (!cyc) return { who: 'az', text: '先建一个计划吧，我才能告诉你从哪儿开始。' };
    const pend = cyc.items.filter(i => taskOf(i.id).status !== 'done').sort((a, b) => a.minutes - b.minutes);
    if (!pend.length) return { who: 'az', text: '全部做完了，今天可以收工了。' };
    return { who: 'az', text: '最短的是「' + esc(pend[0].title) + '」，' + pend[0].minutes + ' 分钟，先做它。' };
  }
  if (/谢谢|谢了|感谢/.test(t)) return { who: 'az', text: '不客气，去忙吧。' };
  if (/再见|拜拜|晚安/.test(t)) return { who: 'az', text: '明天见，我把今天存好了。' };
  if (/制作方|谁做|谁开发|谁写|谁创造|作者|出品|哪个公司|什么公司|哪个团队|哪家公司|哪个学校|vibe/i.test(t)) {
    return { who: 'az', text: '我是阿拆——某个在校大学生的 <em>vibe coding</em> 作品，一只陪你拆计划的小狗。' };
  }
  if (/你是谁|你叫什么|你是什么/.test(t)) return { who: 'az', text: '我是阿拆，这只陪你拆计划的小狗——某个在校大学生的 vibe coding 作品。' };
  return { who: 'az', text: '我记下了。关于计划的事我可以做三件：报今天的剩余、解释顺延与积压、帮你把剩下的挪到明天。想拆任务的话，点开任意一条任务进详情页，那里才是拆解的地方。' };
}

/* ========== 徽章获得提示：新点亮的章弹一次 ========== */
let BADGE_QUEUE = [], BADGE_SHOWING = false;
function badgeListNow() {
  const out = [];
  try {
    const g = collectGlobal();
    g.first.forEach(b => { if (b.on) out.push({ key: 'f:' + b.name, name: b.name, desc: b.desc }); });
    g.skill.forEach(b => { if (b.on) out.push({ key: 's:' + b.name, name: b.name, desc: b.desc }); });
    const cyc = activeCycle();
    if (cyc && typeof dayBadgesOf === 'function') {
      const today = D.todayKey();
      const fdToday = (typeof firstBadgeDates === 'function') ? firstBadgeDates() : {};
      dayBadgesOf(cyc, today, dayStats(cyc, today)).forEach(name => {
        if (fdToday[name] === today) return;   /* 第一次组的章走各自的全局 key，别弹两遍 */
        out.push({ key: 'pd:' + cyc.id + ':' + today + ':' + name, name: name, desc: collectBadgeDesc(name) });
      });
    }
  } catch (e) {}
  return out;
}
function primeSeenBadges() {
  S.seenBadges = S.seenBadges || {};
  badgeListNow().forEach(b => { if (!S.seenBadges[b.key]) S.seenBadges[b.key] = D.todayKey(); });
}
function scanBadges() {
  if (typeof S === 'undefined' || !S) return;
  S.seenBadges = S.seenBadges || {};
  let changed = false;
  badgeListNow().forEach(b => {
    if (!S.seenBadges[b.key]) { S.seenBadges[b.key] = D.todayKey(); BADGE_QUEUE.push(b); changed = true; }
  });
  if (changed) saveState();
  if (BADGE_QUEUE.length) setTimeout(pumpBadgeQueue, 360);
}
function pumpBadgeQueue() {
  if (BADGE_SHOWING || !BADGE_QUEUE.length) return;
  const host = document.getElementById('badgeToast');
  if (!host) return;
  const it = BADGE_QUEUE.shift();
  BADGE_SHOWING = true;
  const el = document.createElement('div');
  el.className = 'bget';
  el.innerHTML = '<div class="stamp lit bget-stamp bstamp">' + (badgeSvg(it.name, true) || esc(it.name)) + '</div>' +
    '<div class="bget-txt"><b>获得徽章 · ' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small></div>';
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  setTimeout(() => el.classList.add('on'), 60);
  let done = false;
  const hide = () => {
    if (done) return; done = true;
    el.classList.remove('on');
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
      BADGE_SHOWING = false;
      if (BADGE_QUEUE.length) setTimeout(pumpBadgeQueue, 240);
    }, 360);
  };
  el.addEventListener('click', hide);
  setTimeout(hide, 3000);
}
