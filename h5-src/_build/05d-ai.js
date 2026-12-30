/* ==========================================================================
   AI 网关（proxy.js → 智谱 GLM-4-Flash）
   语义层三处：① 目标→知识栈候选 ② 知识栈+预算→知识点+任务项 ③ 任务→3 个小步骤
   任何失败 / 超时 / 端点没开 / JSON 不合法 → 返回 null，调用方自动回落本地引擎
   本地开发：window.PLANSPLIT_AI_GATE 未定义时回退 http://127.0.0.1:8787/glm
   线上演示：由部署目录的 config.js 设置 window.PLANSPLIT_AI_GATE（空字符串 = 关闭 AI，纯本地兜底）
   ========================================================================== */
const AI_GATE = (typeof window !== 'undefined' && Object.prototype.hasOwnProperty.call(window, 'PLANSPLIT_AI_GATE'))
  ? String(window.PLANSPLIT_AI_GATE || '')
  : 'http://127.0.0.1:8787/glm';
let AI_UP = null;
function aiSetUp(up) {
  const changed = AI_UP !== up;
  AI_UP = up;
  try {
    const el = document.getElementById('aiProbe');
    if (el) {
      el.className = 'ai-probe ' + (up ? 'on' : 'off');
      const s = el.querySelector('span');
      if (s) s.textContent = up ? 'AI 通道 · 就绪' : 'AI 通道 · 未通（用本地兜底）';
    }
    const cur = (typeof Nav !== 'undefined') ? Nav.cur() : null;
    if (changed && cur && cur.name === 'wizard' && typeof WIZ !== 'undefined' && WIZ && WIZ.step === 1) renderView();
  } catch (e) {}
}
function aiProbe() {
  if (typeof fetch !== 'function' || !AI_GATE) { aiSetUp(false); return; }
  const urls = [AI_GATE];
  if (AI_GATE.indexOf('127.0.0.1') >= 0) { try { urls.push(AI_GATE.replace('127.0.0.1', 'localhost')); } catch (e) {} }
  let done = false;
  const tryIdx = function (i) {
    if (done) return;
    if (i >= urls.length) { aiSetUp(false); return; }
    fetch(urls[i], { method: 'GET', cache: 'no-store' }).then(function () { if (!done) { done = true; aiSetUp(true); } }).catch(function () { tryIdx(i + 1); });
  };
  tryIdx(0);
}
const AI_CACHE_KEY = 'plansplit.aiCache';
let AI_MEM = null;

function aiCacheMap() {
  if (AI_MEM) return AI_MEM;
  try { AI_MEM = JSON.parse(localStorage.getItem(AI_CACHE_KEY) || '{}') || {}; } catch (e) { AI_MEM = {}; }
  return AI_MEM;
}
function aiCacheGet(k) {
  const m = aiCacheMap(); const e = m[k];
  if (!e) return null;
  if (Date.now() - e.t > 7 * 86400000) { delete m[k]; return null; }
  return e.v;
}
function aiCacheSet(k, v) {
  const m = aiCacheMap(); m[k] = { t: Date.now(), v: v };
  try { localStorage.setItem(AI_CACHE_KEY, JSON.stringify(m)); } catch (e) {}
}
function aiParseJSON(text) {
  if (!text) return null;
  let s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/g, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch (e) { return null; }
}
/* 最近一次 AI 调用失败的原因（给失败页/ toast 说清楚，别再一律「没连上」） */
let AI_LAST = { kind: '', status: 0, msg: '' };
function aiLastReason() {
  const f = AI_LAST || {};
  if (f.kind === 'network') return 'AI 服务没连上，已用本地拆解兜底';
  if (f.kind === 'timeout') return '模型太久没回（超时），点重试一般就好';
  if (f.kind === 'ratelimit') return '模型那边限流了（429），等十几秒再重试';
  if (f.kind === 'route') return 'AI 接口地址不对（404），请联系作品作者';
  if (f.kind === 'http') return '模型接口报错（HTTP ' + (f.status || '?') + '）' + (f.msg ? '：' + String(f.msg).slice(0, 48) : '');
  if (f.kind === 'parse') return '模型返回的内容不是有效 JSON，重试一次';
  if (f.kind === 'empty') return '模型没返回内容';
  if (f.kind === 'blocked') return '内容被模型拦截了';
  return '网络或模型出了点问题';
}
function aiFailShort() {
  const f = AI_LAST || {};
  if (f.kind === 'network') return 'AI 服务未连接';
  if (f.kind === 'timeout') return '模型超时';
  if (f.kind === 'ratelimit') return '模型限流';
  if (f.kind === 'route') return 'AI 接口地址不对';
  if (f.kind === 'http') return '模型报错 HTTP ' + (f.status || '?');
  if (f.kind === 'parse' || f.kind === 'empty') return '模型返回异常';
  if (f.kind === 'blocked') return '内容被拦截';
  return '网络或模型异常';
}
/* 统一调用：POST /glm {system,user} → {content:"模型文本"} → 解析出 JSON（带 7 天缓存） */
function aiAsk(system, user, tag, maxTokens, timeoutMs) {
  if (typeof fetch !== 'function' || !AI_GATE) return Promise.resolve(null);
  const key = tag + '|' + hashStr(system + '\n' + user) + '|' + (maxTokens || '');
  const hit = aiCacheGet(key);
  if (hit) return Promise.resolve(hit);
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeoutMs || 90000) : null;
  return fetch(AI_GATE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system: system, user: user, model: 'glm-4-flash', temperature: 0.6, max_tokens: maxTokens || 2048 }),
    signal: ctrl ? ctrl.signal : undefined
  }).then(function (r) {
    return r.text().then(function (tx) { return { ok: r.ok, status: r.status, tx: tx }; });
  }).then(function (o) {
    if (timer) clearTimeout(timer);
    aiSetUp(true);   /* 收到任何 HTTP 应答 = 代理活着 */
    let obj = null;
    try { obj = JSON.parse(o.tx); } catch (e) {}
    const content = (obj && typeof obj.content === 'string') ? obj.content : (obj ? '' : (o.tx || ''));
    const errMsg = (obj && obj.error) ? String(obj.error.message || obj.error) : '';
    if (!o.ok || !content) {
      /* 厂商内容审核拦截（HTTP 400 / 含审核错误信息）→ 标记 blocked，由调用方当作「不合理输入」 */
      if (o.status === 400 || /内容|敏感|违规|审核|不安全|风险|涉政|色情|暴力|违法|1301|1302/i.test(errMsg)) {
        AI_LAST = { kind: 'blocked', status: o.status, msg: errMsg };
        return { __blocked: true };
      }
      if (o.status === 404) AI_LAST = { kind: 'route', status: 404, msg: errMsg };
      else if (o.status === 429) AI_LAST = { kind: 'ratelimit', status: 429, msg: errMsg };
      else AI_LAST = { kind: 'http', status: o.status || 0, msg: errMsg };
      return null;
    }
    let parsed = aiParseJSON(content);
    if (parsed) { aiCacheSet(key, parsed); AI_LAST = { kind: 'ok', status: o.status, msg: '' }; }
    else AI_LAST = { kind: 'parse', status: o.status, msg: '' };
    return parsed || null;
  }).catch(function (err) {
    if (timer) clearTimeout(timer);
    const aborted = !!(err && (err.name === 'AbortError' || /abort/i.test(String(err.message || ''))));
    AI_LAST = { kind: aborted ? 'timeout' : 'network', status: 0, msg: aborted ? '' : String((err && err.message) || '') };
    if (!aborted) aiSetUp(false);
    return null;
  });
}

