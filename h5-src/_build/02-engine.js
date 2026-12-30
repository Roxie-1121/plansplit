/* ==========================================================================
   引擎层：日期工具 / 内容生成 / 分钟整形 / 贪心装填 / 双向校准
   口径依据《新建学习计划模块-流程拆解与引擎规则说明》V1.6 第五、六章
   ========================================================================== */
let DAY_OFFSET = 0;   /* 测试用：把"今天"往后推几天 */
const D = {
  pad(n) { return n < 10 ? '0' + n : '' + n; },
  key(d) { return d.getFullYear() + '-' + D.pad(d.getMonth() + 1) + '-' + D.pad(d.getDate()); },
  date(k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); },
  addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; },
  sod(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); },
  today() {
    const now = new Date();
    if (DAY_OFFSET) now.setDate(now.getDate() + DAY_OFFSET);
    return D.sod(now);
  },
  todayKey() { return D.key(D.today()); },
  md(k) { const d = D.date(k); return (d.getMonth() + 1) + '.' + d.getDate(); },
  mdCN(k) { const d = D.date(k); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; },
  weekCN(k) { return ['周日','周一','周二','周三','周四','周五','周六'][D.date(k).getDay()]; },
  daysBetween(a, b) { return Math.round((D.date(b) - D.date(a)) / 86400000); }
};

