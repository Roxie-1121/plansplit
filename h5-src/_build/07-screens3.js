/* ==========================================================================
   屏幕 5 · 任务详情（AI 再拆解） / 11 · 手账翻书 / 启动
   ========================================================================== */
const SPLIT_STYLES = ['按时间切段', '按难度递进', '按步骤流程化'];
const SPLIT_BUSY = {};   /* 任务再拆解请求中（不落盘） */

/* 手账进度条：按住拖动 → 实时翻页；松手停 */
let JR_DRAG = null;
function jrSliderInfo(x, total) {
  const slider = document.getElementById('jrSlider');
  if (!slider) return null;
  const r = slider.getBoundingClientRect();
  const p = r.width ? clamp((x - r.left) / r.width, 0, 1) : 0;
  const n = Math.max(1, total || 1);
  return { slider: slider, p: p, i: Math.round(p * (n - 1)) };
}
function jrPaintSlider(p, i) {
  const slider = document.getElementById('jrSlider');
  if (!slider) return;
  const knob = slider.querySelector('.jr-knob'), fill = slider.querySelector('.jr-fill'), tip = slider.querySelector('#jrTip');
  if (knob) knob.style.left = (p * 100) + '%';
  if (fill) fill.style.width = (p * 100) + '%';
  if (tip) { tip.textContent = '第 ' + (i + 1) + ' 页'; tip.style.left = (p * 100) + '%'; tip.classList.add('on'); }
}
function jrDragEnd() {
  if (!JR_DRAG) return;
  JR_DRAG = null;
  const t = document.getElementById('jrTip'); if (t) t.classList.remove('on');
}
document.addEventListener('pointermove', function (e) {
  if (!JR_DRAG) return;
  const o = jrSliderInfo(e.clientX, JR_DRAG.total);
  if (!o) { JR_DRAG = null; return; }
  jrPaintSlider(o.p, o.i);
  if (o.i !== JR_DRAG.page) {
    JR_DRAG.page = o.i;
    const cur = Nav.cur();
    if (cur && cur.name === 'journal') {
      const cyc = getCycle(cur.params.cycleId) || activeCycle();
      if (cyc) Nav.go('journal', { cycleId: cyc.id, page: o.i }, true);
    }
  }
});
document.addEventListener('pointerup', jrDragEnd);
document.addEventListener('pointercancel', jrDragEnd);

function findItem(id) {
  for (const c of S.cycles) {
    const it = c.items.find(i => i.id === id);
    if (it) return { cycle: c, item: it };
  }
  return null;
}

function splitSteps(title, style, idx) {
  const m = title.match(/「(.+?)」/);
  const obj = m ? m[1] : title;
  if (style === SPLIT_STYLES[0]) {
    return ['先花 5 分钟通读「' + obj + '」，把不认识的地方划出来', '再用 8 分钟整理成 3 行笔记', '最后合上笔记，用自己的话讲一遍'];
  }
  if (style === SPLIT_STYLES[1]) {
    return ['只挑最简单的那 1 个例子，先存进笔记', '再找 2 个，抄下它们的共同结构', '补齐剩下的，挑一个改写成自己的'];
  }
  return ['准备：把「' + obj + '」要用的资料放在手边', '执行：按顺序走一遍完整流程，别跳步', '检查：写下 1 条做错的、1 条下次的改法'];
}

