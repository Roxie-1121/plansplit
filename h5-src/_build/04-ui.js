/* ==========================================================================
   视图层：公共片段 / 路由 / 弹层 / toast
   ========================================================================== */
const AVA = '%%AVATAR%%';

const ICON = {
  back: '<svg width="17" height="17" viewBox="0 0 17 17" fill="none"><path d="M10.5 3.5L6 8.5L10.5 13.5" stroke="#1B1D21" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trash: '<svg width="17" height="17" viewBox="0 0 17 17" fill="none"><path d="M3 4.5h11M6.5 4.5V3a1 1 0 011-1h2a1 1 0 011 1v1.5M4.5 4.5l.7 9a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 14 14" fill="none"><path d="M2.5 7.5L5.5 10.5L11.5 3.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  send: '<svg width="17" height="17" viewBox="0 0 17 17" fill="none"><path d="M8.5 13.5V4M4.5 8L8.5 4L12.5 8" stroke="#FFF9F2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tabCheck: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="4" stroke="currentColor" stroke-width="1.6"/><path d="M7 10.5L9 12.5L13 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tabProg: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3.5 16.5V9M10 16.5V4M16.5 16.5V7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  tabBook: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 6.5C4 5 5.5 3.5 7.5 3.5H14a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V6.5z" stroke="currentColor" stroke-width="1.6"/><path d="M7 3.5v13" stroke="currentColor" stroke-width="1.6"/></svg>',
  tabNew: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.6"/><path d="M10 6.5V13.5M6.5 10H13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  timer: '<svg width="17" height="17" viewBox="0 0 17 17" fill="none"><circle cx="8.5" cy="9" r="5.8" stroke="currentColor" stroke-width="1.4"/><path d="M8.5 6v3.1l2 1.2M6.6 2.2h3.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  note: '<svg width="17" height="17" viewBox="0 0 17 17" fill="none"><path d="M4.2 2.6h8.6a1.4 1.4 0 011.4 1.4v9a1.4 1.4 0 01-1.4 1.4H5.6L2.8 12V4a1.4 1.4 0 011.4-1.4z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.6 6.2h5.8M5.6 9h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
};

/* H5 在手机浏览器里查看：不再绘制多余的模拟 iOS 状态栏（真实状态栏由系统提供） */
const STATUS_BAR = '';

/* 阿拆的表情：同句同日稳定，约一半保持平静，其余在眯眼笑 / 闭眼犯困 / 平眯眼冥想里随机 */
const AVA_MOODS = ['happy', 'sleepy', 'zen'];
function pickMood(seedText) {
  const s = String(seedText || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  const day = (typeof D !== 'undefined' && D.todayKey) ? D.todayKey() : '';
  let dh = 0;
  for (let i = 0; i < day.length; i++) dh = (dh * 7 + day.charCodeAt(i)) % 9973;
  const combo = (h + dh) % 10;
  if (combo < 5) return '';
  return AVA_MOODS[(combo - 5) % AVA_MOODS.length];
}
function avatar(size, cls, mood) {
  const src = (mood && typeof AVA_VARIANTS !== 'undefined' && AVA_VARIANTS[mood]) ? AVA_VARIANTS[mood] : AVA;
  return '<div class="ava' + (cls ? ' ' + cls : '') + (mood ? ' m-' + mood : '') + '" style="width:' + size + 'px;height:' + size + 'px"><img src="' + src + '" alt="阿拆"></div>';
}

function tabbar(active) {
  const t = (name, icon, label) =>
    '<div class="t' + (active === name ? ' on' : '') + '" data-go="' + name + '">' + icon + label + '</div>';
  return '<div class="tabbar">' +
    t('checkin', ICON.tabCheck, '打卡') +
    t('progress', ICON.tabProg, '进度') +
    '<div class="az' + (active === 'chat' ? ' on' : '') + '" data-go="chat" title="问问阿拆">' +
    (typeof CHAT_UNREAD !== 'undefined' && CHAT_UNREAD ? '<span class="dot2"></span>' : '') +
    '<span class="azava"><img src="' + AVA + '" alt="问问阿拆"></span></div>' +
    t('ledger', ICON.tabBook, '书架') +
    t('wizard', ICON.tabNew, '新建') +
    '</div>';
}

function navbar(title, right, back) {
  return '<div class="navbar">' +
    (back === false ? '<div style="width:38px"></div>' : '<div class="back" data-act="back">' + ICON.back + '</div>') +
    '<div class="nt">' + title + '</div>' +
    '<div class="stepno">' + (right || '') + '</div>' +
    '</div>';
}

/* ---------------- toast ---------------- */
let toastTimer = null;
function toast(msg, kind) {
  const box = document.getElementById('toastBox');
  if (!box) return;
  box.innerHTML = '<div class="toast' + (kind === 'ok' ? ' ok' : kind === 'warn' ? ' warn' : '') + '">' + msg + '</div>';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.innerHTML = ''; }, 2400);
}