/* ---------- ① 目标 → 知识栈候选（沿用 P0 的 SYS_STACKS 口径；点发送才调） ---------- */
function aiStackTopicsFor(sel, goal) {
  if (typeof WIZ !== 'undefined' && WIZ && Array.isArray(WIZ.candidates)) {
    const c = WIZ.candidates.find(function (x) { return x.name === sel.name; });
    if (c && Array.isArray(c.aiTopics) && c.aiTopics.length) return c.aiTopics;
  }
  /* 只有真正的模板栈才用模板里的知识点；AI / 通用栈没有就先空着（别拿 generic 占位词凑） */
  try {
    const tk = sel.templateKey && sel.templateKey !== '__generic__' ? sel.templateKey : null;
    const lib = tk && typeof LIB !== 'undefined' ? LIB[tk] : null;
    const st = lib && lib.stacks && lib.stacks[sel.stackIndex];
    if (st && Array.isArray(st.topics) && st.topics.length) return st.topics.map(function (t) { return { name: t.name, points: (t.points || []).slice() }; });
  } catch (e) {}
  return [];
}
/* 去掉「·基础 / ·实战 / 入门 / 进阶」这类分层后缀 */
function aiCleanStackName(name) {
  let s = String(name == null ? '' : name).trim();
  s = s.replace(/(?:[·•・.．\-—_/|｜]+\s*)?(?:基础|入门|实战|进阶|提高|提升|初级|中级|高级|速成)\s*$/g, '').trim();
  return s.replace(/\s{2,}/g, ' ');
}
function aiCandidatesFrom(list) {
  const palette = (typeof COLOR_KEYS !== 'undefined') ? COLOR_KEYS : ['blue', 'orange', 'sage', 'gold', 'ink', 'clay'];
  return list.map(function (s, i) {
    const topics = (s.topics || []).map(function (t) {
      if (typeof t === 'string') return { name: t, points: [] };
      if (t && typeof t.name === 'string') return { name: t.name, points: Array.isArray(t.points) ? t.points.slice() : [] };
      return null;
    }).filter(function (t) { return t && t.name; });
    return {
      id: 'cand_' + i, name: s.name, weight: s.weight, color: palette[i % palette.length],
      stackIndex: i, templateKey: '__generic__', topics: topics.map(function (t) { return t.name; }),
      aiTopics: topics, checked: i < 5, ai: true, hours: s.hours || 0
    };
  });
}
/* 知识栈生成（改自 P0 的 SYS_STACKS：3~5 个；宽泛目标不擅自细化领域） */
function aiGetStacks(goal, opts) {
  opts = opts || {};
  goal = String(goal || '').trim();
  if (goal.length < 2) return Promise.resolve({ invalid: true });
  /* 明显的违规/危险词先本地拦下来，不发给模型 */
  if (/(炸弹|爆炸物|制毒|毒品|吸毒|枪支|枪械|杀人|自杀|色情|嫖|赌博|博彩|诈骗|洗钱|盗窃|盗号|黑客|木马|病毒制作|恐怖袭击|报复社会)/.test(goal)) return Promise.resolve({ invalid: true });
  const more = !!opts.more;
  const want = Math.max(1, Math.min(opts.want || 2, 5));
  const existing = (opts.exclude || []).filter(Boolean);
  const system = '你是学习计划拆解引擎的「知识栈生成器」。用户给出学习目标，你输出 ' + (more ? '再补充 ' + want + ' 个新的知识栈（不要和已有知识栈重名）' : '3~5 个知识栈候选（该目标下必须掌握的能力模块）') + '。' +
    '候选数量由目标的实际能力模块决定：单一技能类目标（如学做菜、学吉他）3~4 个，复合目标（考证、升学、求职、面试等）4~5 个，不要凑数也不要遗漏；至少 3 个、最多 5 个。' +
    '不要把单个技巧 / 单个场景硬拆成一个知识栈（比如「自我介绍」不要单独成栈，它应该放进「场景表达」这类大模块里当知识点）；知识栈要成体量、彼此不重叠。' +
    '如果目标范围很广（如「通过大厂面试」「提升表达」「准备考研」「转行」），不要擅自细化到某个具体行业、岗位或技术领域：不许默认是互联网 / 编程 / 设计，也不许出现「编程」「算法」「技术」「代码」「作品集」这类只属于某个行业的词（除非用户目标里明确写了该领域），要拆出对这类目标通用的能力模块（如「岗位与行业理解」「行为面试」「专业能力」「模拟面试」「求职策略」「简历与自我介绍」）。' +
    '每个栈带权重：字段 w（整数，全部加起来=100）和 hours（单独学完该栈的预估学时，整数，只作体量参考）。' +
    '知识栈名字必须是实实在在的学习内容（如「核心词汇」「和弦与换把」「时间线与剪辑点」「动作模式」），2~8 个字；' +
    '名字里绝对不能出现「基础」「实战」「进阶」「入门」这类空泛后缀或分层字眼，也不要用「·」拼接。' +
    '先判断输入：如果是乱码、无意义胡话、与学习/能力提升完全无关的闲聊，或含违法、暴力、色情、赌博、毒品等违规内容，只输出 {"valid":false}；' +
    '要宽容：只要用户表达了想学会 / 想做到 / 想通过的方向（如「我想通过大厂面试」「学做手冲咖啡」「练出腹肌」「准备雅思」「转行做产品」），都算有效目标。' +
    '只输出一个 JSON 对象，不要数组、不要解释、不要 Markdown：{"valid":true,"stacks":[{"name":"知识栈名","w":40,"hours":20}]}。' +
    (existing.length ? '已有知识栈（不要重复）：' + existing.join('、') + '。' : '');
  return aiAsk(system, '学习目标：' + goal, more ? 'stacks-more' : 'stacks', 1200).then(function (j) {
    if (!j) return null;
    if (j.__blocked) return { invalid: true };
    if (Array.isArray(j)) { j = j.filter(function (x) { return x && typeof x === 'object'; })[0] || {}; }
    if (j.valid === false || !Array.isArray(j.stacks)) return { invalid: true };
    const arr = [];
    j.stacks.forEach(function (s) {
      if (!s || typeof s.name !== 'string') return;
      if (arr.length >= 5) return;
      const name = aiCleanStackName(s.name).slice(0, 12);
      if (!name || existing.indexOf(name) >= 0) return;
      if (arr.some(function (x) { return x.name === name; })) return;
      arr.push({ name: name, weight: Math.max(1, Math.round(+(s.w != null ? s.w : s.weight) || 0) || 1), hours: Math.max(1, Math.round(+s.hours || 0) || 0), topics: [] });
    });
    if (more) return arr.length ? { list: arr.slice(0, want) } : { invalid: true };
    if (arr.length < 3) return { invalid: true };
    const out = arr.slice(0, 5);
    const tot = out.reduce(function (a2, x) { return a2 + x.weight; }, 0) || out.length;
    out.forEach(function (x) { x.weight = Math.max(1, Math.round(x.weight / tot * 100)); });
    const diff = 100 - out.reduce(function (a2, x) { return a2 + x.weight; }, 0);
    if (diff) out[0].weight = Math.max(1, out[0].weight + diff);
    return { list: out };
  });
}
const AI_SYS_NAME = '你是学习计划命名助手。根据用户的学习目标和拆出来的知识栈，给这个计划起一个默认名称：3~7 个汉字（含「计划」等词在内也不超过 7 个字），点明核心学习对象或方向（如「手冲咖啡入门」「大厂面试准备」「英语口语陪练」），不堆修饰、不带标点符号、emoji、引号、书名号。只输出 JSON：{"name":"计划名"}，不要输出任何其它文字。';
function aiPlanName(goal, stackNames) {
  goal = String(goal || '').trim();
  if (goal.length < 2) return Promise.resolve('');
  const user = '学习目标：' + goal + (stackNames && stackNames.length ? '\n知识栈：' + stackNames.join('、') : '');
  return aiAsk(AI_SYS_NAME, user, 'name', 60).then(function (j) {
    if (!j || typeof j.name !== 'string') return '';
    let n = j.name.replace(/[。，、！？!?,.s"'“”‘’：:；;·《》〈〉【】\[\]（）()]/g, '').trim();
    if (!n) return '';
    return n.slice(0, 7);
  });
}
/* 点发送：非模板目标 → 交给 AI 拆知识栈；AI 判定不合理 → 气泡提示；AI 不可用 → 本地兜底 */
function aiSendGoal(goal) {
  if (typeof WIZ === 'undefined' || !WIZ) return;
  goal = String(goal || '').trim();
  WIZ.aiGoalSig = (WIZ.aiGoalSig || 0) + 1;
  const mySig = WIZ.aiGoalSig;
  WIZ.goal = goal;
  WIZ.goalSent = '';
  WIZ.aiGoalErr = '';
  WIZ.aiStackBusy = true;
  WIZ.candidates = [];
  WIZ.templateKey = null;
  WIZ.nameFromTpl = null;
  WIZ.nameFromAi = '';
  if (WIZ.params) WIZ.params.nameLocked = false;
  renderView();
  aiGetStacks(goal, {}).then(function (res) {
    if (WIZ.aiGoalSig !== mySig) return;
    WIZ.aiStackBusy = false;
    const normCands = function (list) {
      const seen = {};
      return (list || []).filter(function (c) { if (!c || !c.name || seen[c.name]) return false; seen[c.name] = 1; return true; }).slice(0, 5);
    };
    if (res && res.list && res.list.length) {
      WIZ.candidates = normCands(aiCandidatesFrom(res.list));
      WIZ.candidates.forEach(function (c, i) { c.checked = true; });
      WIZ.syncWeights && WIZ.syncWeights();
      WIZ.goalSent = WIZ.goal;
      if (WIZ.params && WIZ.candidates.length) WIZ.params.name = genPlanName(WIZ.goal, WIZ.candidates.filter(function (c) { return c.checked; }));
    } else if (res && res.invalid) {
      WIZ.aiGoalErr = '当前无法拆解知识栈，请输入合理的目标哦';
    } else {
      WIZ.candidates = normCands((typeof candidateStacks === 'function') ? candidateStacks(null, goal).map(function (c, i) { return Object.assign(c, { checked: i < 5 }); }) : []);
      if (WIZ.params && WIZ.candidates.length) WIZ.params.name = genPlanName(WIZ.goal, WIZ.candidates.filter(function (c) { return c.checked; }));
      if (WIZ.candidates.length) WIZ.goalSent = WIZ.goal;
      if (typeof toast === 'function') toast('AI 没连上（' + aiFailShort() + '），这次先用本地候选', 'warn');
    }
    renderView();
    /* 默认计划名交给 AI 总结（3~7 字）；用户自己改过名 / 模板名就不动 */
    if (WIZ.candidates.length) {
      const names = WIZ.candidates.map(function (c) { return c.name; });
      aiPlanName(goal, names).then(function (n) {
        if (!n || WIZ.aiGoalSig !== mySig) return;
        if (!WIZ.params || WIZ.params.nameLocked || WIZ.nameFromTpl) return;
        WIZ.params.name = n;
        WIZ.nameFromAi = WIZ.goal;
        const cur = (typeof Nav !== 'undefined') ? Nav.cur() : null;
        if (cur && cur.name === 'wizard' && WIZ.step <= 2) renderView();
      });
    }
  });
}
/* 点「＋ 再加」：一次补两个（AI 优先），总数到 5 封顶 */
/* 点「＋ 再加」：一次补两个（AI 优先），总数到 5 封顶 */
function aiMoreStacks() {
  if (typeof WIZ === 'undefined' || !WIZ) return;
  if (!WIZ.candidates.length) return;
  if (WIZ.candidates.length >= 5) { toast('最多 5 个知识栈，已经够了'); return; }
  const want = Math.min(2, 5 - WIZ.candidates.length);
  const existing = WIZ.candidates.map(function (c) { return c.name; });
  const tk = (WIZ.candidates[0] && WIZ.candidates[0].templateKey && WIZ.candidates[0].templateKey !== '__generic__') ? WIZ.candidates[0].templateKey : '__generic__';
  if (!WIZ.goal.trim()) return;
  aiGetStacks(WIZ.goal, { more: true, exclude: existing, want: want }).then(function (res) {
    let addedList = (res && res.list) ? res.list : [];
    if (!addedList.length) {
      const localNames = (typeof candidateStacks === 'function') ? candidateStacks(null, WIZ.goal).map(function (c) { return c.name; }).filter(function (n) { return existing.indexOf(n) < 0; }) : [];
      addedList = localNames.slice(0, want).map(function (n) { return { name: n, weight: 20, topics: [] }; });
    }
    if (!addedList.length) { toast('暂时加不了，稍后再试一次'); return; }
    const palette = (typeof COLOR_KEYS !== 'undefined') ? COLOR_KEYS : ['blue', 'orange', 'sage', 'gold', 'ink', 'clay'];
    const added = addedList.slice(0, want).map(function (s, i) {
      const idx = WIZ.candidates.length;
      return {
        id: uid('cand'), name: s.name, weight: s.weight || 20, color: palette[(idx + i) % palette.length],
        stackIndex: idx + i, templateKey: tk, topics: (s.topics || []).map(function (t) { return t.name; }),
        aiTopics: s.topics || [], checked: true, ai: !!(s.topics && s.topics.length)
      };
    });
    WIZ.candidates = WIZ.candidates.concat(added);
    WIZ.candidates.forEach(function (c) { c.checked = true; });
    WIZ.syncWeights && WIZ.syncWeights();
    renderView();
    toast('又加了 ' + added.length + ' 个知识栈');
  });
}

/* ---------- ② 知识栈 → 知识点 + 任务项（改自 P0：按栈并发调 SYS_SPLIT + shapeKps 校准） ---------- */
const AI_SYS_SPLIT = '你是学习计划拆解引擎。输入：学习目标、知识栈、预计每日投入 n、本轮预计达到（该目标成长画像中的档位）。' +
  '把这个知识栈拆成 3~8 个知识点（至少 3 个，学习顺序由浅入深；不要整栈只给一个知识点，也不要整栈的任务都只是同一个动作的不同名词）。知识点与任务项的数量必须配得上分钟预算：' +
  '整栈任务项总数约等于「分钟预算 ÷ 上限 M」（向上取整，宁多勿少），工作负荷大的知识点要拆出 10 个以上任务项。' +
  '任务项深度与「本轮预计达到」的档位匹配：画像为入门/基础档时只拆基础与核心动作，画像为进阶档时可包含成体系的实战项；超出画像深度的内容不要出现。' +
  '每个任务项必须是一个独立的、可在一个专注块内完成的具体动作：动词+具体对象+可检验的产出（如「用 EXPLAIN 分析一条慢查询并记录执行计划」「调制一杯标准金酒汤力并记录口感」），同一知识点内的任务项内容互不相同、层层递进。' +
  '任务项的建议 minutes 不超过任务项上限 M（M 为预计每日投入 n 与 45 的较小值）：如果一个主题学完超过 M 分钟，必须拆成多个不同动作的任务项，禁止生成同一动作的分段（如「xxx（一）」「xxx（二）」），禁止同义反复。' +
  'minutes 只表示相对工作量，引擎会按容量预算重新精确分配，不必凑总数。' +
  '任务项之间必须有衔接：同一知识点下按「看/拆 → 动手做/写/画 → 自测/改错 → 讲出来/复盘」推进，上一条的产出就是下一条的输入，不要各写各的。' +
  '也不要套用固定句式：不要每条都写成「用 N 个例句…」「练习…」「读懂…」这种同一个模子，每条都要贴着具体内容写具体的动作和可检查的产出。' +
  '知识点名和任务项 title 必须包含该领域的具体对象或名词，禁止模板词：核心概念、实战练习、综合应用、概念学习、要点拆解、例题演示、动手练习、综合练习、复习巩固、基础入门、核心进阶。' +
  'title 是具体可执行的动词短语，禁止编造不存在的库或 API。' +
  'title 直接写动作本身，禁止任何自我指称前缀：不要以「任务项」「任务」「知识点」「步骤」等词开头，也不要自带序号——序号由 seq 字段承载，界面会自行渲染。' +
  '只输出 JSON：{"valid":true,"kps":[{"stack":"栈名","name":"知识点名","order":1,"tasks":[{"seq":1,"title":"检查化妆工具与材料准备","minutes":30}]}]}。' +
  'order 为知识点在栈内的顺序（从 1 递增），seq 为知识点内任务项顺序。若输入无效输出 {"valid":false}。不要输出任何 JSON 以外的文字。';

function aiCleanTitle(s) {
  if (!s) return s;
  var t = String(s), i;
  for (i = 0; i < 2; i++) {
    t = t.replace(/^\s*(?:任务项|任务|知识点|步骤|阶段)\s*\d*\s*[:：.、·\-—]\s*/, '');
    t = t.replace(/^\s*(?:第\s*\d+\s*[项步个]|[（(]\s*\d+\s*[)）]|\d+)\s*[:：.、)）]\s*/, '');
  }
  return t.trim();
}
const AI_SYS_RESPLIT = '你是学习计划拆解引擎的「知识点补拆器」。输入：知识点名、该知识点分钟预算 B、任务项分钟上限 M、需要拆出的任务项数量 N、已有任务项列表。' +
  '把该知识点重拆成不少于 N 个带序号的任务项：每个都是独立的、可在一个专注块内完成的具体动作（动词+具体对象+可检验产出），内容互不相同、由浅入深，minutes 不超过 M。' +
  '禁止同一动作分段（如「xxx（一）」「xxx（第N轮）」），禁止同义反复。' +
  '任务项 title 必须包含该领域的具体对象或名词，禁止模板词：核心概念、实战练习、综合应用、概念学习、要点拆解、例题演示、动手练习、综合练习、复习巩固、基础入门、核心进阶。禁止编造不存在的库或 API。' +
  'title 直接写动作本身，禁止以「任务项」「任务」「知识点」「步骤」等词开头或自带序号（如「任务项 3: xxx」错误，应直接写动作），序号由 seq 承载。' +
  '只输出 JSON：{"valid":true,"tasks":[{"seq":1,"title":"检查化妆工具与材料准备","minutes":30}]}。不要输出任何 JSON 以外的文字。';
function aiFatKps(content, targets, capMax) {
  function resolveTarget(name) {
    if (targets[name] != null) return name;
    var keys = Object.keys(targets), best = null, bestLen = -1;
    keys.forEach(function (k) {
      var a = String(k).replace(/\s/g, ''), b = String(name).replace(/\s/g, '');
      if ((a.indexOf(b) >= 0 || b.indexOf(a) >= 0) && a.length > bestLen) { best = k; bestLen = a.length; }
    });
    return best || name;
  }
  var byStack = {};
  content.forEach(function (k) { var s = resolveTarget(k.stack); (byStack[s] = byStack[s] || []).push(k); });
  var fat = [];
  Object.keys(byStack).forEach(function (s) {
    var target = targets[s] || 0;
    if (!target) return;
    var w = byStack[s].map(function (k) { return { k: k, w: Math.max(1, (k.tasks || []).reduce(function (a, t) { return a + (t.minutes || 20); }, 0)) }; });
    var wsum = w.reduce(function (a, x) { return a + x.w; }, 0) || 1;
    w.forEach(function (x) {
      var tasks = (x.k.tasks || []).filter(function (t) { return t.title; });
      var share = target * x.w / wsum;
      if (share > tasks.length * (capMax + 3)) fat.push({ kp: x.k, stack: s, share: Math.round(share), need: Math.max(3, Math.ceil(share / capMax)) });
    });
  });
  return fat;
}
function aiResplitUser(f, capMax) {
  return '知识点：' + f.kp.name + '（知识栈：' + f.stack + '）\n该知识点分钟预算：' + f.share +
    '\n任务项分钟上限 M：' + capMax + '\n需要拆出的任务项数量：至少 ' + f.need + ' 个' +
    '\n已有任务项（供参考，可保留可改写）：' + (f.kp.tasks || []).map(function (t) { return t.title; }).join('；');
}
function aiResplitAccept(f, obj, capMax) {
  if (!obj || obj.valid !== true || !Array.isArray(obj.tasks) || obj.tasks.length < f.need) return null;
  var uniq = {}, out = [];
  for (var i = 0; i < obj.tasks.length; i++) {
    var t = obj.tasks[i];
    if (!t || !t.title) return null;
    if (/（第\s*\d+\s*轮）|（[上下]）$|（[一二三四五六七八九十]+）$/.test(t.title)) return null;
    var cleaned = aiCleanTitle(t.title);
    if (!cleaned) return null;
    var bare = cleaned.replace(/（[^）]*）/g, '');
    if (!bare || uniq[bare]) return null;
    uniq[bare] = 1;
    out.push({ seq: i + 1, title: cleaned, minutes: Math.max(5, Math.min(capMax, t.minutes || 20)) });
  }
  return out;
}
/* 超载知识点内容级补拆（旧 P0 的 SYS_RESPLIT；并发池 5，失败保留原任务项） */
function aiResplitFatKps(content, targets, capMax, onProg) {
  var fat = aiFatKps(content, targets, capMax);
  if (!fat.length) return Promise.resolve(0);
  var okCnt = 0; var doneK = 0;
  function runOne(f) {
    var attempt = function (n) {
      return aiAsk(AI_SYS_RESPLIT, aiResplitUser(f, capMax), 'resplit|' + f.kp.name + '|' + f.share, 1200, 150000).then(function (j) {
        var tasks = aiResplitAccept(f, j, capMax);
        if (tasks) { f.kp.tasks = tasks; okCnt++; return; }
        if (n < 1) return new Promise(function (res) { setTimeout(function () { res(attempt(n + 1)); }, 1500); });
      }).then(function () {
        doneK++;
        if (typeof onProg === 'function') { try { onProg(doneK, fat.length); } catch (e) {} }
      });
    };
    return attempt(0);
  }
  var queue = fat.slice();
  function next() {
    if (!queue.length) return Promise.resolve();
    var batch = queue.splice(0, 5);
    return Promise.all(batch.map(runOne)).then(next);
  }
  return next().then(function () { return okCnt; });
}
function aiAcceptKps(j, stackName, minKps) {
  if (!j || j.valid !== true || !Array.isArray(j.kps)) return null;
  const out = [];
  j.kps.forEach(function (k) {
    if (!k || typeof k.name !== 'string' || !k.name.trim() || !Array.isArray(k.tasks)) return;
    const tasks = k.tasks.filter(function (t) { return t && typeof t.title === 'string' && t.title.trim(); }).map(function (t) {
      return { title: aiCleanTitle(t.title.trim()).slice(0, 40), minutes: Math.max(5, +t.minutes || 20) };
    });
    const tasks2 = tasks.filter(function (t) { return !!t.title; });
    if (!tasks2.length) return;
    out.push({ stack: stackName, name: k.name.trim().slice(0, 20), order: +k.order || (out.length + 1), tasks: tasks2 });
  });
  if (out.length < (minKps || 1)) return null;
  return out;
}
function aiSplitStack(st, cfg) {
  const tNames = (st.topics || []).map(function (t) { return t.name; }).filter(Boolean).slice(0, 6);
  const user = '学习目标：' + cfg.goal + '\n预计每日投入：' + cfg.minutes + ' 分钟\n知识栈：' + st.name + '，分钟预算 ' + cfg.targets[st.name] + '\n本轮预计达到：' + cfg.tier +
    (tNames.length ? '\n该知识栈下的参考知识点：' + tNames.join('、') + '（请在此基础上拆成至少 3 个知识点，这些参考点可补充 / 改写 / 合并，但不要只给 1 个知识点，也不要整栈只罗列同类条目）' : '');
  const minKps = cfg.targets[st.name] >= 150 ? 3 : 2;
  const attempt = function (n) {
    return aiAsk(AI_SYS_SPLIT, user, 'split1|' + st.name + '|' + cfg.goal + '|' + cfg.targets[st.name] + '|' + tNames.join(','), 2048, 150000).then(function (j) {
      const kps = aiAcceptKps(j, st.name, minKps);
      if (kps) return kps;
      if (n < 2) return new Promise(function (res) { setTimeout(function () { res(attempt(n + 1)); }, n === 0 ? 1500 : 3000); });
      return null;
    });
  };
  return attempt(0);
}
function aiTierLine(totalHours) {
  let levels = null;
  try {
    if (typeof WIZ !== 'undefined' && WIZ.templateKey && typeof LIB !== 'undefined' && LIB[WIZ.templateKey] && LIB[WIZ.templateKey].levels) levels = LIB[WIZ.templateKey].levels;
  } catch (e) {}
  if (!levels) levels = (typeof GENERIC_LEVELS !== 'undefined' ? GENERIC_LEVELS : []);
  if (!levels.length) return '能把学到的东西用起来';
  let pick = levels[0];
  levels.forEach(function (l) { if (totalHours >= (l.h || 0)) pick = l; });
  return pick.t + '（' + pick.d + '）';
}
function localKpsForStack(st, budget) {
  const topics = (st.topics && st.topics.length) ? st.topics.slice(0, 3) : [{ name: st.name }];
  const per = Math.max(5, Math.round((budget || 30) / topics.length));
  const verbs = (typeof VERBS !== 'undefined' && VERBS.length) ? VERBS : ['把「%s」写成 3 行自己的话'];
  return topics.map(function (t, i) {
    const tasks = []; let left = per; let seq = 0;
    while (left > 0 && seq < 12) {
      const m = Math.min(left, 25);
      tasks.push({ title: verbs[seq % verbs.length].replace('%s', t.name), minutes: Math.max(5, m) });
      left -= m; seq++;
    }
    return { stack: st.name, name: t.name, order: i + 1, tasks: tasks };
  });
}
/* 整形：AI 管内容，分钟按预算校准（旧 P0 shapeKps 原样移植，仅改名） */
function aiShapeKps(aiKps, stackTargets, capMax) {
  var out = [];
  var byStack = {};
  function resolveStack(name) {
    if (stackTargets[name] != null) return name;
    var keys = Object.keys(stackTargets), best = null, bestLen = -1;
    keys.forEach(function (k) {
      var a = String(k).replace(/\s/g, ''), b = String(name).replace(/\s/g, '');
      if ((a.indexOf(b) >= 0 || b.indexOf(a) >= 0) && a.length > bestLen) { best = k; bestLen = a.length; }
    });
    return best || name;
  }
  aiKps.forEach(function (k) { k.stack = resolveStack(k.stack); (byStack[k.stack] = byStack[k.stack] || []).push(k); });
  Object.keys(byStack).forEach(function (s) {
    var target = stackTargets[s] || 0;
    if (!target) return;
    var list = byStack[s].slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    list = list.filter(function (k) { return (k.tasks || []).some(function (t) { return t.title; }); });
    var kpW = list.map(function (k) {
      return { k: k, w: Math.max(1, k.tasks.reduce(function (a, t) { return a + (t.minutes || 20); }, 0)) };
    });
    var wsum = kpW.reduce(function (a, x) { return a + x.w; }, 0) || 1;
    kpW.forEach(function (x) {
      var share = target * x.w / wsum;
      var tasks = (x.k.tasks || []).filter(function (t) { return t.title; });
      if (!tasks.length) return;
      var tsum = tasks.reduce(function (a, t) { return a + (t.minutes || 20); }, 0) || 1;
      var cap = capMax + 3;
      /* 不再把一条任务切「（上）（下）」（模板味）；预算超出就压到上限，把余量摊给同知识点其他任务，摊不完就留白 */
      var mins = tasks.map(function (t) {
        var ex = share * (t.minutes || 20) / tsum;
        return Math.max(5, Math.min(cap, Math.round(ex)));
      });
      var goalM = Math.min(Math.round(share), tasks.length * cap);
      if (tasks.length * 5 > goalM) goalM = tasks.length * 5;
      var diff = goalM - mins.reduce(function (a, b) { return a + b; }, 0), idx = 0, guard = 500;
      while (diff !== 0 && guard--) {
        var oi = idx % mins.length;
        if (diff > 0 && mins[oi] < cap) { mins[oi]++; diff--; }
        else if (diff < 0 && mins[oi] > 5) { mins[oi]--; diff++; }
        idx++;
      }
      out.push({ name: x.k.name, stack: s, order: x.k.order, _open: false,
        tasks: tasks.map(function (t, j2) { return { seq: j2 + 1, title: t.title, minutes: mins[j2] }; }) });
    });
  });
  var tc = 0; out.forEach(function (k) { tc += k.tasks.length; });
  var sumT = 0; Object.keys(stackTargets).forEach(function (s) { sumT += stackTargets[s]; });
  var total = 0; out.forEach(function (k) { k.tasks.forEach(function (t) { total += t.minutes; }); });
  var gap = Math.round(sumT) - total;
  if (gap > 0 && total > 0) {
    var guard = gap * 10;
    while (gap > 0 && guard--) {
      for (var gi = 0; gi < out.length && gap > 0; gi++) {
        var gts = out[gi].tasks;
        for (var gj = 0; gj < gts.length && gap > 0; gj++) {
          if (gts[gj].minutes < capMax + 3) { gts[gj].minutes++; gap--; }
        }
      }
    }
  }
  out.taskCount = tc;
  return out;
}
function aiShapeToItems(shaped, stacks, p) {
  const runTag = (typeof uid === 'function') ? uid('x') : ('x' + Date.now().toString(36));
  const items = []; let order = 0;
  const cap = taskCap(p.minutes);
  stacks.forEach(function (st) {
    const kps = shaped.filter(function (k) { return k.stack === st.name; });
    kps.forEach(function (kp, ti) {
      const si = st.stackIndex != null ? st.stackIndex : 0;
      const topicId = 'tp_' + runTag + '_' + si + '_' + ti;
      (kp.tasks || []).forEach(function (t, j) {
        let minutes = Math.round((+t.minutes || 10) / 5) * 5;
        if (!(minutes >= 5)) minutes = 10;
        minutes = clamp(minutes, 5, cap);
        items.push({
          id: 'it_' + runTag + '_' + si + '_' + ti + '_' + j,
          order: order++, stack: st.name, stackIndex: si, color: st.color || 'blue',
          topicId: topicId, topic: kp.name, stackTopicOrder: ti, seq: j + 1,
          title: t.title, minutes: minutes
        });
      });
    });
  });
  if (!items.length) return null;
  return { items: items, topics: (typeof buildTopicList === 'function') ? buildTopicList(items) : [] };
}
function aiSplitCall(onProgress) {
  if (typeof WIZ === 'undefined' || !WIZ || !WIZ.params || !WIZ.goal) return Promise.resolve(null);
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return Promise.resolve(null);
  const totalMin = Math.max(30, (typeof WIZ.activeDays === 'function' ? WIZ.activeDays() : 1) * p.minutes);
  const targets = {};
  picked.forEach(function (s) { targets[s.name] = Math.round(totalMin * (s.weight || 0) / 100); });
  const stacks = picked.map(function (s) {
    return { name: s.name, weight: s.weight || 0, stackIndex: s.stackIndex, color: s.color, templateKey: s.templateKey, topics: aiStackTopicsFor(s, WIZ.goal) };
  });
  const cfg = { goal: WIZ.goal, minutes: p.minutes, targets: targets, tier: aiTierLine(totalMin / 60) };
  const prog = function (phase, extra) {
    if (typeof onProgress !== 'function') return;
    try { onProgress(Object.assign({ phase: phase, total: stacks.length, done: 0 }, extra || {})); } catch (e) {}
  };
  prog('start', { done: 0 });
  let fin = 0;
  return Promise.all(stacks.map(function (st) {
    return aiSplitStack(st, cfg).then(function (kps) {
      fin++;
      prog('stack', { done: fin, last: st.name, ok: !!kps, kps: kps || null });
      return kps;
    });
  })).then(function (res) {
    let aiKps = [];
    for (let i = 0; i < res.length; i++) {
      if (!res[i]) return null;   /* 有栈没拆出来 → 整轮按失败处理（不混本地公式任务） */
      aiKps = aiKps.concat(res[i]);
    }
    if (!aiKps.length) return null;
    const capShape = taskCap(p.minutes) - 3;
    return aiResplitFatKps(aiKps, targets, capShape, function (d, t) { prog('resplit', { done: fin, rDone: d, rTotal: t }); }).then(function () {
      const shaped = aiShapeKps(aiKps, targets, capShape);
      return aiShapeToItems(shaped, stacks, p);
    });
  });
}
/* AI 优先：进第 3 步先等 AI 拆完再一次性显示（不先放本地公式结果） */
let AI_SPLIT_NONCE = 0;
function aiBeginSplit() { return;
  if (typeof WIZ === 'undefined' || !WIZ || !WIZ.params || !WIZ.goal) return;
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return;
  const sig = [WIZ.goal, picked.map(function (s) { return s.name + ':' + s.weight; }).join(','), p.days, p.minutes, p.start].join('|') + '#' + (++AI_SPLIT_NONCE);
  WIZ.aiSplitSig = sig;
  WIZ.aiSplitState = 'loading';
  WIZ.aiSplitFail = '';
  WIZ.aiSplitProgress = { phase: 'start', done: 0, total: picked.length };
  WIZ.aiSplitKps = {};
  WIZ.split = null; WIZ.preview = null;
  const cur = function () { return (typeof Nav !== 'undefined') ? Nav.cur() : null; };
  if (cur() && cur().name === 'wizard' && WIZ.step === 3) renderView();
  aiSplitCall(function (info) {
    if (WIZ.aiSplitSig !== sig) return;
    WIZ.aiSplitProgress = info;
    if (info.phase === 'stack' && info.ok && info.kps) {
      WIZ.aiSplitKps = WIZ.aiSplitKps || {};
      WIZ.aiSplitKps[info.last] = info.kps;
    }
    if (cur() && cur().name === 'wizard' && WIZ.step === 3) {
      if (typeof updateSplitLoading === 'function') updateSplitLoading(info);
      else renderView();
    }
  }).then(function (res) {
    if (WIZ.aiSplitSig !== sig) return;
    if (!res) {
      WIZ.aiSplitState = 'fail';
      WIZ.aiSplitFail = aiLastReason();
      if (cur() && cur().name === 'wizard') renderView();
      return;
    }
    WIZ.aiSplitState = 'done';
    WIZ.split = { items: res.items, topics: res.topics, rounds: 1, excluded: {}, ai: true, log: [] };
    try {
      WIZ.split.res = pack({
        selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(),
        minutes: p.minutes, rhythm: p.rhythm
      }, res.items);
    } catch (e) { WIZ.split.res = { leftMinutes: 0, tailEmpty: 0 }; }
    if (cur() && cur().name === 'wizard') {
      if (WIZ.step === 3) renderView();
      if (WIZ.step === 4) { buildPreview(); renderView(); }
    }
  });
}
function aiUseLocalSplit() {
  if (typeof WIZ === 'undefined' || !WIZ) return;
  WIZ.aiSplitSig = '';
  ensureSplit();
  WIZ.aiSplitState = 'local';
  renderView();
}

/* 接在 ensureSplit()（本地引擎）之后异步跑：成功就替换 WIZ.split，失败保持本地结果 */
function aiFillSplit() { return;
  if (typeof WIZ === 'undefined' || !WIZ || !WIZ.params || !WIZ.goal) return;
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return;
  const sig = [WIZ.goal, picked.map(function (s) { return s.name + ':' + s.weight; }).join(','), p.days, p.minutes, p.start].join('|');
  if (WIZ.aiSplitSig === sig) return;
  WIZ.aiSplitSig = sig;
  WIZ.aiSplitState = 'loading';
  aiSplitCall().then(function (res) {
    if (WIZ.aiSplitSig !== sig) return;
    if (!res) { WIZ.aiSplitState = 'fail'; return; }
    WIZ.aiSplitState = 'done';
    if (!WIZ.split) return;
    WIZ.split.items = res.items;
    WIZ.split.topics = res.topics;
    WIZ.split.excluded = {};
    WIZ.split.ai = true;
    try {
      WIZ.split.res = pack({
        selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(),
        minutes: p.minutes, rhythm: p.rhythm
      }, res.items);
    } catch (e) {}
    const cur = (typeof Nav !== 'undefined') ? Nav.cur() : null;
    if (cur && cur.name === 'wizard') {
      if (WIZ.step === 4) buildPreview();
      renderView();
      if (WIZ.step === 3) toast('AI 拆解完成 · 换上了更贴合的任务项', 'ok');
    }
  });
}

/* ---------- ③ 单条任务 → 3 个小步骤（再拆解） ---------- */
function aiStepsFor(item, style, rounds, prevVersions) {
  if (!item) return Promise.resolve(null);
  const system = '你是学习步骤拆解助手。把一条学习任务拆成 3 个具体、马上能动手的小步骤。' +
    '只输出 JSON，不要解释、不要 Markdown：{"intro":"一句开头话（≤28字）","steps":["步骤1","步骤2","步骤3"]}。' +
    '要求：每步 ≤ 30 字、以动词开头、3 步依次递进；不要重复之前版本的步骤；贴合给定的拆法。';
  const user = JSON.stringify({
    任务: item.title, 所属知识点: item.topic || '', 知识栈: item.stack || '',
    预计分钟: item.minutes, 拆法: style, 第几版: (rounds || 0) + 1,
    之前版本: (prevVersions || []).map(function (v) { return v.steps; }).slice(-3)
  });
  return aiAsk(system, user, 'steps', 700).then(function (j) {
    if (!j || !Array.isArray(j.steps)) return null;
    const steps = j.steps.filter(function (s) { return typeof s === 'string' && s.trim(); }).map(function (s) { return s.trim().slice(0, 40); }).slice(0, 3);
    if (steps.length !== 3) return null;
    const intro = (typeof j.intro === 'string' && j.intro.trim()) ? j.intro.trim().slice(0, 40) : '';
    return { intro: intro || '换个思路拆了一版：', steps: steps };
  });
}

/* 切回页面时重新探测 AI 通道 */
try {
  window.addEventListener('focus', function () { if (typeof aiProbe === 'function') aiProbe(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && typeof aiProbe === 'function') aiProbe(); });
} catch (e) {}

/* ================= 问问阿拆：产品知识库 + 当前用户数据 + AI 回复 ================= */
const PLANSPLIT_KB = [
  '【产品是什么】「拆个计划」是一款手机端学习计划 App：把「我想学/想做到 X」的目标拆成知识栈 → 知识点 → 每天可完成的任务项；每条任务可专注计时、打卡、顺延；另有进度页、书架、手账、徽章墙、回收站。主要页面：今日打卡、学习进度、书架（原周期台账）、手账、新建计划、任务详情、专注、问问阿拆。',
  '【新建计划 4 步】1) 填学习目标（≤60 字）点「拆解」或回车，或点 8 个预设模板（短视频剪辑、吉他弹唱、健身塑形、英语口语、Python编程、甜点烘焙、面试技巧、绘画入门）直接带入；2) AI 拆 3~5 个知识栈（权重合计 100%，勾选 1~5 个，一次最多 5 个；模板名保持原名，非模板默认计划名由 AI 起 ≤7 字，可手动改；输入乱码/违规会提示「当前无法拆解知识栈，请输入合理的目标哦」；范围广的目标如「通过大厂面试」拆通用能力栈、不限定行业）；3) 配置参数：计划名称（≤7 字）、起始日期（不早于今天）、学习期限（7~90 天）、每日投入（30~160 分钟滑块）、节奏、休息日（可以一天都不选，但一周至少留一天活跃日）、知识栈比重滑块；4) 等 AI 拆解任务项（进度树动画，约 1~3 分钟；失败可「重试 AI 拆解」或「先用本地拆解」）→ 可勾选/取消知识点 → 生成预览 → 启用计划。',
  '【计划上限与冲突】同一时间最多 2 个进行中计划；时间冲突或已满时给出最近空档日，可存为「待读」放书架；待读计划可随时改起始日，启用时默认从明天开始。',
  '【书架（原周期台账）】看全部计划：进行中 / 待读 / 已归档；暂停 = 回到书架上层（待读），数据全部保留；终止 = 归档并生成只读周期报告；续订 = 用归档的书开启新周期（新周期新任务）；已归档可看只读报告；删除已归档手账会进回收站。',
  '【今日打卡】按天列任务（含预计分钟，标题由 AI 拆解生成，歌词式列表）。每条任务：专注（按实际经过时间正计时，切后台或刷新页面计时继续；可设完成自动休息 3/5/10 分钟；专注时长单独统计在进度页）、✓ 完成打卡、移至明日、删除（删除任务不进回收站）；长按任务卡可多选批量完成/顺延/删除。',
  '【结算】按钮宽 1/3、靠右，去掉外层白色边框；无任务显示「无任务」，有任务显示「结算」，结算后变灰显示「已结算」；完成度达到 50% 才可点；部分完成时确认弹窗显示「还剩 N 项 · 顺延到明天？」（顺延受积压上限限制）。结算弹层可写今日手记（≤80 字）并选最多 3 个贴纸（贴纸库 4 批按日期轮替）；当天全部任务勾完并点过结算可得「一干二净」等徽章；第一次完成当天结算点亮「第一盏灯」。',
  '【顺延 / 积压（重要）】顺延 = 把今天没做完的任务挪到下一个活跃日（排最前）；不扣完成率（完成率 = 已完成 ÷ 全部任务），影响的是连续打卡天数和当天结算；顺延来的任务在打卡页显示「顺延来的」；积压 = 顺延过来还没做的分钟数，当日未完成总时长（含顺延积压）超过 200 分钟进入冻结，冻结期间不能继续顺延、不出现下一日计划、第 x/xx 天保持不变、休息日也不解锁；当前总量降到 100 分钟及以下才解除冻结。四个入口统一执行：结算顺延、多选顺延、「移至明日」、聊天里的顺延指令。聊天里只有出现明确指令（帮我/请/把 + 挪/顺延/移）才会真的执行；只输入「顺延」会先反问确认；问句（如「顺延是什么意思」）只解释、不动任务。',
  '【学习进度】电池条显示阶段进度（内部不显示百分数和 100 刻度）；「周」按自然周（周一~周日）；KPI 行显示 本周/本月/本周期 完成百分比（放在 x/y 项后面）；里程碑那行已删除；预计达到等级用画像梯子；专注时长单独统计；可看每日记录/热力。',
  '【徽章墙】分三组：第一次 10 枚、计划内 5 枚、技能等级 4 级；未点亮灰色显示；名称写在章面上、日期在章面下方；获得时从顶部通知条弹出；可重复获得的徽章每次获得都会弹（如连续打卡类）。特例：一干二净 = 当天所有任务全部勾完、点过结算、且没有任务顺延出去；第一盏灯 = 第一次完成当天结算时点亮；昨天忘了 = 昨天忘了打卡，今天在打卡页第一次出现顺延任务时点亮；先写一句 = 第一次写手记。',
  '【手账】16K 单页书：封面、序言、每天一页；左右滑动翻页，也可拖动或点击底部进度条翻页；内容过长会自动等比缩放；手账为空时阿拆头像+气泡引导（所有引导和提示都不带按钮，点击屏幕任意位置前进或关闭，背景压暗只高亮气泡与目标）；「···」原位菜单：周期报告 / 删除手账（红字，只有已归档可删）；删除的手账进回收站。',
  '【回收站】只保存已删除的已归档手账，7 天内可恢复，之后彻底删除。删除任务不进回收站。',
  '【专注】专注必须绑定一条具体任务；按实际经过的时间正计时（不倒数）；完成一项后自动进入休息（3/5/10 分钟）；时长单独累计在进度页；切后台或刷新页面计时不丢（按时间戳继续）。',
  '【问问阿拆（聊天页）】预设问题：怎么拆解每日任务 / 积压是什么意思 / 顺延是什么意思；固定开场白：把那些觉得遥不可及的目标拆解成每天可以完成的小事，一步一个脚印，量变或许会带来质变哦~ 阿拆就在这里见证你的成长。；导航栏「阿拆」红点：只有不在聊天页时收到阿拆回复才亮，进入聊天页即熄灭（开场白、徽章等不点亮红点）。聊天消息 ≤120 字；每天与阿拆的对话限 10 次（由 AI 回答，每日 0 点重置，用完后改用本地规则答复）；AI 通道由服务端代理提供，没连上时用本地规则回答；密钥不进前端。',
  '【任务再拆解】任务详情页「再拆解」：AI 把这条任务拆成 3 个更小的步骤（按时间切段 / 按难度递进 / 按步骤流程化轮换），可点「选择此版」；每条任务最多再拆 5 次；选定后不可逆——其他版本和拆解聊天记录都会清空，只留阿拆一句「任务点已拆成步骤了哦，祝你顺利完成~」；拆出来的步骤可逐条勾选，不能再往下拆；由页面底部的整宽「再拆解」大按钮触发；不再显示本地模板拆解，AI 失败只提示重试。',
  '【阿拆身份 / 制作方】被问到「你是谁 / 谁做的 / 制作方 / 哪个团队 / 谁开发 / 什么公司 / 哪个学校」时，就回答：我是阿拆，某个在校大学生的 vibe coding 作品（一只陪你拆计划的小狗）。不要编造公司、团队、学校名称，也不要说是 AI 大厂的产品。',
  '【数据与限制】数据存本地浏览器 localStorage（plansplit.mobile.v3.2），刷新不丢；输入上限：学习目标 60 字、计划名称 7 字、今日手记 80 字、聊天 120 字、再拆解 60 字；超限时底部小提示「最大范围 XX 字」（每日手记输入框会写「80 字内」）。'
].join('\n');

function chatFocusTodayMin() {
  try {
    const today = D.todayKey();
    let ms = 0;
    (S.focus || []).forEach(function (f) {
      if (f.date !== today) return;
      (f.phases || []).forEach(function (p) {
        if (p.type !== 'focus') return;
        if (p.ended) ms += (p.ms || 0);
        else if (typeof phaseElapsed === 'function') ms += Math.min(phaseElapsed(p, typeof focusNow === 'function' ? focusNow() : Date.now()), 24 * 3600 * 1000);
      });
    });
    return Math.round(ms / 60000);
  } catch (e) { return 0; }
}
function chatUserData() {
  try {
    const today = D.todayKey();
    const cyc = (typeof activeCycle === 'function') ? activeCycle() : null;
    const out = {
      date: today,
      aiChannel: (typeof AI_UP === 'undefined' || AI_UP === null) ? 'unknown' : (AI_UP ? 'connected' : 'offline'),
      chat: { limit: 10, left: (typeof chatQuotaLeft === 'function' ? chatQuotaLeft() : 'unknown') }
    };
    out.cycles = (S.cycles || []).map(function (c) {
      return {
        name: c.name, goal: c.goal, status: c.status, start: c.start, days: c.days, minutes: c.minutes,
        restDays: (c.restDays || []).join('/'), items: (c.items || []).length,
        done: (c.items || []).filter(function (it) { return taskOf(it.id).status === 'done'; }).length
      };
    });
    out.waiting = (S.cycles || []).filter(function (c) { return c.status === 'waiting'; }).length;
    out.archived = (S.cycles || []).filter(function (c) { return c.status === 'archived'; }).length;
    out.trash = (S.trash || []).length;
    if (cyc) {
      const st = dayStats(cyc, today);
      const cst = cycleDoneStats(cyc);
      let backlog = 0;
      (cyc.items || []).forEach(function (it) { if (taskOf(it.id).status === 'deferred') backlog += it.minutes || 0; });
      const pending = st.list.filter(function (it) { return taskOf(it.id).status !== 'done'; });
      const todoToday = st.list.filter(function (it) { const t = taskOf(it.id); return t.status !== 'done' && t.status !== 'deferred'; });
      const nt = ((S.notes || {})[cyc.id] || {})[today] || {};
      out.today = {
        plan: cyc.name, total: st.total, done: st.done, doneMin: st.doneMin, plannedMin: st.min,
        remaining: pending.length, remainingMin: st.min - st.doneMin,
        backlogMin: backlog,
        canDeferToday: !deferWouldOverflow(cyc, todoToday.map(function (it) { return it.id; })),
        cycleDone: cst.done, cycleTotal: cst.total, cyclePct: cst.pct,
        cycleDoneMin: cst.doneMin, cycleTotalMin: cst.totalMin,
        streak: (typeof streakDays === 'function' ? streakDays(cyc) : null),
        settledToday: !!nt.settled,
        noteToday: nt.note || '',
        focusTodayMin: chatFocusTodayMin(),
        items: st.list.slice(0, 10).map(function (it) {
          const t = taskOf(it.id);
          return { title: it.title, topic: it.topic, min: it.minutes, status: t.status || 'todo' };
        })
      };
    }
    let badgeOn = [];
    try {
      const g = collectGlobal();
      (g.first || []).concat(g.skill || []).forEach(function (b) { if (b.on) badgeOn.push(b.name); });
    } catch (e) {}
    out.badgesOn = badgeOn;
    return out;
  } catch (e) { return { date: '', error: String((e && e.message) || e) }; }
}
/* AI 聊天：知识库 + 用户数据 + 最近对话 → {"reply":"..."}；失败/超时返回 null（调用方回落本地规则） */
function aiChatAsk(text, hist) {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  const histText = (hist || []).slice(-6).map(function (m) {
    return (m.who === 'me' ? '用户：' : '阿拆：') + String(m.text || '').replace(/<[^>]+>/g, '').slice(0, 120);
  }).join('\n');
  const system = '你是「拆个计划」手机端 App 的引导助手「阿拆」（一只陪你拆计划的小狗）。用户会在这里问你产品用法、自己的计划进度，也会闲聊。\n' +
    '【硬性要求】\n' +
    '1. 只依据下面的【产品知识库】和【当前用户数据】回答；数据里没有的不要编造，不确定就直说不确定，并告诉用户去哪个页面看。\n' +
    '2. 和学习 / 计划 / 任务 / 专注 / 进度 / 手账 / 徽章 / App 用法无关的话题（八卦、时政、娱乐、别的 App、写作业 / 写代码等），不要展开回答，用一句轻松的话把话题拉回产品相关（可提他当前计划/今天剩余任务/某个实用功能）。\n' +
    '3. 口吻像阿拆：温和、口语、简短，2~4 句；先直接回答，再给一个可执行的小建议；需要时说出具体页面 / 按钮名。数字必须用【当前用户数据】里的真实值。\n' +
    '4. 回复正文不超过 120 个汉字；不要 Markdown（不要 #、*、- 列表、代码块），换行用 \\n 即可。\n' +
    '5. 用户想顺延/挪任务：只有明确的「帮我 / 请 / 把 + 挪 / 顺延 / 移」指令才会由系统执行，只在问含义就解释规则；当日未完成（含顺延积压）超过 200 分钟会进入冻结，冻结期间不能继续顺延、休息日也不解锁，降到 100 分钟及以下才解除；可以建议先做掉几项。你自己不能执行任何操作，只回答。\n' +
    '6. 用户问「还能聊几次」等，用【当前用户数据】里的 chat.left / chat.limit 回答。\n' +
    '7. 被问制作方 / 谁做的 / 谁开发 / 哪个团队，只回答「我是某个在校大学生的 vibe coding 作品」，不编造公司、学校、团队名称，也不要说是哪家大模型的产品。\n' +
    '【产品知识库】\n' + PLANSPLIT_KB + '\n' +
    (histText ? '【最近对话（从旧到新）】\n' + histText + '\n' : '') +
    '【当前用户数据（JSON）】\n' + JSON.stringify(chatUserData()) + '\n' +
    '【输出】只输出一个 JSON：{"reply":"回复正文"}，不要输出任何 JSON 以外的文字。';
  return aiAsk(system, '用户说：' + String(text || '').slice(0, 200), 'chat|' + Date.now(), 600, 45000).then(function (j) {
    if (!j) return null;
    let r = (typeof j.reply === 'string') ? j.reply : (typeof j.text === 'string' ? j.text : '');
    r = String(r || '').replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    if (!r) return null;
    return r.slice(0, 300);
  });
}


/* ==========================================================================
   AI-first 第 1 周：真实 AI 生成学习单元（B/D 副本专用，失败时保留本地示例并明示）
   ========================================================================== */
let AI_LOOP_RUN = 0;

function aiLoopDesiredKinds(daily) {
  if (daily <= 60) return ['learn', 'practice', 'output'];
  if (daily <= 120) return ['learn', 'practice', 'practice', 'output', 'wrap'];
  if (daily <= 180) return ['learn', 'practice', 'practice', 'practice', 'output', 'wrap'];
  return ['learn', 'practice', 'practice', 'practice', 'practice', 'output', 'wrap'];
}
function aiLoopCleanTitle(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim();
  const labels = ['看范例', '试一下', '反复练', '录一段', '看示范', '收尾', '学一点', '动手练', '做出来', '收个尾', '先听懂', '跟读/造句', '开口说出来', '弄懂', '举例/练习', '讲清楚', '拆/试一下', '做一版'];
  labels.sort(function (a, b) { return b.length - a.length; });
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < labels.length; i++) {
      if (t.indexOf(labels[i]) === 0) { t = t.slice(labels[i].length).replace(/^[\s：:·\-—、.]+/, ''); break; }
    }
  }
  t = t.replace(/^[\s：:·\-—、.]+/, '');
  t = t.replace(/[，,、；;]?\s*\d+\s*分钟/g, '').replace(/几分钟/g, '').replace(/\s*分钟/g, '');
  t = t.replace(/[，,、；;：:]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  const chars = Array.from(t);
  if (chars.length > 34) t = chars.slice(0, 34).join('') + '…';
  return t;
}
function aiLoopFitTasks(tasks, daily) {
  const desired = aiLoopDesiredKinds(daily);
  const q = { learn: [], practice: [], output: [], wrap: [] };
  (tasks || []).forEach(function (t) {
    const k = q[t.kind] ? t.kind : 'practice';
    q[k].push(t);
  });
  const out = [];
  desired.forEach(function (k) {
    let pick = q[k].shift();
    if (!pick) {
      for (const kk of ['practice', 'learn', 'output', 'wrap']) { if (!pick && q[kk].length) pick = q[kk].shift(); }
    }
    if (pick) out.push(Object.assign({}, pick, { kind: k }));
  });
  return out;
}