SCREENS.task = {
  render(params) {
    params = params || {};
    if (!params.id) {
      const c = activeCycle();
      const st = c ? dayStats(c, D.todayKey()) : null;
      const pend = st ? (st.list.find(i => taskOf(i.id).status !== 'done') || st.list[0]) : null;
      params.id = pend ? pend.id : null;
    }
    const found = findItem(params.id);
    if (!found) return '<div class="view">' + STATUS_BAR + '<div class="scroll"><p class="empty-txt">这条任务已经不在了。</p></div><div class="homebar"></div></div>';
    const { cycle, item } = found;
    const st = taskOf(item.id);
    const canSplit = st.status !== 'done';
    const versions = st.versions || [];
    const rounds = st.splitRounds || 0;
    const adopted = st.adopted;

    const versionHtml = versions.map((v, i) => {
      const isAdopted = adopted && adopted.n === v.n;
      return '<div class="pep" style="margin-top:' + (i ? 12 : 0) + 'px">' + avatar(40, '', pickMood(v.intro || '拆解')) +
        '<div style="min-width:0"><div class="bub">' + v.intro + '</div>' +
        '<div class="ver"><span class="vn">版本 ' + v.n + ' · ' + v.style + '</span><br>' +
        v.steps.map((s, j) => seqBadge(j + 1) + ' ' + esc(s)).join('<br>') + '</div>' +
        (isAdopted
          ? '<span class="picked">✓ 已选用此版 · ' + v.at + '</span>'
          : (canSplit ? '<button class="pick" data-pick="' + v.n + '">选择此版</button>' : '')) +
        '</div></div>';
    }).join('');

    const stepsBlock = adopted ? '<div class="sec-head"><span class="st">当前步骤</span><span class="more">步骤不可再拆</span></div>' +
      '<div class="card" style="padding:6px 14px">' + adopted.steps.map((s, i) => {
        const done = !!(st.stepsDone || {})[i];
        return '<div class="step-row' + (done ? ' done' : '') + '" data-step="' + i + '">' +
          '<span class="step-ck">' + (done ? ICON.check : '') + '</span><span class="step-t">' + esc(s) + '</span></div>';
      }).join('') + '</div>' : '';

    return '<div class="view">' + STATUS_BAR +
      '<div class="scroll" style="padding-bottom:118px">' +
      navbar('任务详情', esc(item.stack) + ' · ' + seqBadge(item.seq), true) +
      '<div class="goal-card card"><div class="gl">' + esc(item.stack) + ' · ' + esc(item.topic) + '</div>' +
      '<div class="gt">' + esc(item.title) + '</div>' +
      '<div class="gs">预计 <span class="b">' + item.minutes + '</span> 分钟' +
      (st.status === 'deferred' ? '<span style="margin-left:8px" class="defer-tag">已顺延 ' + (st.deferDays || 1) + ' 天</span>' : '') +
      (st.status === 'done' ? '<span style="margin-left:8px" class="st-tag ok">已完成</span>' : '') +
      '</div></div>' +
      '<div class="ta-row four">' +
      '<button class="ta" data-act="focus1">专注</button>' +
      '<button class="ta main" data-act="done">✓ 完成打卡</button>' +
      '<button class="ta" data-act="tomorrow">移至明日</button>' +
      '<button class="ta danger" data-act="del">删除</button></div>' +
      stepsBlock +
      '<div class="sec-head"><span class="st">AI 再拆解</span>' +
      (adopted ? '<span class="more">已选定步骤</span>' : (SPLIT_BUSY[item.id] ? '<span class="more">拆解中…</span>' : '<span class="more">最多 ' + 5 + ' 次 · 还剩 ' + (5 - rounds) + ' 次</span>')) + '</div>' +
      (adopted
        ? '<div class="pep">' + avatar(40, '', pickMood('任务点已拆成步骤了哦，祝你顺利完成~')) +
          '<div><div class="bub">任务点已拆成步骤了哦，祝你顺利完成~</div></div></div>'
        : (SPLIT_BUSY[item.id]
          ? '<div class="pep">' + avatar(40, '', pickMood('拆解中')) +
            '<div><div class="bub typing"><i></i><i></i><i></i></div><div class="dq" style="margin-top:6px">阿拆正在拆成 3 个小步骤…</div></div></div>'
          : (versions.length ? versionHtml : '<div class="pep">' + avatar(40, '', pickMood('如果这一步还是太大，点下面的「再拆解」')) +
            '<div><div class="bub">如果这一步还是太大，点下面的「再拆解」，我换个思路给你拆成 3 个小步骤——拆完的步骤就不会再往下分了。</div></div></div>'))) +
      '</div>' +
      '<div class="dock"><div class="dq" style="margin-bottom:9px">换个思路重拆 3 步 · 不改任务本身 · 最多 5 次</div>' +
      '<button class="btn-full split-big" data-act="split"' + ((adopted || SPLIT_BUSY[item.id] || rounds >= 5 || st.status === 'done') ? ' disabled' : '') + '>' +
      (adopted ? '步骤已选定' : (SPLIT_BUSY[item.id] ? 'AI 正在拆解…' : (rounds >= 5 ? '已经换过 5 个思路了' : (st.status === 'done' ? '已完成，不用再拆' : '再拆解 · 换个思路拆成 3 步')))) +
      '</button></div>' +
      '<div class="homebar"></div></div>';
  },

  mount(el, params) {
    params = params || {};
    if (!params.id) {
      const c = activeCycle();
      const st = c ? dayStats(c, D.todayKey()) : null;
      const pend = st ? (st.list.find(i => taskOf(i.id).status !== 'done') || st.list[0]) : null;
      params = { id: pend ? pend.id : null };
    }
    const found = findItem(params.id);
    if (!found) return;
    const { cycle, item } = found;
    const st = taskOf(item.id);

    el.querySelector('[data-act="focus1"]').addEventListener('click', () => {
      if (st.status === 'done') { toast('这条已经完成了'); return; }
      openFocusConfig(item.id);
    });
    el.querySelector('[data-act="done"]').addEventListener('click', () => {
      if (st.status === 'done') { toast('这条已经打过卡了'); return; }
      completeItem(cycle, item.id);
      Nav.back(); renderView();
      toast('完成 · ' + item.minutes + ' 分钟进账', 'ok');
    });
    el.querySelector('[data-act="tomorrow"]').addEventListener('click', () => {
      if (deferWouldOverflow(cycle, [item.id])) { toast('再顺延积压就要超过 200 分钟了，先做掉几条', 'warn'); return; }
      const r = deferItem(cycle, item.id, D.todayKey());
      Nav.back(); renderView();
      toast('已顺延到 ' + D.mdCN(r.key) + (r.over ? '（那天会超一点）' : '，会排在当天最前面'), r.over ? 'warn' : '');
    });
    el.querySelector('[data-act="del"]').addEventListener('click', () => {
      confirmModal('删掉这条任务？', '删掉就直接没了，不进回收站，也找不回来。', '删除', '留着', () => {
        deleteItem(cycle, item.id); Nav.back(); renderView(); toast('已删除');
      });
    });
    const splitBtn = el.querySelector('[data-act="split"]');
    if (splitBtn) splitBtn.addEventListener('click', () => {
      if (st.adopted) { toast('步骤已经选定，不能再拆了'); return; }
      if (st.status === 'done') { toast('已完成的任务不用再拆了'); return; }
      if (SPLIT_BUSY[item.id]) return;
      if ((st.splitRounds || 0) >= 5) { toast('已经换过 5 个思路了，拆不动了——这个任务项本身就是合适的粒度'); return; }
      if (typeof aiStepsFor !== 'function') { toast('AI 没接上，暂时拆不了'); return; }
      const rounds = st.splitRounds || 0;
      const style = SPLIT_STYLES[rounds % SPLIT_STYLES.length];
      SPLIT_BUSY[item.id] = true;
      renderView();
      aiStepsFor(item, style, rounds, st.versions || []).then(ai => {
        SPLIT_BUSY[item.id] = false;
        if (!ai) {
          const cur0 = Nav.cur();
          if (cur0 && cur0.name === 'task' && cur0.params && cur0.params.id === item.id) { renderView(); toast('AI 没拆成功：' + (typeof aiFailShort === 'function' ? aiFailShort() : '网络或模型异常') + '，稍后再试'); }
          return;
        }
        const n = (st.versions ? st.versions.length : 0) + 1;
        st.versions = st.versions || [];
        st.versions.push({ n: n, style: style, steps: ai.steps, intro: ai.intro, at: new Date().toTimeString().slice(0, 5), ai: true });
        st.splitRounds = rounds + 1;
        if (!S.firstSplitAt) S.firstSplitAt = D.todayKey();
        saveState();
        const cur = Nav.cur();
        if (cur && cur.name === 'task' && cur.params && cur.params.id === item.id) {
          renderView();
          requestAnimationFrame(() => { const host = document.querySelector('.scroll'); if (host) host.scrollTop = host.scrollHeight; });
          toast('AI 拆了 ' + ai.steps.length + ' 个步骤', 'ok');
        }
      });
    });
    el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      const v = (st.versions || []).find(x => x.n === +b.dataset.pick);
      if (!v) return;
      confirmModal('采用这一版？', '选定后不可逆：本任务会换成这 ' + v.steps.length + ' 个步骤，其他拆解版本和聊天记录都会清空。', '确认替换', '再想想', () => {
        st.adopted = { n: v.n, style: v.style, steps: v.steps.slice(), at: v.at };
        st.steps = v.steps.slice(); st.stepsDone = {};
        st.status = 'todo'; delete st.deferDays;
        st.versions = [];   /* 其余版本 / 拆解聊天记录清空，只留阿拆那句 */
        st.splitChat = [];
        SPLIT_BUSY[item.id] = false;
        saveState(); renderView(); toast('任务点已拆成 ' + v.steps.length + ' 个步骤', 'ok');
      });
    }));
    el.querySelectorAll('[data-step]').forEach(n => n.addEventListener('click', () => {
      st.stepsDone = st.stepsDone || {};
      const i = +n.dataset.step;
      st.stepsDone[i] = !st.stepsDone[i];
      saveState();
      const allDone = st.steps.every((_, j) => st.stepsDone[j]);
      renderView();
      if (allDone) {
        setTimeout(() => confirmModal('三个步骤都做完了？', '要不要顺手把这条任务打卡掉。', '完成打卡', '待会儿', () => {
          completeItem(cycle, item.id); Nav.back(); renderView(); toast('完成 · ' + item.minutes + ' 分钟进账', 'ok');
        }), 240);
      }
    }));
  }
};