let _seq = 0;
function uid(p) { _seq += 1; return (p || 'id') + '_' + Date.now().toString(36) + '_' + _seq.toString(36); }
function rnd(seed) { // 确定性伪随机，保证同参数下次打开内容一致
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
function hashStr(str) { let h = 0; for (let i = 0; i < str.length; i++) { h = (h * 31 + str.charCodeAt(i)) | 0; } return Math.abs(h) + 7; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ---------- 模板解析 ---------- */
function resolveTemplate(goal, fallbackKey) {
  if (fallbackKey && LIB[fallbackKey]) return fallbackKey;
  for (const g of GOAL_HINTS) { if (g.re.test(goal || '')) return g.key; }
  return null;
}
function goalNoun(goal) {
  let g = (goal || '').replace(/[，。！？,.!?]/g, '').trim();
  g = g.replace(/^(我想|我要|想|要|准备|打算|计划|学会|学好|入门|搞定|了解一下)/, '');
  g = g.replace(/^(三个月|两个月|一个月|四个月|半年|一年|两个月内|三个月内)/, '');
  g = g.replace(/(三个月|两个月|一个月|四个月|半年|一年)内?$/, '');
  g = g.replace(/^(入门|基础|学习|学好)/, '');
  return (g || '新的技能').slice(0, 10);
}
/* 未命中模板时，构造一个通用能力模型 */
function genericLibrary(goal) {
  const n = goalNoun(goal);
  const T = [
    { name: '基本概念与定义', points: [n + '的基本概念', n + '的常用术语', n + '的标准流程', n + '的评价标准', n + '的常见误区'] },
    { name: '常用工具与材料', points: ['做' + n + '要用的工具', '工具怎么选', '材料清单', '预算怎么定', '工具怎么保养'] },
    { name: '分步做法', points: [n + '的第一个最小动作', n + '的基本功练习', n + '的分步做法', n + '的节奏控制', n + '的常见错误修正'] },
    { name: '练习与纠错', points: ['每天十分钟的练习', '把练错的记下来', '自己出三道检查题', '找一个人给反馈', '重复练最容易错的那一步'] },
    { name: '复盘与自测', points: ['完整做一次' + n, '把' + n + '做给内行看', '复盘记录一次' + n, n + '的自我检查清单', '给自己做一次' + n + '考核'] }
  ];
  return {
    label: n, goal: goal, levels: GENERIC_LEVELS,
    stacks: [
      { name: '概念与术语', weight: 20, color: 'blue', topics: [
        { name: '基本概念', points: [T[0].points[0], T[0].points[1], T[0].points[4]] },
        { name: '流程与标准', points: [T[0].points[2], T[0].points[3], '把这套标准用自己的话写下来'] }
      ]},
      { name: '工具与材料', weight: 20, color: 'orange', topics: [
        { name: '常用工具', points: [T[1].points[0], T[1].points[1], '试一次不同工具的效果'] },
        { name: '材料与预算', points: [T[1].points[2], T[1].points[3], T[1].points[4]] }
      ]},
      { name: '方法与流程', weight: 20, color: 'sage', topics: [
        { name: '分步做法', points: [T[2].points[0], T[2].points[1], T[2].points[2]] },
        { name: '节奏与纠错', points: [T[2].points[3], T[2].points[4], '把最容易错的一步单独练五遍'] }
      ]},
      { name: '练习与纠错', weight: 20, color: 'gold', topics: [
        { name: '每日练习', points: [T[3].points[0], T[3].points[2], T[3].points[4]] },
        { name: '反馈与修正', points: [T[3].points[1], T[3].points[3], '把最近一次错误改成对的做法'] }
      ]},
      { name: '复盘与自测', weight: 20, color: 'clay', topics: [
        { name: '自我检查', points: [T[4].points[3], T[4].points[4], '列出三条自查问题'] },
        { name: '复盘记录', points: [T[4].points[0], T[4].points[1], T[4].points[2]] }
      ]}
    ]
  };
}
function libFor(templateKey, goal) { return LIB[templateKey] || genericLibrary(goal); }

/* 候选知识栈（第 1 步）：模板 → 若干栈级候选 */
function candidateStacks(templateKey, goal) {
  const lib = libFor(templateKey, goal);
  return lib.stacks.map((s, i) => ({
    id: 'cand_' + i,
    name: s.name,
    weight: s.weight,
    color: s.color,
    stackIndex: i,
    templateKey: templateKey || '__generic__',
    topics: s.topics.map(t => t.name)
  }));
}

/* ---------- 任务项值域 ---------- */
function taskCap(dailyMinutes) {
  // n<=45 → 5~n±3；n>45 → 5~45±3
  const base = dailyMinutes <= 45 ? dailyMinutes : 45;
  return clamp(base + 3, 8, 48);
}
function depthOfPoint(index) { return index < 3 ? 0 : (index < 5 ? 1 : 2); }

/* ---------- 内容生成（AI 语义层的本地替身） ---------- */
function buildContent(cfg) {
  // cfg: { selected:[{name,weight,templateKey,stackIndex}], goal, dailyMinutes, target, depth }
  const capMax = taskCap(cfg.dailyMinutes);
  const depthLimit = clamp(cfg.depth == null ? 2 : cfg.depth, 0, 2);
  const rand = rnd(hashStr(cfg.goal + '_' + cfg.target + '_' + cfg.selected.map(s => s.name).join('')));
  const out = [];
  let order = 0;
  const runTag = (typeof uid === 'function') ? uid('x') : ('x' + Date.now().toString(36)); /* 每次拆解唯一，避免两个计划撞 id 共用打卡状态 */

  cfg.selected.forEach((sel, si) => {
    const lib = libFor(sel.templateKey === '__generic__' ? null : sel.templateKey, cfg.goal);
    const stack = lib.stacks[sel.stackIndex] || lib.stacks[0];
    const stackMinutes = Math.max(10, Math.round(cfg.target * sel.weight / 100));
    const maxN = Math.max(1, Math.floor(stackMinutes / 5));
    const avgTask = clamp(cfg.dailyMinutes / 6, 8, capMax * 0.75);
    let n = Math.round(stackMinutes / avgTask);
    n = clamp(n, 1, maxN);
    const arr = shapeMinutes(stackMinutes, n, 5, capMax, rand);

    // 逐知识点分配任务数（按知识点池子大小占比）
    const pools = stack.topics.map(t => {
      const pts = t.points.filter((p, pi) => depthOfPoint(pi) <= depthLimit);
      return { t, pts };
    });
    const poolTotal = pools.reduce((a, p) => a + Math.max(1, p.pts.length) * VERBS.length, 0) || 1;
    let cursor = 0;
    const perTopic = pools.map(p => Math.max(1, Math.round(n * (Math.max(1, p.pts.length) * VERBS.length) / poolTotal)));
    // 校正总数
    let sum = perTopic.reduce((a, b) => a + b, 0);
    let k = 0;
    while (sum > n && k < 500) { const i = k % perTopic.length; if (perTopic[i] > 1) { perTopic[i]--; sum--; } k++; }
    while (sum < n && k < 500) { perTopic[k % perTopic.length]++; sum++; k++; }

    stack.topics.forEach((topic, ti) => {
      const count = perTopic[ti];
      const pts = pools[ti].pts.length ? pools[ti].pts : ['核心概念'];
      const topicId = 'tp_' + runTag + '_' + si + '_' + ti;
      for (let j = 0; j < count; j++) {
        const pi = j % pts.length;
        const vi = Math.floor(j / pts.length) % VERBS.length;
        const title = VERBS[vi].replace('%s', pts[pi]);
        const minutes = arr[cursor] || clamp(Math.round(stackMinutes / n), 5, capMax);
        cursor++;
        out.push({
          id: 'it_' + runTag + '_' + si + '_' + ti + '_' + j,
          order: order++,
          stack: sel.name,
          stackIndex: si,
          color: sel.color,
          topicId: topicId,
          topic: topic.name,
          stackTopicOrder: ti,
          seq: j + 1,
          title: title,
          minutes: minutes
        });
      }
    });
  });
  return out;
}

/* 分钟整形：把 stackMinutes 精确分给 n 个任务，每项落在 [minM, maxM] */
function shapeMinutes(total, n, minM, maxM, rand) {
  const arr = new Array(n).fill(minM);
  let rest = total - minM * n;
  if (rest < 0) return arr;
  let guard = 0;
  while (rest > 0 && guard++ < 400) {
    const caps = arr.map(v => maxM - v);
    const sumCap = caps.reduce((a, b) => a + b, 0);
    if (sumCap <= 0) break;
    const add = Math.min(rest, sumCap);
    const weights = caps.map(c => Math.max(0.0001, c * (0.55 + rand() * 0.9)));
    const wsum = weights.reduce((a, b) => a + b, 0);
    let given = 0;
    for (let i = 0; i < n; i++) {
      let v = Math.floor(add * weights[i] / wsum);
      v = Math.min(v, caps[i]);
      arr[i] += v; given += v;
    }
    rest -= given;
    if (given === 0) {
      for (let i = 0; i < n && rest > 0; i++) { if (arr[i] < maxM) { arr[i] += 1; rest -= 1; } }
    }
  }
  return arr;
}

/* ---------- 排程层 ---------- */
function buildDays(cfg) {
  const out = [];
  let d = D.date(cfg.start);
  for (let i = 0; i < cfg.days; i++) {
    const key = D.key(d);
    out.push({ key: key, dow: d.getDay(), rest: cfg.restDays.indexOf(d.getDay()) >= 0, items: [], used: 0 });
    d = D.addDays(d, 1);
  }
  return out;
}

function pack(cfg, items) {
  const days = buildDays(cfg);
  const queues = {}, ptr = {}, usedMin = {};
  cfg.selected.forEach(s => { queues[s.name] = items.filter(i => i.stack === s.name).sort((a, b) => a.order - b.order); ptr[s.name] = 0; usedMin[s.name] = 0; });
  const weights = {}; cfg.selected.forEach(s => weights[s.name] = Math.max(1, s.weight));
  const active = days.filter(d => !d.rest);

  active.forEach(day => {
    let locked = null;
    if (cfg.rhythm === 'alternate') {
      let best = null, bestScore = Infinity;
      cfg.selected.forEach(s => {
        if (ptr[s.name] >= queues[s.name].length) return;
        const score = usedMin[s.name] / weights[s.name];
        if (score < bestScore) { bestScore = score; best = s.name; }
      });
      locked = best;
    }
    let guard = 0;
    while (guard++ < 400) {
      let stack = null;
      if (locked) {
        stack = ptr[locked] < queues[locked].length ? locked : null;
      } else {
        for (const s of cfg.selected) { if (ptr[s.name] < queues[s.name].length) { stack = s.name; break; } }
      }
      if (!stack) break;
      const it = queues[stack][ptr[stack]];
      if (day.items.length > 0 && day.used + it.minutes > cfg.minutes) break;
      ptr[stack] += 1;
      day.items.push(it);
      day.used += it.minutes;
      usedMin[stack] += it.minutes;
    }
  });

  const placed = new Set();
  days.forEach(d => d.items.forEach(i => placed.add(i.id)));
  const leftover = items.filter(i => !placed.has(i.id));
  let tailEmpty = 0;
  for (let i = active.length - 1; i >= 0; i--) { if (active[i].items.length === 0) tailEmpty++; else break; }
  const packedMinutes = days.reduce((a, d) => a + d.used, 0);
  const totalMinutes = items.reduce((a, i) => a + i.minutes, 0);
  const overDays = active.filter(d => d.used > cfg.minutes * 1.2).length;
  return {
    days: days, items: items, leftover: leftover, tailEmpty: tailEmpty,
    packedMinutes: packedMinutes, totalMinutes: totalMinutes, overDays: overDays,
    leftMinutes: leftover.reduce((a, i) => a + i.minutes, 0),
    activeDays: active.length
  };
}

/* 双向装填校准：装不下回缩、装不满放大，每轮择优，上限 4 轮 */
function planCycle(cfg) {
  let actN = 0;
  for (let i = 0; i < cfg.days; i++) { if (cfg.restDays.indexOf(D.addDays(D.date(cfg.start), i).getDay()) < 0) actN++; }
  const capacity = actN * cfg.minutes;
  let target = cfg.target || capacity;
  let best = null;
  const log = [];
  for (let round = 0; round < 4; round++) {
    const items = buildContent({ selected: cfg.selected, goal: cfg.goal, dailyMinutes: cfg.minutes, target: target, depth: cfg.depth });
    const res = pack({ selected: cfg.selected, start: cfg.start, days: cfg.days, restDays: cfg.restDays, minutes: cfg.minutes, rhythm: cfg.rhythm }, items);
    const score = res.leftMinutes * 3 + res.tailEmpty * cfg.minutes * 0.62 + res.overDays * 4;
    log.push({ round: round, target: Math.round(target), left: res.leftMinutes, tail: res.tailEmpty, items: items.length });
    if (!best || score < best.score) best = { items: items, res: res, round: round + 1, target: Math.round(target), score: score };
    if (res.leftMinutes === 0 && res.tailEmpty <= 1) break;
    if (res.leftMinutes > 0) {
      const ratio = res.totalMinutes ? res.packedMinutes / res.totalMinutes : 1;
      target = Math.max(60, target * Math.max(0.55, ratio) * 0.97);
    } else if (res.tailEmpty >= 2) {
      target = Math.min(capacity * 1.35, target * 1.09);
    }
  }
  best.log = log;
  return best;
}

/* ---------- 画像梯子 ---------- */
function levelFor(hours, levels) {
  const arr = (levels && levels.length ? levels : GENERIC_LEVELS).slice().sort((a, b) => a.h - b.h);
  let hit = null;
  for (const l of arr) { if (hours >= l.h) hit = l; }
  return { hit: hit, first: arr[0], all: arr };
}
function forecastText(activeDaysN, dailyMinutes, levels) {
  const hours = +(activeDaysN * dailyMinutes / 60).toFixed(1);
  const lv = levelFor(hours, levels);
  if (!lv.hit) {
    return { hours: hours, text: '按这个安排（' + activeDaysN + ' 个活跃日 × ' + dailyMinutes + ' 分钟 ≈ ' + hours + ' 小时），还没够到第一档「' + lv.first.t + '」（约需 ' + lv.first.h + ' 小时）。' };
  }
  return { hours: hours, text: '按这个安排（' + activeDaysN + ' 个活跃日 × ' + dailyMinutes + ' 分钟 ≈ ' + hours + ' 小时），预计能达到「' + lv.hit.t + '」——' + lv.hit.d + '。' };
}

/* ---------- 统计 ---------- */
function cycleItemMap(cycle) {
  const map = {};
  cycle.schedule && Object.keys(cycle.schedule).forEach(k => (cycle.schedule[k] || []).forEach(id => map[id] = k));
  return map;
}
function cycleStats(cycle, ts) {
  const total = cycle.items.length;
  let done = 0, doneMin = 0, totalMin = 0, deferred = 0;
  cycle.items.forEach(i => {
    totalMin += i.minutes;
    const st = ts[i.id];
    if (st && st.status === 'done') { done++; doneMin += i.minutes; }
    if (st && st.status === 'deferred') deferred++;
  });
  return { total, done, doneMin, totalMin, deferred, pct: total ? Math.round(done / total * 100) : 0 };
}
function cycleActiveDays(cycle) {
  const out = [];
  let d = D.date(cycle.start);
  for (let i = 0; i < cycle.days; i++) {
    if (cycle.restDays.indexOf(d.getDay()) < 0) out.push(D.key(d));
    d = D.addDays(d, 1);
  }
  return out;
}

/* ==========================================================================
   实验 D · 学习类型分轨：不同目标不同循环
   - 一个“学习单元”= 一天：学一点 → 练习（可多段）→ 做一个可见小成果 → 收尾；
   - 单元围绕一个具体知识点，第二天接着下一个点，任务前后有连续性；
   - 每个单元的任务分钟按动作估时并加起来刚好等于当天投入，不留 20~30 分钟空档；
   - 不增加用户操作：按权重自动分配每天的主栈；内容不够讲完整本书时，只覆盖排得进的那部分点（自动收窄范围）。
   ========================================================================== */
const EXP_SCHEME = 'D';
const EXP_B_TPL = {
  label: '',
  learnR: 0.18, outR: 0.24,
  labels: { learn: '学一点', practice: '动手练', output: '做出来', wrap: '收个尾' },
  learnTitle: function (p) { return '弄懂「' + p + '」：先看懂，再合上资料讲一遍'; },
  practiceTitle: function (p, j, variant) {
    const V = [
      '把「%s」写成 3 行自己的话',
      '给「%s」找 2 个例子',
      '用「%s」做一个小练习',
      '把「%s」讲给一个外行听',
      '圈出「%s」最容易混的 2 处',
      '用「%s」做一道小自测'
    ];
    return V[(variant * 3 + j) % V.length].replace('%s', p);
  },
  outputTitle: function (p) { return '做出来：把「' + p + '」讲清楚，写下 3 行自己的笔记'; },
  wrapTitle: function () { return '收个尾：记下今天最容易忘的一点'; }
};
const EXP_D_TPLS = {
  skill: {
    label: '动作技能', learnR: 0.15, outR: 0.25,
    labels: { learn: '看示范', practice: '反复练', output: '录一段', wrap: '收尾' },
    learnTitle: function (p) { return '看一遍示范：抓住「' + p + '」的关键动作'; },
    practiceTitle: function (p, j, variant) {
      const V = ['慢动作练 3 遍：「%s」', '拆开只练「%s」最难的那一下', '对着镜头做一遍「%s」'];
      return V[(variant + j) % V.length].replace('%s', p);
    },
    outputTitle: function (p) { return '录下 30 秒：把「' + p + '」做顺一遍'; },
    wrapTitle: function () { return '记下今天卡住的动作'; }
  },
  language: {
    label: '语言', learnR: 0.20, outR: 0.26,
    labels: { learn: '先听懂', practice: '跟读/造句', output: '开口说出来', wrap: '收尾' },
    learnTitle: function (p) { return '听/看一小段，抓住「' + p + '」'; },
    practiceTitle: function (p, j, variant) {
      const V = ['跟读 5 遍：「%s」', '用「%s」造句 5 句', '把「%s」放进一段对话里'];
      return V[(variant + j) % V.length].replace('%s', p);
    },
    outputTitle: function (p) { return '录 30 秒：用「' + p + '」说 3 句完整的话'; },
    wrapTitle: function () { return '记下一个最容易说错的音/词'; }
  },
  knowledge: {
    label: '知识理解', learnR: 0.25, outR: 0.26,
    labels: { learn: '弄懂', practice: '举例/练习', output: '讲清楚', wrap: '收尾' },
    learnTitle: function (p) { return '弄懂「' + p + '」：圈出关键词，写下 3 行定义'; },
    practiceTitle: function (p, j, variant) {
      const V = ['举 2 个例子说明「%s」', '讲给一个外行听「%s」', '用「%s」做一道自测题'];
      return V[(variant + j) % V.length].replace('%s', p);
    },
    outputTitle: function (p) { return '合上资料，用 1 分钟讲清「' + p + '」'; },
    wrapTitle: function () { return '写下一个还没想通的问题'; }
  },
  creative: {
    label: '创作/项目', learnR: 0.12, outR: 0.30,
    labels: { learn: '看范例', practice: '拆/试一下', output: '做一版', wrap: '收尾' },
    learnTitle: function (p) { return '看一个好例子：「' + p + '」在作品里怎么用'; },
    practiceTitle: function (p, j, variant) {
      const V = ['把「%s」用进一个小练习', '随手试 3 种做法：「%s」', '拆开看「%s」为什么有效'];
      return V[(variant + j) % V.length].replace('%s', p);
    },
    outputTitle: function (p) { return '交一版小样：用「' + p + '」做一个小作品'; },
    wrapTitle: function () { return '记下这一版最想改的地方'; }
  }
};
function expLoop_detectType(cfg, sel) {
  const key = sel && sel.templateKey;
  const map = {
    guitar: 'skill', fitness: 'skill', python: 'knowledge', 'py-data': 'knowledge',
    civil: 'knowledge', 'ai-pm': 'knowledge', design: 'creative',
    ielts: 'language', english: 'language', video: 'creative', dessert: 'creative',
    drawing: 'creative', interview: 'knowledge'
  };
  if (key && map[key]) return map[key];
  const g = String((cfg && cfg.goal) || '');
  if (/英语|口语|日语|德语|法语|韩语|语言|雅思|托福|发音|单词/.test(g)) return 'language';
  if (/吉他|钢琴|健身|运动|舞|瑜伽|跑步|游泳|球|弹唱|指法|编程|代码|软件操作|绘画|画画|素描|水彩|速写|彩铅|油画/.test(g)) return 'skill';
  if (/写作|设计|烘焙|甜点|剪辑|摄影|手绘|油画|创作|作品/.test(g)) return 'creative';
  return 'knowledge';
}
function expLoop_template(cfg, sel) {
  if (EXP_SCHEME !== 'D') return EXP_B_TPL;
  return EXP_D_TPLS[expLoop_detectType(cfg, sel)] || EXP_D_TPLS.knowledge;
}
function expLoop_quotas(cfg, actN) {
  const list = cfg.selected || [];
  const ws = list.map(function (s) { return Math.max(1, Number(s.weight) || 1); });
  const tw = ws.reduce(function (a, b) { return a + b; }, 0) || 1;
  const exact = ws.map(function (w) { return w / tw * actN; });
  const q = exact.map(function (x) { return Math.floor(x); });
  let rem = actN - q.reduce(function (a, b) { return a + b; }, 0);
  const order = exact.map(function (v, i) { return { i: i, f: v - Math.floor(v) }; }).sort(function (a, b) { return (b.f - a.f) || (a.i - b.i); });
  let k = 0;
  while (rem > 0 && order.length) { q[order[k % order.length].i]++; rem--; k++; }
  const out = {};
  list.forEach(function (s, i) { out[s.name] = q[i]; });
  return out;
}
function expLoop_sequence(cfg, quotas, actN) {
  const list = cfg.selected || [];
  const rem = {}, used = {}, ws = {};
  list.forEach(function (s) { rem[s.name] = quotas[s.name] || 0; used[s.name] = 0; ws[s.name] = Math.max(1, Number(s.weight) || 1); });
  const seq = [];
  if (cfg.rhythm === 'alternate') {
    for (let d = 0; d < actN; d++) {
      let best = null, bestScore = Infinity;
      list.forEach(function (s) {
        if (rem[s.name] <= 0) return;
        const score = used[s.name] / ws[s.name];
        if (score < bestScore) { bestScore = score; best = s.name; }
      });
      if (!best) break;
      seq.push(best); used[best]++; rem[best]--;
    }
  } else {
    list.forEach(function (s) { for (let i = 0; i < (rem[s.name] || 0); i++) seq.push(s.name); });
  }
  return seq;
}
function expLoop_buildItems(cfg, actN) {
  const daily = cfg.minutes || 60;
  const quotas = expLoop_quotas(cfg, actN);
  const seq = expLoop_sequence(cfg, quotas, actN);
  const runTag = uid('x');
  const unitCount = {};
  const seqCount = {};
  const out = [];
  let order = 0;
  const depthLimit = clamp(cfg.depth == null ? 2 : cfg.depth, 0, 2);
  seq.forEach(function (stackName) {
    const sel = (cfg.selected || []).find(function (s) { return s.name === stackName; });
    if (!sel) return;
    const si = cfg.selected.indexOf(sel);
    const lib = libFor(sel.templateKey === '__generic__' ? null : sel.templateKey, cfg.goal);
    const stack = lib.stacks[sel.stackIndex] || lib.stacks[0] || { topics: [] };
    let pts = [];
    (stack.topics || []).forEach(function (t, ti) {
      (t.points || []).forEach(function (p, pi) { if (depthOfPoint(pi) <= depthLimit) pts.push({ p: p, t: t, ti: ti, pi: pi }); });
    });
    if (!pts.length) {
      (stack.topics || []).forEach(function (t, ti) { (t.points || []).forEach(function (p, pi) { pts.push({ p: p, t: t, ti: ti, pi: pi }); }); });
    }
    if (!pts.length) return;
    const uIdx = unitCount[sel.name] || 0;
    unitCount[sel.name] = uIdx + 1;
    const pt = pts[uIdx % pts.length];
    const variant = Math.floor(uIdx / pts.length);
    const tpl = expLoop_template(cfg, sel);
    /* 分钟拆分：权重只决定每天各部分占比；最后四舍五入后补齐到当天预算 */
    let wrap = daily >= 60 ? clamp(Math.round(daily * 0.06), 3, 5) : clamp(Math.round(daily * 0.06), 1, 3);
    let learn = clamp(Math.round(daily * tpl.learnR), 3, 22);
    let output = clamp(Math.round(daily * tpl.outR), 3, 26);
    let practiceTotal = daily - learn - output - wrap;
    if (practiceTotal < 5) {
      wrap = Math.max(1, Math.round(daily * 0.06));
      learn = Math.max(2, Math.round(daily * 0.28));
      output = Math.max(3, Math.round(daily * 0.24));
      practiceTotal = daily - learn - output - wrap;
      if (practiceTotal < 1) { practiceTotal = 1; output = Math.max(1, daily - learn - wrap - practiceTotal); }
    }
    let nChunks = Math.max(1, Math.ceil(practiceTotal / 22));
    if (practiceTotal < 6) nChunks = 1;
    const base = Math.floor(practiceTotal / nChunks);
    const extra = practiceTotal - base * nChunks;
    const chunks = [];
    for (let j = 0; j < nChunks; j++) chunks.push(base + (j < extra ? 1 : 0));
    const topicId = 'tp_' + runTag + '_' + si + '_' + pt.ti;
    const unitId = 'u_' + runTag + '_' + si + '_' + uIdx;
    function push(kind, kindLabel, minutes, title) {
      seqCount[sel.name] = (seqCount[sel.name] || 0) + 1;
      out.push({
        id: 'it_' + runTag + '_' + si + '_' + uIdx + '_' + kind + '_' + seqCount[sel.name],
        order: order++,
        stack: sel.name, stackIndex: si, color: sel.color,
        topicId: topicId, topic: pt.t.name, stackTopicOrder: pt.ti, seq: seqCount[sel.name],
        title: title, minutes: minutes, kind: kind, kindLabel: kindLabel,
        unitId: unitId, unitName: pt.p, typeLabel: tpl.label || ''
      });
    }
    push('learn', tpl.labels.learn, learn, tpl.learnTitle(pt.p));
    chunks.forEach(function (m, j) { push('practice', tpl.labels.practice, m, tpl.practiceTitle(pt.p, j, variant)); });
    push('output', tpl.labels.output, output, tpl.outputTitle(pt.p));
    push('wrap', tpl.labels.wrap, wrap, tpl.wrapTitle(pt.p));
  });
  return out;
}
function expLoop_result(cfg, days, active, items) {
  const placed = new Set();
  days.forEach(function (d) { d.items.forEach(function (i) { placed.add(i.id); }); });
  const leftover = items.filter(function (i) { return !placed.has(i.id); });
  let tailEmpty = 0;
  for (let i = active.length - 1; i >= 0; i--) { if (active[i].items.length === 0) tailEmpty++; else break; }
  const packedMinutes = days.reduce(function (a, d) { return a + d.used; }, 0);
  const totalMinutes = items.reduce(function (a, i) { return a + i.minutes; }, 0);
  return {
    days: days, items: items, leftover: leftover, tailEmpty: tailEmpty,
    packedMinutes: packedMinutes, totalMinutes: totalMinutes,
    overDays: active.filter(function (d) { return d.used > cfg.minutes * 1.2; }).length,
    leftMinutes: leftover.reduce(function (a, i) { return a + i.minutes; }, 0),
    activeDays: active.length
  };
}
function expLoop_atomPack(cfg, items) {
  /* 兜底：没有 unitId 的旧数据按分钟能装就装，不因为下一条太大就停 */
  const days = buildDays(cfg);
  const active = days.filter(function (d) { return !d.rest; });
  const pool = items.slice().sort(function (a, b) { return a.order - b.order; });
  const used = {};
  active.forEach(function (day) {
    let guard = 0;
    while (guard++ < 400) {
      const rem = cfg.minutes - day.used;
      let pick = null;
      for (let i = 0; i < pool.length; i++) {
        const it = pool[i];
        if (used[it.id]) continue;
        if (day.items.length === 0 || it.minutes <= rem) { pick = it; break; }
      }
      if (!pick) break;
      used[pick.id] = 1; day.items.push(pick); day.used += pick.minutes;
    }
  });
  return expLoop_result(cfg, days, active, items);
}
function pack(cfg, items) {
  const hasUnits = items.some(function (i) { return i && i.unitId; });
  if (!hasUnits) return expLoop_atomPack(cfg, items);
  const days = buildDays(cfg);
  const active = days.filter(function (d) { return !d.rest; });
  const map = {}, unitOrder = [];
  items.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (it) {
    if (!it.unitId) return;
    if (!map[it.unitId]) { map[it.unitId] = []; unitOrder.push(it.unitId); }
    map[it.unitId].push(it);
  });
  let di = 0;
  unitOrder.forEach(function (uid) {
    if (di >= active.length) return;
    const arr = map[uid];
    const day = active[di++];
    day.items = arr.slice();
    day.used = arr.reduce(function (a, i) { return a + i.minutes; }, 0);
  });
  return expLoop_result(cfg, days, active, items);
}
function planCycle(cfg) {
  const days = buildDays(cfg);
  const active = days.filter(function (d) { return !d.rest; });
  const items = expLoop_buildItems(cfg, active.length);
  const res = pack(cfg, items);
  return { items: items, res: res, round: 1, target: active.length * cfg.minutes, score: 0, log: [] };
}