function aiLoopRefPoints(sel, cfg) {
  const lib = libFor(sel.templateKey === '__generic__' ? null : sel.templateKey, cfg.goal);
  const stack = lib.stacks[sel.stackIndex] || lib.stacks[0] || { topics: [] };
  const pts = [];
  (stack.topics || []).forEach(function (t) { (t.points || []).forEach(function (p) { pts.push(p); }); });
  return pts.slice(0, 8);
}
function aiLoopAccept(j, count) {
  if (!j || !Array.isArray(j.units)) return [];
  const kinds = ['learn', 'practice', 'output', 'wrap'];
  const out = [];
  j.units.slice(0, count).forEach(function (u) {
    if (!u || !Array.isArray(u.tasks)) return;
    const tasks = u.tasks.filter(function (t) { return t && typeof t.title === 'string' && t.title.trim(); }).map(function (t) {
      let k = String(t.kind || '').toLowerCase();
      if (kinds.indexOf(k) < 0) k = 'practice';
      const mins = Math.max(3, Math.min(60, Math.round(Number(t.minutes) || 10)));
      return { kind: k, title: aiLoopCleanTitle(t.title), minutes: mins };
    }).filter(function (t) { return t.title.length >= 3; });
    if (tasks.length < 2) return;
    if (!tasks.some(function (t) { return t.kind === 'output'; }) && tasks.length >= 2) tasks[tasks.length - 1].kind = 'output';
    if (!tasks.some(function (t) { return t.kind === 'learn'; })) tasks[0].kind = 'learn';
    out.push({ topic: String(u.topic || '').trim(), point: String(u.point || u.topic || '').trim(), tasks: tasks });
  });
  return out;
}
function aiLoopAskStack(sel, count, cfg, offset) {
  offset = offset || 0;
  const daily = cfg.minutes;
  const refs = aiLoopRefPoints(sel, cfg);
  const tpl = expLoop_template(cfg, sel);
  const labels = tpl.labels || {};
  const isMusic = /吉他|钢琴|声乐|唱歌|乐器|节拍|尤克里里|贝斯|架子鼓|乐理|编曲|弹唱|萨克斯|小提琴/.test(String(cfg.goal || '') + ' ' + String(sel.name || ''));
  const desiredKinds = aiLoopDesiredKinds(daily);
  const desiredText = desiredKinds.map(function (k) { return 'kind=' + k; }).join(' → ');
  const sys = [
    '你是「' + (tpl.label || '学习') + '」领域的资深老师，正在为初学者设计逐日学习任务。只输出 JSON，不要 Markdown 代码块或解释。',
    '为知识栈「' + sel.name + '」（目标：' + cfg.goal + '）生成 ' + count + ' 个连续学习单元，每个单元对应一个学习日。',
    '参考知识点：' + refs.join('、') + '；这一批从该栈第 ' + (offset + 1) + ' 个学习单元开始，按顺序往后。每个单元对应一个学习日，也是一条“任务项”；topic 是它归属的“知识点”，point 是这一天的任务项名称。一个知识点可以覆盖 1~3 个连续学习单元：同属一个知识点的单元，topic 必须完全同名复用，point 分别写每天的任务项名；请优先让一个知识点带 2 个左右任务项，再进入下一个知识点。不要每个单元都换一个新知识点；参考点不够就补充同主题下更具体的后续内容。',
    '任务数量建议（尽量遵守但不用机械对齐）：每日投入 30~60 分钟约 3 条（尤其 60~120 建议 5 条），120~160 约 6 条；same-unit titles 必须互不相同，禁止把一个动作用相同标题写成两条。kind 建议顺序：' + desiredText + '。',
    '每个单元所有动作的 minutes 相加要接近每日投入 ' + daily + ' 分钟（±5 分钟）：不足就增加有意义的练习动作，不要把单个动作拉长；每条 minutes 是 5~30 的真实整数，不同动作时长要有差异。',
    '标题要有实际动作和具体对象，像老师布置的具体练习，建议 12~28 个汉字；可以保留次数、组数、秒数、检查标准；但标题里不要出现「X 分钟/几分钟」这类时长字眼（右侧已经标了分钟）；禁止只写知识点名或空泛短语（如“听辨辅音”“跟读练习”“总结今天的学习”）；同一单元的所有任务标题必须互不相同。类型（看范例/试一下/反复练/录一段等）只作为 kind 属性，不要写进标题开头。',
    (isMusic ? '可以出现节拍器/bpm 等音乐术语，但只在必要处使用。' : '目标不是音乐/节奏类时，不要出现节拍器、bpm、拍子、伴奏等音乐术语。'),
    '好标题示例（只学详细程度，不要照抄）：比较三种面粉的外观和质地并记录差异；称量 100 克低筋、中筋、高筋面粉，记录重量；用手揉捏每种面粉 20 秒，感受质地和弹性。',
    '请按这个循环设计：' + JSON.stringify(labels) + '；kind 仅可用 learn/practice/output/wrap，顺序 learn → practice... → output → wrap。',
    '输出：{"units":[{"topic":"简短知识点名，同组单元复用同名","point":"这一天的任务项名称","tasks":[{"kind":"learn","title":"...","minutes":10}]}]}；必须恰好 ' + count + ' 个单元。topic 和 point 都只写短名，不要带学习目标名或知识栈名前缀，不要用“ - ”“/”“>”拼层级路径。'
  ].join('\n');
  const batchRefs = refs.slice(offset, offset + Math.min(refs.length, count));
  const user = '学习目标：' + cfg.goal + '；知识栈：' + sel.name + '；每日投入：' + daily + ' 分钟；需要单元数：' + count + '；' + (batchRefs.length ? '请从这些知识点继续：' + batchRefs.join('、') : '请补充同主题后续具体知识点。');
  const tag = 'loopweek|' + sel.name + '|' + cfg.goal + '|' + daily + '|' + count + '|' + offset + '|' + refs.join(',');
  let repairTried = false;
  const attempt = function (n) {
    return aiAsk(sys, user, tag, 2600, 150000).then(function (j) {
      const units = aiLoopAccept(j, count);
      if (units && units.length) {
        const issues = aiLoopIssues(units, daily, isMusic);
        if (!issues.length || repairTried) return units;
        repairTried = true;
        const feedback = '你上一版输出存在这些问题：\n- ' + issues.slice(0, 8).join('\n- ') + '\n请只修订有问题的地方，保持单元数量和知识点不变。每个单元所有动作的 minutes 合计必须等于 ' + daily + ' 分钟（允许 ±5 分钟）：若不足，新增写清动作+次数/检查标准的具体练习，不要拉长已有动作；若标题空泛，改写成具体做法（动词+对象+次数或检查标准）。仍按同样的 JSON 格式输出完整结果。';
        return aiAsk(sys, user + '\n\n上一版结果：' + JSON.stringify({ units: units }) + '\n\n' + feedback, tag + '|repair', 2600, 150000).then(function (j2) {
          const fixed = aiLoopAccept(j2, count);
          if (fixed && fixed.length) {
            const oldIssues = issues.length, newIssues = aiLoopIssues(fixed, daily).length;
            if (newIssues <= oldIssues) return fixed;
          }
          return units;
        });
      }
      if (n < 1) return new Promise(function (res) { setTimeout(function () { res(attempt(n + 1)); }, 1200); });
      return [];
    });
  };
  return attempt(0);
}
function aiLoopIssues(units, daily, isMusic) {
  const issues = [];
  units.forEach(function (u, i) {
    const total = (u.tasks || []).reduce(function (a, t) { return a + (t.minutes || 0); }, 0);
    if (total < daily * 0.85) issues.push('单元 ' + (i + 1) + ' 动作时长合计只有 ' + total + ' 分钟，低于每日 ' + daily + ' 分钟');
    if (total > daily * 1.12) issues.push('单元 ' + (i + 1) + ' 动作时长合计 ' + total + ' 分钟，超过每日 ' + daily + ' 分钟');
    const seen = {};
    (u.tasks || []).forEach(function (t) {
      if (seen[t.title]) issues.push('单元 ' + (i + 1) + ' 有重复标题「' + t.title + '」，同一单元任务标题必须互不相同');
      seen[t.title] = 1;
      if (/\d+\s*分钟|几分钟/.test(t.title)) issues.push('标题「' + t.title + '」不要写分钟，右侧已标时间');
      const len = Array.from(t.title || '').length;
      if (len < 8) issues.push('标题「' + t.title + '」太短太空泛，要写清具体动作和对象（像老师布置的练习）');
      if (len > 32) issues.push('标题「' + t.title + '」超过 32 个字，请精简但保留动作');
      if (/^(学习|了解|认识|观看|复习|总结|准备|持续练习)/.test(t.title) || /(练习一下|观看示范|总结今天的学习|准备明天)/.test(t.title)) issues.push('标题「' + t.title + '」空泛，必须写清具体动作和对象');
      if (!isMusic && /(节拍器|bpm|拍子|伴奏)/i.test(t.title)) issues.push('非音乐类目标不要出现节拍器/bpm：标题「' + t.title + '」');
    });
  });
  return issues;
}
function aiLoopTimebox(tasks, daily) {
  const order = { learn: 0, practice: 1, output: 2, wrap: 3 };
  const arr = (tasks || []).slice().sort(function (a, b) { return (order[a.kind] == null ? 1 : order[a.kind]) - (order[b.kind] == null ? 1 : order[b.kind]); });
  if (!arr.length) return arr;
  const minM = (daily >= arr.length * 3) ? 3 : 2;
  const weights = arr.map(function (t) { return Math.max(3, Number(t.minutes) || 10); });
  const sumW = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
  let mins = weights.map(function (w) { return Math.max(minM, Math.round(daily * w / sumW)); });
  let diff = daily - mins.reduce(function (a, b) { return a + b; }, 0);
  let guard = 0;
  while (diff !== 0 && guard++ < 500) {
    let idx = 0;
    if (diff > 0) { idx = mins.indexOf(Math.min.apply(null, mins)); mins[idx]++; diff--; }
    else { idx = mins.indexOf(Math.max.apply(null, mins)); if (mins[idx] > minM) { mins[idx]--; diff++; } else break; }
  }
  return arr.map(function (t, i) { return Object.assign({}, t, { minutes: mins[i] }); });
}
function aiLoopAskStackBatched(sel, need, cfg, onBatch) {
  /* 与当前小程序一致：每批最多 2 个学习单元；每完成一批就刷新进度与生长树 */
  const BATCH = 2;
  const units = [];
  let offset = 0;
  function step() {
    if (offset >= need) return Promise.resolve(units);
    const n = Math.min(BATCH, need - offset);
    return aiLoopAskStack(sel, n, cfg, offset).then(function (batch) {
      const got = batch || [];
      if (!got.length) return units;
      got.forEach(function (u) { units.push(u); });
      offset += got.length;
      if (typeof onBatch === 'function') { try { onBatch(units.slice()); } catch (e) {} }
      return step();
    });
  }
  return step();
}
function aiCleanKpLabel(raw, goal, stack, planName) {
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
function aiLoopMerge(cfg, picked, weekSeq, k, aiByStack, oldItems) {
  const old = oldItems.slice().sort(function (a, b) { return a.order - b.order; });
  const groups = [], map = {};
  old.forEach(function (it) {
    if (!it.unitId) return;
    if (!map[it.unitId]) { map[it.unitId] = []; groups.push(it.unitId); }
    map[it.unitId].push(it);
  });
  if (groups.length < k) return null;
  const runTag = uid('aiw');
  const out = [];
  const seqByStack = {};
  let order = 0;
  const used = {};
  const aiTopicIds = {};
  let aiTopicSeq = 0;
  const slots = [];
  for (let i = 0; i < k; i++) {
    const stack = weekSeq[i];
    const sel = picked.find(function (s) { return s.name === stack; }) || picked[0];
    const aiUnits = aiByStack[stack] || [];
    const u = used[stack] || 0;
    if (aiUnits[u]) { used[stack] = u + 1; slots.push({ ai: true, sel: sel, unit: aiUnits[u] }); }
    else slots.push({ id: groups[i] });
  }
  for (let i = k; i < groups.length; i++) slots.push({ id: groups[i] });
  slots.forEach(function (slot, ui) {
    if (slot.id) {
      map[slot.id].slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (it) { out.push(Object.assign({}, it, { order: order++ })); });
      return;
    }
    const sel = slot.sel, unit = slot.unit;
    const tasks = aiLoopTimebox(unit.tasks, cfg.minutes);
    const tpl = expLoop_template(cfg, sel);
    const stackIdx = cfg.selected.indexOf(sel);
    const topicName = aiCleanKpLabel(unit.topic || unit.point || '知识点', cfg.goal, sel.name);
    const unitName = unit.point || unit.topic || '';
    const topicKey = sel.name + '|' + topicName;
    if (!aiTopicIds[topicKey]) aiTopicIds[topicKey] = 'tp_aiw_' + runTag + '_' + (aiTopicSeq++);
    const topicId = aiTopicIds[topicKey];
    const unitId = 'u_aiw_' + runTag + '_' + ui;
    tasks.forEach(function (t, j) {
      const kind = ['learn', 'practice', 'output', 'wrap'].indexOf(t.kind) >= 0 ? t.kind : 'practice';
      seqByStack[sel.name] = (seqByStack[sel.name] || 0) + 1;
      out.push({
        id: 'it_' + runTag + '_' + ui + '_' + j, order: order++,
        stack: sel.name, stackIndex: sel.stackIndex != null ? sel.stackIndex : stackIdx, color: sel.color || 'blue',
        topicId: topicId, topic: topicName, stackTopicOrder: stackIdx, seq: seqByStack[sel.name],
        title: t.title, minutes: t.minutes, kind: kind,
        kindLabel: (tpl.labels && tpl.labels[kind]) || kind,
        unitId: unitId, unitName: unitName, typeLabel: tpl.label || ''
      });
    });
  });
  return out;
}
function aiLoopWeekFill() {
  if (typeof WIZ === 'undefined' || !WIZ || !WIZ.params || !WIZ.split || !WIZ.goal) return;
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return;
  const sig = [WIZ.goal, picked.map(function (s) { return s.name + ':' + s.weight; }).join(','), p.days, p.minutes, p.start].join('|');
  if (WIZ.aiLoopSig === sig && !WIZ.aiLoopFailed) return;
  WIZ.aiLoopSig = sig; WIZ.aiLoopFailed = false; WIZ.aiLoopBusy = true; WIZ.aiLoopDone = false;
  WIZ.aiLoopNote = 'AI 正在拆第 1 周（完成后自动替换前 7 天任务）';
  const run = ++AI_LOOP_RUN;
  const cur = function () { return (typeof Nav !== 'undefined') ? Nav.cur() : null; };
  if (cur() && cur().name === 'wizard' && WIZ.step === 3) renderView();
  const cfg = { goal: WIZ.goal, selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm, depth: 2 };
  const days = buildDays(cfg);
  const active = days.filter(function (d) { return !d.rest; });
  const weekEnd = D.key(D.addDays(D.date(p.start), 6));
  const k = active.filter(function (d) { return d.key <= weekEnd; }).length;
  if (!k) { WIZ.aiLoopBusy = false; WIZ.aiLoopNote = ''; return; }
  const quotas = expLoop_quotas(cfg, active.length);
  const seq = expLoop_sequence(cfg, quotas, active.length);
  const weekSeq = seq.slice(0, k);
  const counts = {};
  weekSeq.forEach(function (n) { counts[n] = (counts[n] || 0) + 1; });
  const stacks = picked.filter(function (s) { return counts[s.name] > 0; });
  Promise.all(stacks.map(function (sel) {
    return aiLoopAskStack(sel, counts[sel.name], cfg).then(function (units) { return { name: sel.name, units: units || [] }; });
  })).then(function (results) {
    if (run !== AI_LOOP_RUN) return;
    WIZ.aiLoopBusy = false; WIZ.aiLoopDone = true;
    const aiByStack = {}; let total = 0;
    results.forEach(function (r) { aiByStack[r.name] = r.units || []; total += (r.units || []).length; });
    if (!total) {
      WIZ.aiLoopFailed = true;
      WIZ.aiLoopNote = 'AI 第 1 周没拆成功（' + aiLastReason() + '）；当前整周保留本地示例。启动代理后重新进入第 3 步可重试';
      if (cur() && cur().name === 'wizard') renderView();
      return;
    }
    const items = aiLoopMerge(cfg, picked, weekSeq, k, aiByStack, WIZ.split.items);
    if (!items) {
      WIZ.aiLoopFailed = true; WIZ.aiLoopNote = 'AI 结果和计划对不上，已保留本地示例，请重试'; if (cur() && cur().name === 'wizard') renderView(); return;
    }
    WIZ.split.items = items;
    WIZ.split.topics = buildTopicList(items);
    WIZ.split.rounds = 1; WIZ.split.ai = true; WIZ.split.excluded = {};
    try { WIZ.split.res = pack(cfg, items); } catch (e) {}
    const fallback = results.filter(function (r) { return !r.units || !r.units.length; }).map(function (r) { return r.name; });
    WIZ.aiLoopNote = '第 1 周 ' + k + ' 个学习日已换成 AI 真实拆解' + (fallback.length ? '；' + fallback.join('、') + ' 的 AI 没拆成，保留本地示例' : '') + '；第 2 周起仍是本地示例';
    if (WIZ.preview) buildPreview();
    if (cur() && cur().name === 'wizard') renderView();
    toast('AI 第 1 周拆解完成', 'ok');
  }).catch(function (e) {
    if (run !== AI_LOOP_RUN) return;
    WIZ.aiLoopBusy = false; WIZ.aiLoopFailed = true;
    WIZ.aiLoopNote = 'AI 第 1 周没拆成功（' + aiLastReason() + '）；当前保留本地示例';
    if (cur() && cur().name === 'wizard') renderView();
  });
}