/* --------------------------------- 手账（手机端单页版） --------------------------------- */
/* 页序：封面 → 序 → 每天一页（按日期升序）；无内容的日子不建页；空手账至少 1 页 */
function dayBadgesOf(cyc, key, st) {
  const out = [];
  const done = st.list.filter(i => taskOf(i.id).status === 'done');
  let early = false, night = false;
  done.forEach(i => {
    const h = new Date(taskOf(i.id).doneAt || 0).getHours();
    if (h < 9) early = true;
    if (h >= 22) night = true;
  });
  const note = ((S.notes || {})[cyc.id] || {})[key] || {};
  const clean = st.total > 0 && st.done === st.total && !(cyc.deferFrom && cyc.deferFrom[key]) && !!note.settled;
  const segs = (S.focus || []).filter(f => f.cycleId === cyc.id && f.date === key)
    .reduce((a, f) => a + (f.phases || []).filter(p => p.type === 'focus').length, 0);
  const over = st.done > 0 && st.doneMin >= cyc.minutes * 1.2;
  /* 第一次组：当天点亮的都算 */
  const fd = (typeof firstBadgeDates === 'function') ? firstBadgeDates() : {};
  Object.keys(fd).forEach(n => { if (fd[n] === key) out.push(n); });
  if (early) out.push('早鸟');
  if (night) out.push('月亮知道');
  if (clean) out.push('一干二净');
  if (segs >= 2) out.push('心无旁骛');
  if (over) out.push('超额怪');
  return out;
}
function jrModel(cyc) {
  const days = [];
  const keys = {};
  Object.keys(cyc.schedule || {}).forEach(k => keys[k] = 1);
  Object.keys((S.notes || {})[cyc.id] || {}).forEach(k => keys[k] = 1);
  const endKey = cycleEndKey(cyc);
  const fd = (typeof firstBadgeDates === 'function') ? firstBadgeDates() : {};
  Object.keys(fd).forEach(n => { const bk = fd[n]; if (bk && bk >= cyc.start && bk <= endKey) keys[bk] = 1; });
  (S.focus || []).forEach(f => { if (f.cycleId === cyc.id && f.date >= cyc.start && f.date <= endKey) keys[f.date] = 1; });
  Object.keys(keys).sort().forEach(k => {
    const st = dayStats(cyc, k);
    const note = ((S.notes || {})[cyc.id] || {})[k] || {};
    const badges = dayBadgesOf(cyc, k, st);
    if (st.done > 0 || note.note || note.photos || badges.length) days.push({ key: k, st: st, note: note, badges: badges });
  });
  const pages = [{ type: 'cover' }, { type: 'pre' }];
  days.forEach(d => pages.push({ type: 'day', d: d }));
  return { days: days, pages: pages };
}
function coverIndexOf(cyc) {
  const n = (typeof COVERS !== 'undefined' && COVERS.length) || 0;
  if (!n) return 0;
  if (cyc && cyc.coverIdx != null) return ((cyc.coverIdx % n) + n) % n;
  let h = 0;
  const s = String((cyc && (cyc.id || cyc.name)) || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h % n;
}
function jrCoverHTML(cyc) {
  let coil = '';
  for (let i = 0; i < 13; i++) coil += '<i></i>';
  const hasCov = typeof COVERS !== 'undefined' && COVERS.length;
  const covIdx = coverIndexOf(cyc);
  return '<div class="jp-cover">' +
    '<div class="jp-coil">' + coil + '</div>' +
    '<div class="jp-polaroid">' +
      '<i class="jp-ptape l"></i><i class="jp-ptape r"></i>' +
      '<div class="jp-polaroid-img' + (hasCov ? ' has' : '') + '" data-jcover' + (hasCov ? ' title="点一下换一张封面"' : '') + '>' +
        (hasCov ? '<img src="' + COVERS[covIdx] + '" alt="封面">' : '') + '</div>' +
      '<div class="jp-polaroid-cap"><b>' + esc(cyc.name) + '</b><small>' + D.mdCN(cyc.start) + ' 开始</small></div>' +
    '</div>' +
    '<div class="jp-cover-foot"><span class="jp-tag">手账</span></div>' +
    '</div>';
}
function jrTrackHTML(cyc) {
  /* 只显示活跃日：那一天至少完成过任务才算一格 */
  let cells = '';
  const start = D.date(cyc.start);
  for (let i = 0; i < cyc.days; i++) {
    const k = D.key(D.addDays(start, i));
    const st = (cyc.schedule || {})[k] ? dayStats(cyc, k) : null;
    if (!st || !st.total || st.done === 0) continue;
    const goalMin = Math.max(1, Number(cyc.minutes) || Number(st.min) || 1);
    const r = st.doneMin / goalMin;
    const h = (r <= 0 ? '' : r < 0.5 ? 'h1' : r < 1 ? 'h2' : r <= 1.01 ? 'h3' : 'h4');
    cells += '<i class="tkc ' + h + (k === D.todayKey() ? ' today' : '') + '"></i>';
  }
  const n = (cells.match(/class="tkc /g) || []).length;
  return '<div class="jp-track"><span class="jp-lb">打卡足迹 · ' + (n ? n + ' 天' : '还没开始') + '</span>' +
    (n ? '<div class="tk-grid">' + cells + '</div>' : '') + '</div>';
}
function jrPreHTML(cyc) {
  const st = cycleDoneStats(cyc);
  const daysWalked = clamp(D.daysBetween(cyc.start, D.todayKey()) + 1, 1, cyc.days);
  const topics = (cyc.topics || []).length || new Set((cyc.items || []).map(i => i.topicId)).size;
  const params = [
    ['周期长度', cyc.days + ' 天'], ['起始日期', D.md(cyc.start) + ' 起'],
    ['预计每日投入', cyc.minutes + ' 分钟'], ['知识栈', (cyc.stacks || []).length + ' 个'],
    ['知识点', topics + ' 个'], ['任务项', (cyc.items || []).length + ' 项'],
    ['任务完成率', st.pct + '%'], ['已走天数', daysWalked + ' 天']
  ];
  return '<div class="jp-pre">' +
    '<i class="jp-tape"></i>' +
    '<div class="jp-stamp">序</div>' +
    '<div class="jp-params">' + params.map(x => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('') + '</div>' +
    '<div class="jp-say"><span>这一轮</span><b>' + esc(cyc.goal || cyc.name) + '</b></div>' +
    jrTrackHTML(cyc) +
    '<div class="jp-sign">— 阿拆 装订</div>' +
    '<div class="jp-pno">2</div></div>';
}
function jrDayHTML(cyc, d, idx) {
  const tasks = d.st.list.filter(i => taskOf(i.id).status === 'done');
  const stickers = (d.note && d.note.stickers) || [];
  const editable = cyc.status === 'active';
  const allDone = d.st.total && d.st.done >= d.st.total && !((cyc.deferFrom || {})[d.key]);
  return '<div class="jp-day">' +
    '<i class="jp-tape"></i>' +
    '<div class="jp-day-h"><b>' + D.mdCN(d.key) + '</b><span>' + D.weekCN(d.key) + '</span>' +
    '<em>第 ' + (D.daysBetween(cyc.start, d.key) + 1) + ' 天</em></div>' +
    (allDone ? '<i class="jp-done-stamp">今日清空</i>' : '') +
    '<div class="jp-note">' +
    '<span class="jp-lb">手记' + (editable ? '<i data-jnote="' + d.key + '">写一句</i>' : '') + '</span>' +
    '<div class="jp-note-t' + (d.note && d.note.note ? '' : ' empty') + '">' +
    (d.note && d.note.note ? esc(d.note.note) : '这天还没写手记。') + '</div></div>' +
    '<div class="jp-tasks"><span class="jp-lb">完成的任务项</span>' +
    (tasks.length ? tasks.map(i => '<div class="jp-task"><i class="ck2 done"></i><span>' + esc(i.title) + '</span><em>' + i.minutes + 'min</em></div>').join('')
      : '<div class="jp-task empty">这天没有勾选记录</div>') + '</div>' +
    (d.badges.length ? '<div class="jp-badges"><span class="jp-lb">今天的章</span>' +
      d.badges.map(b => '<i class="jp-badge" title="' + esc(b) + '">' + (typeof badgeSvg === 'function' && badgeSvg(b, true) ? badgeSvg(b, true) : '<b>' + esc(b) + '</b>') + '</i>').join('') + '</div>' : '') +
    (stickers.length
      ? '<div class="jp-stk-layer">' + stickers.map((s, i) =>
          '<i class="jp-stk' + (cyc.status === 'archived' ? ' ro' : '') + '" data-stk-i="' + i + '" data-stk-day="' + d.key + '"' +
          ' style="left:' + (s.x * 100).toFixed(2) + '%;top:' + (s.y * 100).toFixed(2) + '%;--r:' + (s.r || 0) + 'deg">' + s.e + '</i>').join('') + '</div>'
      : '') +
    '</div>';
}

SCREENS.journal = {
  render(params) {
    params = params || {};
    const cyc = getCycle(params.cycleId) || activeCycle();
    if (!cyc) return '<div class="view">' + STATUS_BAR + '<div class="scroll"><p class="empty-txt">还没有手账。</p></div><div class="homebar"></div></div>';
    const m = jrModel(cyc);
    const total = m.pages.length;
    let idx = params.page != null ? clamp(+params.page, 0, total - 1) : 0;
    if (params.date) {
      const di = m.days.findIndex(d => d.key === params.date);
      if (di >= 0) idx = di + 2;
    }
    const page = m.pages[idx];
    const body = page.type === 'cover' ? jrCoverHTML(cyc)
      : page.type === 'pre' ? jrPreHTML(cyc)
      : jrDayHTML(cyc, page.d, idx);
    const pct = total > 1 ? (idx / (total - 1) * 100) : 0;

    return '<div class="view">' + STATUS_BAR +
      '<div class="jr-root">' +
      navbar('手账 · ' + esc(cyc.name), '<b class="jr-more" data-act="jmenu">···</b>', true) +
      (cyc.status === 'archived' ? '' : '<div class="jr-hint">轻触拍立得可轮替图片，每日表情贴纸可拖动</div>') +
      '<div class="jr-stage">' +
      '<div class="jp-book' + (page.type === 'cover' ? ' is-cover' : '') + '" id="jpBook">' + body + '</div>' +
      '<div class="jr-foot">' +
      '<span class="' + (idx === 0 ? 'off' : '') + '" data-jflip="-1">‹</span>' +
      '<div class="jr-slider" id="jrSlider"><i class="jr-fill" style="width:' + pct + '%"></i>' +
      '<i class="jr-knob" style="left:' + pct + '%"></i><b class="jr-tip" id="jrTip">第 1 页</b></div>' +
      '<span class="' + (idx === total - 1 ? 'off' : '') + '" data-jflip="1">›</span>' +
      '</div>' +
      '<div class="jr-pnum" id="jrPnum">第 ' + (idx + 1) + ' / ' + total + ' 页</div>' +
      (cyc.status === 'active'
        ? '<div class="jr-acts"><button data-act="pause">暂停计划</button><button data-act="stop">终止计划</button></div>'
        : cyc.status === 'waiting'
          ? '<div class="jr-acts"><button data-act="resume">' + (cyc.paused ? '继续这个计划' : '开启这个计划') + '</button></div>'
          : '<div class="jr-acts"><button data-act="renew">续订计划</button></div>') +
      '</div>' +
      '</div>' +
      '<div class="homebar"></div></div>';
  },
  mount(el, params) {
    params = params || {};
    const cyc = getCycle(params.cycleId) || activeCycle();
    if (!cyc) return;
    const m = jrModel(cyc);
    const total = m.pages.length;
    let idx = params.page != null ? clamp(+params.page, 0, total - 1) : 0;
    if (params.date) {
      const di = m.days.findIndex(d => d.key === params.date);
      if (di >= 0) idx = di + 2;
    }
    const go = n2 => {
      if (n2 < 0 || n2 >= total) { toast(n2 < 0 ? '已经是封面了' : '这是最后一页'); return; }
      Nav.go('journal', { cycleId: cyc.id, page: n2 }, true);
    };
    el.querySelectorAll('[data-jflip]').forEach(n => n.addEventListener('click', () => go(idx + (+n.dataset.jflip))));
    el.querySelectorAll('[data-jpage]').forEach(n => n.addEventListener('click', () => go(+n.dataset.jpage)));
    /* 进度条：按/拖实时翻到对应页、悬停显示页码 */
    const slider = el.querySelector('#jrSlider');
    if (slider) {
      const tip = slider.querySelector('#jrTip');
      const pct0 = total > 1 ? idx / (total - 1) * 100 : 0;
      slider.addEventListener('pointerdown', e => {
        JR_DRAG = { total: total, page: idx };
        const o = jrSliderInfo(e.clientX, total);
        if (o) {
          jrPaintSlider(o.p, o.i);
          if (o.i !== idx) {
            JR_DRAG.page = o.i;
            Nav.go('journal', { cycleId: cyc.id, page: o.i }, true);
          }
        }
        e.preventDefault();
      });
      slider.addEventListener('pointermove', e => {
        if (JR_DRAG) return;
        const o = jrSliderInfo(e.clientX, total);
        if (!o || !tip) return;
        tip.textContent = '第 ' + (o.i + 1) + ' 页';
        tip.style.left = (o.p * 100) + '%';
        tip.classList.add('on');
      });
      slider.addEventListener('pointerleave', () => {
        if (JR_DRAG) return;
        const knob = slider.querySelector('.jr-knob'), fill = slider.querySelector('.jr-fill');
        if (knob) knob.style.left = pct0 + '%';
        if (fill) fill.style.width = pct0 + '%';
        if (tip) { tip.classList.remove('on'); tip.style.left = pct0 + '%'; tip.textContent = '第 ' + (idx + 1) + ' 页'; }
      });
    }
    el.querySelectorAll('[data-act="pause"]').forEach(n => n.addEventListener('click', () => {
      confirmModal('先暂停这个计划？', '暂停后这本书回到书架上层（待读）。已经做完的、还没做完的任务和所有参数都原样保留，等你想好了再设一个起始日接着排。', '暂停，回书架', '再想想', () => {
        pauseCycle(cyc);
        Nav.root('ledger');
        toast('已暂停 · 回书架上层，随时可以设起始日继续', 'ok');
      });
    }));
    el.querySelectorAll('[data-act="stop"]').forEach(n => n.addEventListener('click', () => openStop(cyc)));
    el.querySelectorAll('[data-act="resume"]').forEach(n => n.addEventListener('click', () => openStartWaiting(cyc)));
    el.querySelectorAll('[data-act="renew"]').forEach(n => n.addEventListener('click', () => {
      const pre = buildPrefillFromCycle(cyc);
      Nav.root('wizard');
      toast(pre.ok ? '已按上期完成率预填，改完启用就是续订' : '按新计划开始');
    }));
    el.querySelectorAll('[data-jnote]').forEach(n => n.addEventListener('click', () => openNoteSheet(n.dataset.jnote)));
    const more = el.querySelector('[data-act="jmenu"]');
    if (more) more.addEventListener('click', (ev) => { ev.stopPropagation(); openJrMenu(cyc, more, el); });
    fitJournalPage(el);

    /* 拍立得：轻触在固定封面图里轮换（不可上传） */
    const covEl = el.querySelector('[data-jcover]');
    if (covEl) covEl.addEventListener('click', () => {
      if (cyc.status === 'archived') { toast('已归档的手账是只读的'); return; }
      if (typeof COVERS === 'undefined' || !COVERS.length) return;
      cyc.coverIdx = (coverIndexOf(cyc) + 1) % COVERS.length;
      saveState(); renderView();
    });

    /* 贴纸：拖动并记住位置（归档只读） */
    el.querySelectorAll('.jp-stk').forEach(n => {
      let drag = false, sx = 0, sy = 0, ox = 0, oy = 0, nw = 0, nh = 0;
      const dayEl = n.closest('.jp-day');
      n.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (cyc.status === 'archived' || !dayEl) return;
        const pr = dayEl.getBoundingClientRect(), nr = n.getBoundingClientRect();
        drag = true; sx = e.clientX; sy = e.clientY;
        ox = nr.left - pr.left; oy = nr.top - pr.top; nw = nr.width; nh = nr.height;
        n.classList.add('drag');
        n.setPointerCapture && n.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      n.addEventListener('pointermove', e => {
        if (!drag || !dayEl) return;
        e.stopPropagation();
        const pr = dayEl.getBoundingClientRect();
        let x = ox + (e.clientX - sx), y = oy + (e.clientY - sy);
        x = clamp(x, 0, Math.max(0, pr.width - nw));
        y = clamp(y, 0, Math.max(0, pr.height - nh));
        n.style.left = (x / pr.width * 100).toFixed(2) + '%';
        n.style.top = (y / pr.height * 100).toFixed(2) + '%';
        n.__f = { x: x / pr.width, y: y / pr.height };
      });
      const end = e => {
        if (!drag) return;
        e.stopPropagation();
        drag = false; n.classList.remove('drag');
        if (n.__f) {
          const book = S.notes[cyc.id] && S.notes[cyc.id][n.dataset.stkDay];
          const arr = book && book.stickers;
          const idx = +n.dataset.stkI;
          if (arr && arr[idx]) { arr[idx].x = n.__f.x; arr[idx].y = n.__f.y; saveState(); }
        }
      };
      n.addEventListener('pointerup', end);
      n.addEventListener('pointercancel', end);
    });

    /* 左右滑动翻页 */
    const book = el.querySelector('#jpBook');
    if (book) {
      let sx = 0, sy = 0, down = false;
      book.addEventListener('pointerdown', e => { down = true; sx = e.clientX; sy = e.clientY; });
      book.addEventListener('pointerup', e => {
        if (!down) return; down = false;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) go(idx + (dx < 0 ? 1 : -1));
      });
      book.addEventListener('pointercancel', () => { down = false; });
    }
  }
};

/* 手账右上角「···」：原位弹出 周期报告 / 删除手账 */
function openJrMenu(cyc, anchor, root) {
  const view = root.querySelector('.view') || root;
  const oldW = view.querySelector('.jm-wrap'); if (oldW) oldW.remove();
  const wrap = document.createElement('div');
  wrap.className = 'jm-wrap';
  wrap.innerHTML = '<div class="jm-mask"></div>' +
    '<div class="jm-card">' +
      '<div class="jm-i" data-jm="report">周期报告</div>' +
      '<div class="jm-i danger" data-jm="del">删除手账</div>' +
    '</div>';
  view.appendChild(wrap);
  const card = wrap.querySelector('.jm-card');
  const close = () => wrap.remove();
  wrap.querySelector('.jm-mask').addEventListener('click', close);
  wrap.querySelector('[data-jm="report"]').addEventListener('click', () => { close(); openReport(cyc); });
  wrap.querySelector('[data-jm="del"]').addEventListener('click', () => {
    close();
    if (cyc.status !== 'archived') { toast('只有归档的手账才能删 · 先终止这个周期'); return; }
    confirmModal('删除这本手账？', '「' + esc(cyc.name) + '」会放进回收站，7 天内还能恢复。', '删除', '留着', () => {
      const res = deleteCycleToTrash(cyc.id);
      if (!res.ok) { toast(res.msg || '删不掉'); return; }
      Nav.root('ledger'); toast('已放进回收站，7 天内可恢复');
    });
  });
  /* 贴着「···」正下方、靠右 */
  const v = view.getBoundingClientRect(), b = anchor.getBoundingClientRect();
  card.style.top = Math.round(b.bottom - v.top + 6) + 'px';
  card.style.right = Math.max(10, Math.round(v.right - b.right - 4)) + 'px';
}

/* --------------------------------- 启动 ---------------------------------- */
/* 旧存档迁移：不同周期之间如果任务项 id 撞号（旧版 id 不含周期信息），把后撞的周期换成新 id 并清掉共用状态 */
function dedupeIdsAcrossCycles() {
  const all = (S.cycles || []).slice();
  (S.trash || []).forEach(t => { if (t && t.cycle) all.push(t.cycle); });
  const owner = {};
  let changed = false;
  all.forEach(cyc => {
    if (!cyc || !Array.isArray(cyc.items)) return;
    const map = {};
    cyc.items.forEach(it => {
      if (!it || !it.id) return;
      if (owner[it.id] && owner[it.id] !== cyc.id) {
        const oldId = it.id;
        const nid = uid('it');
        map[oldId] = nid;
        it.id = nid;
        if (S.ts) delete S.ts[nid];
      }
      owner[it.id] = cyc.id;
    });
    if (Object.keys(map).length) {
      Object.keys(cyc.schedule || {}).forEach(k => {
        cyc.schedule[k] = (cyc.schedule[k] || []).map(x => map[x] || x);
      });
      (S.focus || []).forEach(f => {
        if (f.cycleId !== cyc.id) return;
        if (f.taskIds) f.taskIds = f.taskIds.map(x => map[x] || x);
        if (f.doneTaskIds) f.doneTaskIds = f.doneTaskIds.map(x => map[x] || x);
        (f.phases || []).forEach(p => { if (p.taskId && map[p.taskId]) p.taskId = map[p.taskId]; });
      });
      changed = true;
    }
  });
  return changed;
}

function ensureStateShape() {
  if (!S || typeof S !== 'object') S = seedState();
  if (!Array.isArray(S.cycles)) S.cycles = [];
  if (!S.ts) S.ts = {};
  if (!S.notes) S.notes = {};
  if (!S.focus) S.focus = [];
  if (!S.trash) S.trash = [];
  S.trash = S.trash.filter(t => t && t.cycle);   /* 旧存档里存的是任务，直接丢弃 */
  if (!S.seenBadges) S.seenBadges = {};
  if (typeof dedupeIdsAcrossCycles === 'function') dedupeIdsAcrossCycles();
  S.cycles.forEach(c => {
    if (!c || typeof c !== 'object') return;
    if (!Array.isArray(c.items)) c.items = [];
    if (!c.schedule || typeof c.schedule !== 'object') c.schedule = {};
    if (!Array.isArray(c.topics)) c.topics = [];
    if (!Array.isArray(c.stacks)) c.stacks = [];
    if (!Array.isArray(c.restDays)) c.restDays = [6, 0];
    if (!c.status) c.status = 'waiting';
    if (!c.minutes) c.minutes = 120;
    if (!c.days) c.days = 30;
    if (!c.start) c.start = D.todayKey();
    if (!c.name) c.name = '未命名计划';
  });
}
function boot() {
  if (typeof loadDayOffset === 'function') loadDayOffset();
  S = loadState();
  ensureStateShape();
  if (typeof ensureBookLook === 'function' && ensureBookLook(S)) saveState();
  /* 旧版本存档兼容：补齐字段 */
  if (!S.focus) S.focus = [];
  if (!S.notes) S.notes = {};
  if (!S.trash) S.trash = [];
  if (!S.seenBadges) S.seenBadges = {};
  if (!S.ts) S.ts = {};
  if (S.activeId) {
    const ac = getCycle(S.activeId);
    if (!ac || ac.status !== 'active') {
      const any = (S.cycles || []).find(c => c.status === 'active');
      S.activeId = any ? any.id : null;
    }
  }
  UI.date = D.todayKey();
  if (typeof syncCycleStatus === 'function') syncCycleStatus();
  let moved = 0;
  activeCycles().forEach(c => { moved += normalizeOverdue(c); });
  /* 到期周期：自动生成报告并归档（PRD：到达期限日自动生成） */
  const finished = [];
  activeCycles().forEach(c => { if (D.todayKey() > cycleEndKey(c)) { finishCycle(c, true); finished.push(c.name); } });
  if (moved || finished.length) saveState();
  if (finished.length) setTimeout(() => toast('「' + finished[0] + '」到期了，报告已生成并归档', 'ok'), 900);
  if (typeof purgeExpiredTrash === 'function') purgeExpiredTrash();
  WIZ.reset();
  renderSide();
  if (!STORAGE_OK) {
    const foot = document.querySelector('.side .foot');
    if (foot) foot.innerHTML = '注意：浏览器对本地文件（file://）禁用了 localStorage，这一次的操作可以完整体验，但刷新后会回到初始演示状态。把文件放进任意本地服务器再打开即可持久保存。';
  }
  if (!applyHash()) Nav.root('checkin');
  resumeFocusIfAny();
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const l = document.getElementById('layer'); if (l) l.innerHTML = ''; } });
  if (typeof primeSeenBadges === 'function') primeSeenBadges();
  if (typeof bindTestBar === 'function') bindTestBar();
  const resetBtn = document.getElementById('resetDemo');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    confirmModal('清空所有数据？', '会清掉所有计划、手账、徽章记录和设置，回到第一次打开的状态。', '清空', '再想想', () => {
      resetDemo();
      closeAllLayers();
      LAST_ROUTE = '';
      Nav.stack = [{ name: 'checkin', params: {} }];
      renderView();
      if (typeof paintSimDate === 'function') paintSimDate();
      toast('已清空，回到第一次打开的状态', 'ok');
    });
  });
  if (typeof aiProbe === 'function') aiProbe();
}

