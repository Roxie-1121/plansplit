const C = require('../../utils/core');

/* 目标地图：知识点 → 知识栈 → 目标（H5 同层级/同点亮口径） */
function labelLines(label, width, fontSize) {
  const chars = Array.from(String(label || ''));
  const maxW = Math.max(48, width - 16);
  let lines = 1, used = 0;
  chars.forEach(ch => {
    const w = ch.charCodeAt(0) > 255 ? fontSize * 1.02 : fontSize * 0.58;
    if (used > 0 && used + w > maxW) { lines++; used = w; } else used += w;
  });
  return lines;
}
function nodeHeight(label, width, tier) {
  const fontSize = tier === 0 ? 22 : 23;
  const lines = labelLines(label, width, fontSize);
  const base = tier === 0 ? 76 : 68;
  return Math.max(base, lines * (fontSize * 1.36) + 24);
}
function cleanKpLabel(raw, goal, stack, planName) {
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
function buildMap(cyc) {
  const items = (cyc.items || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
  if (!items.length) return null;
  const kpMap = {}, kpList = [];
  items.forEach((it, idx) => {
    const stack = it.stack || '知识栈';
    const topic = it.topic || '知识点';
    const kpId = stack + '|' + (it.topicId || topic);
    let kp = kpMap[kpId];
    if (!kp) {
      kp = {
        id: 'kp_' + kpId, label: cleanKpLabel(topic, cyc.goal || cyc.name, stack, cyc.name), tier: 0, children: [], done: false, order: idx,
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
  kpList.forEach(kp => {
    let done = kp.items.length > 0;
    kp.items.forEach(it => { if (C.taskOf(it.id).status !== 'done') done = false; });
    kp.done = done;
    delete kp.items;
  });
  const stacks = {}, stackList = [];
  kpList.forEach(kp => {
    let st = stacks[kp.stack];
    if (!st) {
      st = { id: 'st_' + kp.stack, label: kp.stack, tier: 1, children: [], done: false, order: kp.order, stackIndex: kp.stackIndex };
      stacks[kp.stack] = st; stackList.push(st);
    }
    st.children.push(kp);
    if (kp.order < st.order) st.order = kp.order;
    if (kp.stackIndex < st.stackIndex) st.stackIndex = kp.stackIndex;
  });
  stackList.sort((x, y) => x.stackIndex - y.stackIndex || x.order - y.order);
  stackList.forEach(st => {
    st.children.sort((x, y) => x.kpOrder - y.kpOrder || x.order - y.order);
    st.done = st.children.length > 0 && st.children.every(c => c.done);
  });
  const leaves = [];
  stackList.forEach(st => st.children.forEach(kp => leaves.push(kp)));
  const root = {
    id: 'goal', label: cyc.goal || cyc.name || '目标', tier: 2, children: stackList,
    done: stackList.length > 0 && stackList.every(st => st.done)
  };
  return { root: root, leaves: leaves, stacks: stackList, total: leaves.length, lit: leaves.filter(l => l.done).length };
}
function layoutMap(data) {
  const widths = [250, 176, 160];
  const gapX = 36, gapY = 20, padX = 16, padY = 16;
  const cols = [];
  let x = padX;
  for (let t = 0; t < 3; t++) { cols.push(x); x += widths[t] + (t < 2 ? gapX : 0); }
  let y = padY;
  data.leaves.forEach(l => {
    l.x = cols[0]; l.w = widths[0]; l.h = nodeHeight(l.label, widths[0], 0); l.top = y; l.cy = y + l.h / 2;
    y += l.h + gapY;
  });
  function place(node) {
    node.children.forEach(place);
    if (node.children.length) {
      let sum = 0; node.children.forEach(c => { sum += c.cy; });
      node.cy = sum / node.children.length;
    }
    node.x = cols[node.tier]; node.w = widths[node.tier]; node.h = nodeHeight(node.label, node.w, node.tier);
    node.top = node.cy - node.h / 2;
  }
  place(data.root);
  let maxBottom = 0;
  (function scan(node) {
    if (node.children && node.children.length) node.children.forEach(scan);
    if (node.top + node.h > maxBottom) maxBottom = node.top + node.h;
  })(data.root);
  data.geom = { cols: cols, widths: widths, canvasW: cols[2] + widths[2] + padX, canvasH: Math.ceil(maxBottom + padY + 8) };
}
function buildView(cyc) {
  const data = buildMap(cyc);
  if (!data) return { hasTree: false, lit: 0, total: 0, nodes: [], links: [], heads: [], canvasW: 690, canvasH: 0 };
  layoutMap(data);
  const geo = data.geom;
  const nodes = [];
  const links = [];
  let seq = 0;
  (function walk(node) {
    nodes.push({ id: node.id, label: node.label, tier: node.tier, done: node.done, left: +node.x.toFixed(1), top: +node.top.toFixed(1), width: +node.w.toFixed(1), height: +node.h.toFixed(1) });
    node.children.forEach(child => {
      const x1 = child.x + child.w, y1 = child.cy, x2 = node.x, y2 = node.cy;
      const mid = (x1 + x2) / 2;
      const parts = 6;
      let px = x1, py = y1;
      for (let k = 1; k <= parts; k++) {
        const t = k / parts, mt = 1 - t;
        const x = mt * mt * mt * x1 + 3 * mt * mt * t * mid + 3 * mt * t * t * mid + t * t * t * x2;
        const y = mt * mt * mt * y1 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y2;
        const dx = x - px, dy = y - py;
        links.push({
          id: 'l' + (seq++), left: +px.toFixed(1), top: +(py - 1).toFixed(1),
          width: +Math.sqrt(dx * dx + dy * dy).toFixed(1), height: 2,
          deg: +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1), lit: !!node.done
        });
        px = x; py = y;
      }
      walk(child);
    });
  })(data.root);
  const labels = ['知识点', '知识栈', '目标'];
  const heads = labels.map((label, i) => ({ label: label, left: geo.cols[i], width: geo.widths[i] }));
  return { hasTree: true, lit: data.lit, total: data.total, nodes: nodes, links: links, heads: heads, canvasW: geo.canvasW, canvasH: geo.canvasH };
}

Page({
  data: {
    statusBar: 20, navRight: 12,
    hasTree: false, lit: 0, total: 0,
    nodes: [], links: [], heads: [], canvasW: 690, canvasH: 0,
    emptyTitle: '没有目标可以画', emptyDesc: '计划里还没有知识点。'
  },
  onLoad(options) {
    this._cid = options && options.cycleId ? decodeURIComponent(options.cycleId) : '';
    let statusBar = 20, navRight = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBar = info.statusBarHeight || 20;
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb) navRight = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    this.setData({ statusBar: statusBar, navRight: navRight });
  },
  onShow() { this.refresh(); },
  refresh() {
    const app = getApp();
    const done = () => { try { this.build(); } catch (e) { console.warn('[target-map]', e); } };
    if (app && app.ready && app.ready.then) app.ready.then(done).catch(done);
    else done();
  },
  build() {
    const cyc = (this._cid && C.getCycle(this._cid)) || C.activeCycle();
    if (!cyc) {
      this.setData({ hasTree: false, lit: 0, total: 0, nodes: [], links: [], heads: [], emptyTitle: '没有目标可以画', emptyDesc: '当前没有进行中的计划。' });
      return;
    }
    const view = buildView(cyc);
    view.emptyTitle = '没有目标可以画';
    view.emptyDesc = '计划里还没有知识点。';
    this.setData(view);
  },
  onBack() {
    wx.navigateBack({ delta: 1, fail: () => { wx.reLaunch({ url: '/pages/progress/progress' }); } });
  }
});