/* 整份计划 AI 生成：并发 2 个栈，期间保持加载树 + 进度条，全部拆完才一次性替换 */
function aiLoopPlanStart() {
  if (typeof WIZ === 'undefined' || !WIZ || !WIZ.params || !WIZ.goal) return;
  const p = WIZ.params;
  const picked = WIZ.pickedStacks();
  if (!picked.length) return;
  WIZ.split = null; WIZ.preview = null;
  const cfg = { goal: WIZ.goal, selected: picked, start: p.start, days: p.days, restDays: p.restDays.slice(), minutes: p.minutes, rhythm: p.rhythm, depth: 2 };
  const days = buildDays(cfg);
  const active = days.filter(function (d) { return !d.rest; });
  const quotas = expLoop_quotas(cfg, active.length);
  const seq = expLoop_sequence(cfg, quotas, active.length);
  const counts = quotas;
  const stacks = picked.filter(function (s) { return (counts[s.name] || 0) > 0; });
  const totalUnits = Math.max(1, picked.reduce(function (a, s) { return a + (counts[s.name] || 0); }, 0));
  const unitDone = {};
  const activeStacks = {};
  picked.forEach(function (s) { unitDone[s.name] = 0; });
  WIZ.loading = false; WIZ.aiSplitState = 'loading'; WIZ.aiSplitFail = '';
  WIZ.aiSplitKps = {};
  WIZ.aiLoopBusy = true; WIZ.aiLoopDone = false; WIZ.aiLoopFailed = false;
  const waitInfo = aiLoopWaitInfo(active.length, p.minutes);
  /* 当前小程序同一套 loading 数据：已完成学习单元 / 总学习单元 + 每栈进度 + 正在拆的栈 */
  WIZ.aiSplitProgress = { phase: 'stack', done: 0, total: totalUnits, picked: picked.length, quotas: counts, byStack: unitDone, active: activeStacks };
  const run = ++AI_LOOP_RUN;
  const cur = function () { return (typeof Nav !== 'undefined') ? Nav.cur() : null; };
  const syncProgress = function () {
    let done = 0;
    picked.forEach(function (s) { done += Math.min(counts[s.name] || 0, unitDone[s.name] || 0); });
    WIZ.aiSplitProgress.done = done;
    if (run === AI_LOOP_RUN) { try { updateSplitLoading(WIZ.aiSplitProgress); } catch (e) {} }
  };
  aiLoopWaitStart(waitInfo);
  if (cur() && cur().name === 'wizard' && WIZ.step === 3) renderView();
  const results = []; let next = 0, doneN = 0;
  function worker() {
    if (run !== AI_LOOP_RUN || next >= stacks.length) return Promise.resolve();
    const sel = stacks[next++];
    activeStacks[sel.name] = true;
    syncProgress();
    return aiLoopAskStackBatched(sel, counts[sel.name] || 1, cfg, function (batchUnits) {
      if (run !== AI_LOOP_RUN) return;
      unitDone[sel.name] = Math.min(counts[sel.name] || 0, (batchUnits || []).length);
      syncProgress();
    }).then(function (units) {
      activeStacks[sel.name] = false;
      unitDone[sel.name] = Math.min(counts[sel.name] || 0, (units || []).length);
      syncProgress();
      results.push({ name: sel.name, units: units || [] });
      doneN++;
      WIZ.aiSplitKps[sel.name] = (units || []).slice(0, 2).map(function (u) { return { name: u.point || u.topic || '知识点' }; });
      return worker();
    });
  }
  Promise.all([worker(), worker()]).then(function () {
    if (run !== AI_LOOP_RUN) return;
    picked.forEach(function (s) { unitDone[s.name] = Math.min(counts[s.name] || 0, unitDone[s.name] || 0); });
    let doneAll = 0;
    picked.forEach(function (s) { doneAll += Math.min(counts[s.name] || 0, unitDone[s.name] || 0); });
    WIZ.aiSplitProgress.done = doneAll;
    if (run === AI_LOOP_RUN) { try { updateSplitLoading(WIZ.aiSplitProgress); } catch (e) {} }
    const aiByStack = {}; let total = 0;
    results.forEach(function (r) { aiByStack[r.name] = r.units || []; total += (r.units || []).length; });
    WIZ.aiLoopBusy = false; WIZ.aiLoopDone = true; aiLoopWaitStop();
    if (!WIZ.split) ensureSplit();
    if (!total) {
      WIZ.aiLoopFailed = true; WIZ.aiSplitState = 'fail'; WIZ.aiSplitFail = aiLastReason();
      WIZ.aiLoopNote = 'AI 没拆成功（' + aiLastReason() + '），当前是本地示例；启动代理后点重试';
      if (cur() && cur().name === 'wizard') renderView();
      return;
    }
    const oldUnits = WIZ.split.items.slice().sort(function (a, b) { return a.order - b.order; });
    const ids = [];
    oldUnits.forEach(function (it) { if (it.unitId && ids.indexOf(it.unitId) < 0) ids.push(it.unitId); });
    const items = aiLoopMerge(cfg, picked, seq, ids.length, aiByStack, WIZ.split.items);
    if (!items) { WIZ.aiSplitState = 'fail'; WIZ.aiSplitFail = 'AI 结果无法匹配计划'; WIZ.aiLoopFailed = true; if (cur() && cur().name === 'wizard') renderView(); return; }
    WIZ.split.items = items;
    WIZ.split.topics = buildTopicList(items);
    WIZ.split.rounds = 1; WIZ.split.ai = true; WIZ.split.excluded = {};
    try { WIZ.split.res = pack(cfg, items); } catch (e) {}
    const fallback = results.filter(function (r) { return !r.units || !r.units.length; }).map(function (r) { return r.name; });
    WIZ.aiLoopNote = '整份计划 ' + active.length + ' 个学习日由 AI 拆解' + (fallback.length ? '；' + fallback.join('、') + ' 拆失败，保留本地示例' : '');
    WIZ.aiSplitState = 'done';
    WIZ.aiSplitProgress = { phase: 'done', done: totalUnits, total: totalUnits };
    if (WIZ.preview) buildPreview();
    if (cur() && cur().name === 'wizard') renderView();
    toast('AI 拆解完成 · 整份计划已生成', 'ok');
  }).catch(function (e) {
    if (run !== AI_LOOP_RUN) return;
    WIZ.aiLoopBusy = false; WIZ.aiLoopFailed = true; aiLoopWaitStop(); if (!WIZ.split) ensureSplit(); WIZ.aiSplitState = 'fail'; WIZ.aiSplitFail = aiLastReason();
    WIZ.aiLoopNote = 'AI 没拆成功（' + aiLastReason() + '），当前是本地示例';
    if (cur() && cur().name === 'wizard') renderView();
  });
}