boot();


/* 深链：#progress / #ledger / #chat / #wizard/3 / #task / #journal / #settle */
function applyHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (!h) return false;
  const parts = h.split('/');
  const name = parts[0], arg = parts[1];
  if (name === 'wizard') {
    Nav.stack = [{ name: 'wizard', params: {} }];
    WIZ.gotoStep(arg ? +arg : 1);
    return true;
  }
  if (TABS.indexOf(name) >= 0) { Nav.root(name); return true; }
  if (name === 'settle') { Nav.root('checkin', { settle: true }); return true; }
  if (name === 'task') { Nav.go('task', {}); return true; }
  if (name === 'journal') {
    const c = activeCycle() || (S.cycles || [])[0];
    if (!c) return false;
    const pages = journalPages(c);
    Nav.go('journal', { cycleId: c.id, date: pages.length ? pages[0].key : D.todayKey() });
    return true;
  }
  return false;
}

/* 手账页自适应：超出 16K 页面就整体缩小，保证一页完整显示 */
function fitJournalPage(root) {
  const book = root.querySelector('#jpBook');
  if (!book) return;
  const page = book.querySelector('.jp-cover, .jp-pre, .jp-day');
  if (!page) return;
  page.style.zoom = '';
  for (let i = 0; i < 5; i++) {
    const over = book.scrollHeight - book.clientHeight;
    if (over <= 1) break;
    const cur = parseFloat(page.style.zoom) || 1;
    const next = Math.max(0.62, cur * (book.clientHeight / book.scrollHeight) * 0.996);
    page.style.zoom = next.toFixed(4);
    if (next <= 0.62) break;
  }
}

/* ---------- 测试用：推进下一日 ---------- */
function paintSimDate() {
  const el = document.getElementById('simDate');
  if (el) el.textContent = D.todayKey();
}
function advanceDay(n) {
  DAY_OFFSET += (n == null ? 1 : n);
  if (STORAGE_OK) saveDayOffset();
  UI.date = D.todayKey();
  let moved = 0;
  activeCycles().forEach(c => { moved += normalizeOverdue(c); });
  (S.cycles || []).slice().forEach(c => {
    if (c.status === 'active' && D.todayKey() > cycleEndKey(c)) finishCycle(c, true);
  });
  syncCycleStatus();
  saveState();
  paintSimDate();
  renderView();
  toast('已推进到 ' + D.todayKey(), 'ok');
}
function bindTestBar() {
  paintSimDate();
  const nb = document.getElementById('nextDay');
  if (nb) nb.addEventListener('click', () => advanceDay(1));
  const rb = document.getElementById('realDay');
  if (rb) rb.addEventListener('click', () => { DAY_OFFSET = 0; if (STORAGE_OK) saveDayOffset(); advanceDay(0); });
}