/* 输入超限的小提示（底部 toast，节流到 0.9s 防连发） */
let __limitToastAt = 0;
function limitToast(max) {
  const now = Date.now();
  if (now - __limitToastAt < 900) return;
  __limitToastAt = now;
  toast('最大范围 ' + max + ' 字');
}

/* ---------------- 弹层 ---------------- */
function openLayer(html, opts) {
  opts = opts || {};
  const layer = document.getElementById('layer');
  const wrap = document.createElement('div');
  wrap.className = 'overlay' + (opts.bottom ? ' bottom' : '');
  wrap.innerHTML = html;
  layer.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('on'));
  wrap.addEventListener('click', e => {
    if (e.target === wrap && opts.dismissable !== false) closeLayer(wrap);
  });
  wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeLayer(wrap)));
  if (opts.bottom) bindSheetDrag(wrap, closeLayer.bind(null, wrap));
  if (opts.onMount) opts.onMount(wrap);
  return wrap;
}
function closeLayer(wrap) {
  if (!wrap || !wrap.parentNode) return;
  wrap.classList.remove('on');
  setTimeout(() => { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 180);
}
function closeAllLayers() { document.getElementById('layer').innerHTML = ''; }

function confirmModal(title, desc, okText, cancelText, onOk) {
  const wrap = openLayer(
    '<div class="modal"><b>' + title + '</b><p>' + desc + '</p>' +
    '<div class="mrow"><button class="mb ghost" data-close>' + (cancelText || '再想想') + '</button>' +
    '<button class="mb" data-ok>' + (okText || '确认') + '</button></div></div>');
  wrap.querySelector('[data-ok]').addEventListener('click', () => { closeLayer(wrap); onOk && onOk(); });
}

/* ---------------- 路由 ---------------- */
const Nav = {
  stack: [],
  go(name, params, replace) {
    params = params || {};
    if (replace) this.stack[this.stack.length - 1] = { name: name, params: params };
    else this.stack.push({ name: name, params: params });
    renderView();
  },
  root(name, params) { this.stack = [{ name: name, params: params || {} }]; renderView(); },
  back() {
    if (this.stack.length > 1) { this.stack.pop(); renderView(); }
  },
  cur() { return this.stack[this.stack.length - 1]; }
};

const TABS = ['checkin', 'progress', 'ledger', 'chat'];

let LAST_ROUTE = '';
function renderView() {
  if (typeof syncCycleStatus === 'function') syncCycleStatus();
  const cur = Nav.cur();
  const screen = SCREENS[cur.name];
  const routeKey = cur.name + '|' + JSON.stringify(cur.params || {}) + (cur.name === 'wizard' && typeof WIZ !== 'undefined' ? '|' + WIZ.step : '');
  const oldSc = document.querySelector('#stack .view .scroll');
  const keepScroll = (routeKey === LAST_ROUTE && oldSc) ? oldSc.scrollTop : 0;
  const host = document.getElementById('stack');
  if (!screen) { host.innerHTML = '<div class="view"><div class="scroll"><p style="padding:40px">未找到页面：' + cur.name + '</p></div></div>'; return; }
  let html;
  try { html = screen.render(cur.params || {}); }
  catch (err) {
    console.error(err);
    html = '<div class="view"><div class="scroll"><div class="empty"><div class="empty-ic">!</div><b>这一页渲染出错了</b><p>' +
      String(err && err.message || err).replace(/</g, '&lt;') + '</p><button class="btn-full" data-go="checkin" style="margin-top:16px">回打卡页</button></div></div></div>';
  }
  const el = document.createElement('div');
  el.className = 'view';
  el.innerHTML = html;
  host.innerHTML = '';
  host.appendChild(el);
  el.classList.add('enter');
  requestAnimationFrame(() => el.classList.remove('enter'));
  closeAllLayers();
  if (screen.mount) screen.mount(el, cur.params || {});
  bindChrome(el);
  const idx = document.querySelectorAll('.sidx-item');
  idx.forEach(n => {
    const p = JSON.parse(n.dataset.params || '{}');
    let on = n.dataset.screen === cur.name;
    if (on && Object.keys(p).length) {
      if (p.step != null) on = (typeof WIZ !== 'undefined' && WIZ.step === p.step);
      else on = false;
    }
    n.classList.toggle('on', on);
  });
  const sc = el.querySelector('.scroll');
  if (sc) sc.scrollTop = keepScroll;
  if (typeof tourTick === 'function') tourTick();
  /* 有引导在显示时不要抢回顶部（引导会把目标滚进视野） */
  if (sc) requestAnimationFrame(() => { if (!(typeof COACH !== 'undefined' && COACH)) sc.scrollTop = keepScroll; });
  LAST_ROUTE = routeKey;
  if (typeof scanBadges === 'function') scanBadges();
}

function bindChrome(el) {
  el.querySelectorAll('[data-wait]').forEach(n => n.addEventListener('click', () => {
    const c = getCycle(n.dataset.wait);
    if (c) openStartWaiting(c);
  }));
  el.querySelectorAll('[data-go]').forEach(n => {
    n.addEventListener('click', e => {
      e.preventDefault();
      const target = n.dataset.go;
      if (TABS.indexOf(target) >= 0) Nav.root(target);
      else Nav.go(target, n.dataset.params ? JSON.parse(n.dataset.params) : {});
    });
  });
  el.querySelectorAll('[data-act="back"]').forEach(n => n.addEventListener('click', () => Nav.back()));
}

/* ---------------- 侧栏：11 屏索引 ---------------- */
const SCREEN_INDEX = [
  { n: '01', name: '打卡', screen: 'checkin', desc: '计划 Tab · 勾选即完成 · 顺延 · 结算' },
  { n: '02', name: '学习进度', screen: 'progress', desc: '电池条 · 引线饼图 · 热力 · 手账' },
  { n: '03', name: '周期书架', screen: 'ledger', desc: '双层书架 · 徽章墙 · 回收站' },
  { n: '04', name: '问问阿拆', screen: 'chat', desc: '对话框 · 快捷提问 · 帮你挪任务' },
  { n: '05', name: '任务详情', screen: 'task', desc: '三个操作 · 对话式再拆解' },
  { n: '06', name: '今日结算', screen: 'checkin', desc: '点结算条 / 全部完成后弹出', params: { settle: true } },
  { n: '07', name: '向导 · 选栈', screen: 'wizard', desc: '第 1 步 · 对话式选知识栈', params: { step: 1 } },
  { n: '08', name: '向导 · 参数', screen: 'wizard', desc: '第 2 步 · 四项必填 + 水平预告', params: { step: 2 } },
  { n: '09', name: '向导 · 拆解', screen: 'wizard', desc: '第 3 步 · 三层拆解 + 装填校准', params: { step: 3 } },
  { n: '10', name: '向导 · 预览', screen: 'wizard', desc: '第 4 步 · 月历拖拽 + 明细弹窗', params: { step: 4 } },
  { n: '11', name: '手账 · 翻书', screen: 'journal', desc: '时间轴 · 线圈本内页' }
];

function renderSide() {
  const host = document.getElementById('sideList');
  if (!host) return;
  host.innerHTML = SCREEN_INDEX.map(s =>
    '<button class="sidx-item" data-screen="' + s.screen + '" data-params=\'' + JSON.stringify(s.params || {}) + '\'>' +
    '<i>' + s.n + '</i><span><b>' + s.name + '</b><small>' + s.desc + '</small></span></button>'
  ).join('');
  host.querySelectorAll('.sidx-item').forEach(b => b.addEventListener('click', () => {
    const name = b.dataset.screen;
    const params = JSON.parse(b.dataset.params || '{}');
    const go = () => {
      if (TABS.indexOf(name) >= 0) Nav.root(name, params);
      else Nav.go(name, params);
      if (name === 'wizard' && params.step) WIZ.gotoStep(params.step);
    };
    if (Nav.cur().name === 'wizard' && name !== 'wizard') { confirmExitWizard(go); return; }
    go();
  }));
}

/* 底部弹层：从顶部把卡片往下拖即可关闭 */
function bindSheetDrag(wrap, done) {
  const sheet = wrap.querySelector('.sheet');
  if (!sheet) return;
  let dragging = false, startY = 0, dy = 0;
  sheet.addEventListener('pointerdown', e => {
    if (e.target.closest('input,textarea,button,label,.chips-line,.fli,.flist,.wlist,.dchips')) return;
    const top = sheet.getBoundingClientRect().top;
    if (e.clientY - top > 64) return;            // 只在页头那一带拖
    if (sheet.scrollTop > 0) return;
    dragging = true; startY = e.clientY; dy = 0;
    sheet.style.transition = 'none';
    sheet.setPointerCapture && sheet.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener('pointermove', e => {
    if (!dragging) return;
    dy = Math.max(0, e.clientY - startY);
    sheet.style.transform = 'translateY(' + dy + 'px)';
  });
  const finish = () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = 'transform .22s ease';
    if (dy > 88) { sheet.style.transform = 'translateY(110%)'; setTimeout(done, 180); }
    else { sheet.style.transform = ''; setTimeout(() => { sheet.style.transition = ''; }, 240); }
    dy = 0;
  };
  sheet.addEventListener('pointerup', finish);
  sheet.addEventListener('pointercancel', finish);
}