const WIZ_WAIT_QUOTES = ['可以去看一会电视了', '可以去烧一壶水了', '可以去冰箱里拿小零食出来了', '可以伸个懒腰再回来', '可以回来看看树长到哪了'];
/* 预设等待时长 + 轮播小语录（不随进度变化） */
function aiLoopWaitInfo(activeDays, minutes) {
  const hours = Math.max(0.1, Math.round(activeDays * minutes / 6) / 10);
  let wait = 1;
  if (hours > 240) wait = 15; else if (hours > 160) wait = 12; else if (hours > 100) wait = 8; else if (hours > 60) wait = 5; else if (hours > 30) wait = 3; else if (hours > 10) wait = 2;
  return { hours: hours, minutes: wait };
}
function aiLoopWaitStop() {
  if (WIZ && WIZ.aiWaitTimer) { clearInterval(WIZ.aiWaitTimer); WIZ.aiWaitTimer = null; }
  if (typeof splitTreeStop === 'function') splitTreeStop();
}
function aiLoopWaitStart(info) {
  aiLoopWaitStop();
  if (!WIZ) return;
  WIZ.aiWait = info;
  WIZ.aiWaitQuoteIdx = 0;
  const quotes = WIZ_WAIT_QUOTES.slice();
  let qi = 0;
  const paint = function () {
    const qel = document.getElementById('aiWaitQuote');
    if (qel) qel.textContent = quotes[qi % quotes.length];
  };
  paint();
  WIZ.aiWaitTimer = setInterval(function () {
    if (!WIZ || (WIZ.aiSplitState !== 'loading' && !WIZ.loading)) {
      if (WIZ && WIZ.aiWaitTimer) { clearInterval(WIZ.aiWaitTimer); WIZ.aiWaitTimer = null; }
      return;
    }
    qi = (qi + 1) % quotes.length;
    WIZ.aiWaitQuoteIdx = qi;
    paint();
  }, 30000);
}