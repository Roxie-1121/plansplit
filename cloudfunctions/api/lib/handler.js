/* api 云函数的核心逻辑（与 wx-server-sdk 解耦，便于单测） */
const { PLANSPLIT_KB } = require('./kb');
const { buildChatSystem, NAME_SYS, STACKS_SYS, SPLIT_SYS, STEPS_SYS, UNITS_SYS } = require('./prompts');
const { buildChatUserData, cnDate } = require('./data');

const LIMIT_CHAT_PER_DAY = 10;
const LIMIT_AI_OTHER_PER_DAY = 150;
const LIMIT_AI_PLANS_PER_DAY = 5; /* 每人每天最多 5 个新计划由 AI 拆解；同一 planToken 的批次/重试不重复计 */
const PLAN_PENDING_TTL = 15 * 60 * 1000; /* 计划生成进行中的临时预留时间，失败会主动释放，异常中断最多占用 15 分钟 */
const STATE_MAX_BYTES = 800 * 1024;
const CHAT_TEXT_MAX = 120;
const GOAL_MAX = 60;

function cleanText(v, max) {
  let s = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim();
  if (s.length > max) s = s.slice(0, max);
  return s;
}
function getUsed(user, kind, today) {
  if (!user) return 0;
  if (kind === 'chat') return user.chatDate === today ? (user.chatUsed || 0) : 0;
  return user.aiDate === today ? (user.aiUsed || 0) : 0;
}
function setUsed(user, kind, today, n) {
  if (kind === 'chat') { user.chatDate = today; user.chatUsed = n; }
  else { user.aiDate = today; user.aiUsed = n; }
}
function parseModelJSON(text) {
  if (!text) return null;
  let s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch (e) { return null; }
}
function normalizeName(raw) {
  let n = String(raw === undefined || raw === null ? '' : raw).replace(/[。，、！？!?,.'"\s“”‘’：:；;·《》〈〉【】『』「」\[\]（）()]/g, '').trim();
  if (!n) return '';
  return n.slice(0, 7);
}
function authOptions(event) {
  if (!Array.isArray(event.history)) return [];
  /* 只带用户 / 阿拆的对话（系统提示行如「额度用完」不进上下文），最多 6 条 */
  return event.history.filter(function (x) { return x && (x.who === 'me' || x.who === 'az'); }).slice(-6).map(function (h) {
    return {
      who: h.who === 'me' ? 'me' : 'az',
      text: String(h.text === undefined || h.text === null ? '' : h.text).replace(/<[^>]+>/g, '').slice(0, 120)
    };
  });
}
function errName(out) {
  if (!out) return 'unknown';
  if (out.kind === 'nokey') return 'NO_KEY';
  if (out.kind === 'timeout') return 'TIMEOUT';
  if (out.kind === 'ratelimit') return 'RATELIMIT';
  if (out.kind === 'blocked') return 'BLOCKED';
  if (out.kind === 'http') return 'HTTP_' + (out.status || '?');
  if (out.kind === 'empty') return 'EMPTY';
  return out.kind || 'MODEL_ERROR';
}

const DEV_QUOTA_LIMIT = 9999;
function isDevBypass(openid) {
  const flag = String(process.env.DEV_BYPASS || '').trim().toLowerCase();
  if (flag === '1' || flag === 'true') return true;
  const list = String(process.env.DEV_OPENIDS || '').split(/[\s,]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  return list.indexOf(String(openid || '')) >= 0;
}

const BAD_GOAL_RE = /(炸弹|爆炸物|制毒|毒品|吸毒|枪支|枪械|杀人|自杀|色情|嫖|赌博|博彩|诈骗|洗钱|盗窃|盗号|黑客|木马|病毒制作|恐怖袭击|报复社会)/;

/* ---- AI 拆解结果清洗（不信任模型输出，全部有界） ---- */
function sanitizeStackList(raw) {
  const out = []; const seen = {};
  (Array.isArray(raw) ? raw : []).forEach(function (s) {
    if (!s || typeof s.name !== 'string') return;
    const name = cleanText(s.name, 16).replace(/[「」『』【】《》·]/g, '');
    if (!name || seen[name] || out.length >= 5) return;
    seen[name] = 1;
    let w = Number(s.w != null ? s.w : s.weight);
    if (!isFinite(w) || w <= 0) w = 0;
    const topics = (Array.isArray(s.topics) ? s.topics : []).slice(0, 6)
      .map(function (t) { return cleanText(typeof t === 'string' ? t : (t && t.name), 18); })
      .filter(Boolean);
    out.push({ name: name, w: w, topics: topics });
  });
  if (!out.length) return [];
  const sum = out.reduce(function (a, x) { return a + x.w; }, 0);
  if (sum > 0) out.forEach(function (x) { x.weight = Math.max(1, Math.round(x.w / sum * 100)); });
  else out.forEach(function (x) { x.weight = Math.round(100 / out.length); });
  const diff = 100 - out.reduce(function (a, x) { return a + x.weight; }, 0);
  if (diff) out[0].weight += diff;
  return out.map(function (x) { return { name: x.name, weight: x.weight, topics: x.topics }; });
}

function sanitizeSplit(raw, maxTasks) {
  if (!raw || raw.valid === false) return null;
  const topics = []; const seen = {};
  (Array.isArray(raw.topics) ? raw.topics : []).forEach(function (t) {
    const name = cleanText(typeof t === 'string' ? t : (t && t.name), 16);
    if (!name || seen[name] || topics.length >= 8) return;
    seen[name] = 1;
    const pts = (t && Array.isArray(t.points) ? t.points : []).map(function (p) { return cleanText(p, 28); }).filter(Boolean).slice(0, 6);
    topics.push({ name: name, points: pts });
  });
  if (!topics.length) return null;
  const cap = Math.max(6, Math.min(14, Number(maxTasks) || 12));
  const tasks = [];
  (Array.isArray(raw.tasks) ? raw.tasks : []).forEach(function (t) {
    if (tasks.length >= cap || !t || typeof t.title !== 'string') return;
    const title = cleanText(t.title, 36);
    if (!title) return;
    let tn = cleanText(t.topic, 16);
    if (tn && !seen[tn] && topics.length < 10) { seen[tn] = 1; topics.push({ name: tn, points: [] }); }
    if (!tn || !seen[tn]) tn = topics[0].name;
    let m = Math.round(Number(t.minutes));
    if (!isFinite(m) || m <= 0) m = 20;
    m = Math.max(5, Math.min(45, m));
    tasks.push({ topic: tn, title: title, minutes: m });
  });
  if (tasks.length < 3) return null;
  return { topics: topics, tasks: tasks };
}

function sanitizeSteps(raw) {
  if (!raw || raw.valid === false) return null;
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .filter(function (s) { return typeof s === 'string' && s.trim(); })
    .map(function (s) { return cleanText(s, 40); }).slice(0, 3);
  if (steps.length !== 3) return null;
  const intro = (raw.intro && typeof raw.intro === 'string') ? cleanText(raw.intro, 40) : '';
  return { intro: intro || '换个思路拆了一版：', steps: steps };
}

const MUSIC_TERMS_RE = /(节拍器|bpm|拍子|伴奏)/i;
const MUSIC_GOAL_RE = /吉他|钢琴|声乐|唱歌|乐器|节拍|尤克里里|贝斯|架子鼓|乐理|编曲|弹唱|萨克斯|小提琴/;
function unitsMusicGoal(event, goal, stackName) {
  if (event && typeof event.isMusic === 'boolean') return event.isMusic;
  return MUSIC_GOAL_RE.test(String(goal || '') + ' ' + String(stackName || '') + ' ' + String((event && event.typeLabel) || ''));
}
function validateUnits(units, isMusic) {
  const issues = [];
  (units || []).forEach(function (u, i) {
    const seen = {};
    (u.tasks || []).forEach(function (t) {
      const title = String((t && t.title) || '');
      if (!title) return;
      if (seen[title]) issues.push('单元 ' + (i + 1) + ' 有重复标题「' + title + '」');
      seen[title] = 1;
      if (/\d+\s*分钟|几分钟/.test(title)) issues.push('标题「' + title + '」不要写分钟');
      if (!isMusic && MUSIC_TERMS_RE.test(title)) issues.push('非音乐类目标不要出现节拍器/bpm/拍子/伴奏：标题「' + title + '」');
    });
  });
  return issues;
}

async function handleApi(deps) {
  const event = (deps && deps.event) || {};
  const openid = deps.openid;
  const getDoc = deps.getDoc, setDoc = deps.setDoc, glm = deps.glm;
  const now = deps.now || { ms: function () { return Date.now(); }, cnDate: function () { return cnDate(Date.now()); } };
  const ms = now.ms();
  const today = now.cnDate();
  const action = event.action;
  if (!openid) return { ok: false, error: 'NO_OPENID' };
  const devMode = isDevBypass(openid);

  function freshUser() {
    return {
      openid: openid, createdAt: ms, lastSeenAt: ms,
      chatDate: today, chatUsed: 0, aiDate: today, aiUsed: 0,
      planDate: today, planUsed: 0, planTokens: [], planPending: []
    };
  }
  function ensureUser(user) {
    if (!user) user = freshUser();
    if (!Array.isArray(user.planTokens)) user.planTokens = [];
    if (!Array.isArray(user.planPending)) user.planPending = [];
    if (typeof user.planUsed !== 'number') user.planUsed = 0;
    return user;
  }
  /* 用户文档写操作统一走 CAS（生产）或内存回退（单测）。mutator 返回 { write, user, value }。 */
  async function withUser(mutator) {
    if (deps && typeof deps.mutateUserAtomic === 'function') return await deps.mutateUserAtomic(openid, mutator);
    const cur = await getDoc('users', openid);
    const copy = cur ? JSON.parse(JSON.stringify(cur)) : null;
    const out = await mutator(copy);
    if (!out) return null;
    if (out.write) await setDoc('users', openid, out.user || copy);
    return out.value;
  }

  function resetPlanDay(user) {
    if (!user) return;
    if (!user.planDate || user.planDate !== today) {
      user.planDate = today;
      user.planUsed = 0;
      user.planTokens = [];
      user.planPending = [];
    }
    if (!Array.isArray(user.planTokens)) user.planTokens = [];
    if (!Array.isArray(user.planPending)) user.planPending = [];
    if (typeof user.planUsed !== 'number') user.planUsed = 0;
  }
  function cleanPlanPending(user) {
    if (!user || !Array.isArray(user.planPending)) return;
    user.planPending = user.planPending.filter(function (p) {
      return p && p.token && Number(p.expiresAt) > ms;
    });
  }
  function planQuotaOf(user) {
    resetPlanDay(user);
    cleanPlanPending(user);
    const used = (user && user.planUsed) || 0;
    const pending = user && Array.isArray(user.planPending) ? user.planPending.length : 0;
    return { date: today, limit: LIMIT_AI_PLANS_PER_DAY, used: used, pending: pending, left: Math.max(0, LIMIT_AI_PLANS_PER_DAY - used - pending) };
  }
  /* 计划额度：成功生成一批才计入；生成中的 token 先预留，失败释放，避免并发超发和重复计费。 */
  async function planGate(planToken) {
    if (devMode) return { ok: true };
    return await withUser(function (user) {
      user = ensureUser(user);
      resetPlanDay(user);
      cleanPlanPending(user);
      if (user.planTokens.indexOf(planToken) >= 0) return { write: false, value: { ok: true } };
      const pending = user.planPending.find(function (p) { return p.token === planToken; });
      if (pending) {
        pending.expiresAt = ms + PLAN_PENDING_TTL;
        return { write: true, user: user, value: { ok: true } };
      }
      if ((user.planUsed || 0) + user.planPending.length >= LIMIT_AI_PLANS_PER_DAY) {
        return { write: false, value: { ok: false, error: 'AI_PLAN_DAILY_LIMIT', limit: LIMIT_AI_PLANS_PER_DAY, used: user.planUsed || 0, left: 0 } };
      }
      user.planPending.push({ token: planToken, expiresAt: ms + PLAN_PENDING_TTL });
      return { write: true, user: user, value: { ok: true } };
    });
  }
  async function releasePlan(planToken) {
    if (devMode) return;
    await withUser(function (user) {
      if (!user) return { write: false, value: { ok: true } };
      resetPlanDay(user);
      cleanPlanPending(user);
      if (user.planTokens.indexOf(planToken) >= 0) return { write: false, value: { ok: true } };
      const before = user.planPending.length;
      user.planPending = user.planPending.filter(function (p) { return p.token !== planToken; });
      if (user.planPending.length === before) return { write: false, value: { ok: true } };
      return { write: true, user: user, value: { ok: true } };
    });
  }
  async function releasePlanSafe(planToken) {
    try { await releasePlan(planToken); } catch (e) { console.warn('[plan release]', e); }
  }
  /* 只有这个计划至少成功生成过一批 AI 单元，才计入当天的 5 个计划额度 */
  async function markPlanSuccess(planToken) {
    if (devMode) return;
    await withUser(function (user) {
      user = ensureUser(user);
      resetPlanDay(user);
      cleanPlanPending(user);
      user.planPending = user.planPending.filter(function (p) { return p.token !== planToken; });
      if (user.planTokens.indexOf(planToken) < 0) {
        user.planTokens.push(planToken);
        user.planUsed = (user.planUsed || 0) + 1;
      }
      user.lastSeenAt = ms;
      return { write: true, user: user, value: { ok: true } };
    });
  }
  async function chargeAi() {
    if (devMode) return { ok: true, used: 0, left: DEV_QUOTA_LIMIT, dev: true };
    return await withUser(function (user) {
      user = ensureUser(user);
      resetPlanDay(user);
      const usedAi = getUsed(user, 'ai', today);
      if (usedAi >= LIMIT_AI_OTHER_PER_DAY) return { write: false, value: { ok: false, error: 'AI_DAILY_LIMIT' } };
      setUsed(user, 'ai', today, usedAi + 1);
      user.lastSeenAt = ms;
      return { write: true, user: user, value: { ok: true, used: usedAi + 1, left: Math.max(0, LIMIT_AI_OTHER_PER_DAY - (usedAi + 1)) } };
    });
  }

  if (action === 'login') {
    const info = await withUser(function (user) {
      user = ensureUser(user);
      user.lastSeenAt = ms;
      resetPlanDay(user);
      cleanPlanPending(user);
      const usedChatNow = getUsed(user, 'chat', today);
      const usedAiNow = getUsed(user, 'ai', today);
      return {
        write: true, user: user,
        value: { createdAt: user.createdAt || ms, usedChat: usedChatNow, usedAi: usedAiNow, planQuota: planQuotaOf(user) }
      };
    });
    const st = await getDoc('states', openid);
    return {
      ok: true, openid: openid, createdAt: info.createdAt,
      serverTime: ms, today: today,
      quota: { date: today, limit: devMode ? DEV_QUOTA_LIMIT : LIMIT_CHAT_PER_DAY, used: devMode ? 0 : info.usedChat, left: devMode ? DEV_QUOTA_LIMIT : Math.max(0, LIMIT_CHAT_PER_DAY - info.usedChat) },
      aiQuota: { date: today, limit: devMode ? DEV_QUOTA_LIMIT : LIMIT_AI_OTHER_PER_DAY, used: devMode ? 0 : info.usedAi, left: devMode ? DEV_QUOTA_LIMIT : Math.max(0, LIMIT_AI_OTHER_PER_DAY - info.usedAi) },
      planQuota: devMode ? { date: today, limit: DEV_QUOTA_LIMIT, used: 0, pending: 0, left: DEV_QUOTA_LIMIT } : info.planQuota,
      devBypass: devMode,
      state: st ? { rev: st.rev || 0, updatedAt: st.updatedAt || 0, size: st.size || 0, schemaVersion: st.schemaVersion || 0 } : null
    };
  }

  if (action === 'state.get') {
    const st = await getDoc('states', openid);
    if (!st) return { ok: true, rev: 0, state: null, updatedAt: 0, schemaVersion: 0 };
    return { ok: true, rev: st.rev || 0, state: st.state || {}, updatedAt: st.updatedAt || 0, schemaVersion: st.schemaVersion || 0 };
  }

  if (action === 'state.save') {
    const state = event.state;
    if (!state || typeof state !== 'object' || Array.isArray(state)) return { ok: false, error: 'BAD_STATE' };
    let json = '';
    try { json = JSON.stringify(state); } catch (e) { return { ok: false, error: 'BAD_STATE' }; }
    const size = Buffer.byteLength(json, 'utf8');
    if (size > STATE_MAX_BYTES) return { ok: false, error: 'STATE_TOO_LARGE', size: size, max: STATE_MAX_BYTES };
    const schemaVersion = Number(state.schemaVersion) || 0;
    if (deps && typeof deps.saveStateAtomic === 'function') {
      const saved = await deps.saveStateAtomic({ openid: openid, expectedRev: event.rev, state: state, size: size, schemaVersion: schemaVersion, ms: ms });
      if (saved && saved.conflict) return { ok: false, error: 'REV_CONFLICT', rev: saved.rev, updatedAt: saved.updatedAt || 0 };
      return { ok: true, rev: saved.rev, updatedAt: saved.updatedAt, size: saved.size || size };
    }
    const cur = await getDoc('states', openid);
    const curRev = cur ? (Number(cur.rev) || 0) : 0;
    if (event.rev !== undefined && event.rev !== null && Number(event.rev) !== curRev) {
      return { ok: false, error: 'REV_CONFLICT', rev: curRev, updatedAt: cur ? (cur.updatedAt || 0) : 0 };
    }
    const rev = curRev + 1;
    await setDoc('states', openid, { openid: openid, rev: rev, state: state, size: size, schemaVersion: schemaVersion, updatedAt: ms });
    return { ok: true, rev: rev, updatedAt: ms, size: size };
  }

  if (action === 'ai.chat') {
    const text = cleanText(event.text, CHAT_TEXT_MAX);
    if (!text) return { ok: false, error: 'EMPTY' };
    const chatLimit = devMode ? DEV_QUOTA_LIMIT : LIMIT_CHAT_PER_DAY;
    const charge = await withUser(function (user) {
      user = ensureUser(user);
      if (devMode) { user.chatDate = today; user.chatUsed = 0; user.aiDate = today; user.aiUsed = 0; }
      const usedChat = getUsed(user, 'chat', today);
      const usedAi = getUsed(user, 'ai', today);
      if (usedChat >= chatLimit) {
        return { write: false, value: { ok: true, limited: true, reason: 'CHAT_DAILY_LIMIT', reply: null, limit: chatLimit, used: usedChat, left: 0 } };
      }
      if (usedAi >= LIMIT_AI_OTHER_PER_DAY) {
        return { write: false, value: { ok: true, limited: true, reason: 'AI_DAILY_LIMIT', reply: null, limit: chatLimit, used: usedChat, left: Math.max(0, chatLimit - usedChat) } };
      }
      /* 先计次再调用：即使超时/失败也不会突破每日上限 */
      setUsed(user, 'chat', today, usedChat + 1);
      setUsed(user, 'ai', today, usedAi + 1);
      user.lastSeenAt = ms;
      const leftAfter = Math.max(0, chatLimit - (usedChat + 1));
      return { write: true, user: user, value: { ok: true, usedChat: usedChat + 1, usedAi: usedAi + 1, left: leftAfter } };
    });
    if (charge && charge.limited) return charge;

    const st = await getDoc('states', openid);
    const state = (st && st.state) || {};
    const leftAfter = charge.left;
    const data = buildChatUserData(state, { today: today, quota: { limit: chatLimit, used: charge.usedChat, left: leftAfter } });
    const history = authOptions(event);
    const histText = history.map(function (h) { return (h.who === 'me' ? '用户：' : '阿拆：') + h.text; }).join('\n');
    const system = buildChatSystem({ kb: PLANSPLIT_KB, data: data, histText: histText });
    const out = await glm({ system: system, user: '用户说：' + text, maxTokens: 600, temperature: 0.6, timeoutMs: 45000 });
    if (!out || !out.ok) {
      return { ok: true, reply: null, limited: false, limit: chatLimit, used: charge.usedChat, left: leftAfter, error: errName(out) };
    }
    const parsed = parseModelJSON(out.content);
    const reply = parsed && typeof parsed.reply === 'string' ? parsed.reply.trim().slice(0, 300) : '';
    if (!reply) {
      return { ok: true, reply: null, limited: false, limit: chatLimit, used: charge.usedChat, left: leftAfter, error: 'BAD_REPLY' };
    }
    return { ok: true, reply: reply, limited: false, limit: chatLimit, used: charge.usedChat, left: leftAfter };
  }

  if (action === 'ai.name') {
    const goal = cleanText(event.goal, GOAL_MAX);
    if (goal.length < 2) return { ok: false, error: 'BAD_GOAL' };
    const q = await chargeAi();
    if (!q.ok) return { ok: false, error: q.error };
    const stacks = (Array.isArray(event.stacks) ? event.stacks : []).slice(0, 5).map(function (s) { return String(s).slice(0, 20); });
    const out = await glm({
      system: NAME_SYS,
      user: '学习目标：' + goal + (stacks.length ? '\n知识栈：' + stacks.join('、') : ''),
      maxTokens: 60, temperature: 0.5, timeoutMs: 20000
    });
    if (!out || !out.ok) return { ok: false, error: errName(out) };
    const parsed = parseModelJSON(out.content);
    const name = parsed && typeof parsed.name === 'string' ? normalizeName(parsed.name) : '';
    return { ok: true, name: name, aiUsed: q.used, aiLeft: q.left };
  }

  if (action === 'ai.stacks') {
    const goal = cleanText(event.goal, GOAL_MAX);
    if (goal.length < 2) return { ok: false, error: 'BAD_GOAL' };
    if (BAD_GOAL_RE.test(goal)) return { ok: true, valid: false, reason: 'BLOCKED' };
    const q = await chargeAi();
    if (!q.ok) return q;
    const out = await glm({ system: STACKS_SYS, user: '学习目标：' + goal, maxTokens: 700, temperature: 0.6, timeoutMs: 30000 });
    if (!out || !out.ok) {
      const k = errName(out);
      if (k === 'BLOCKED') return { ok: true, valid: false, reason: 'BLOCKED', aiUsed: q.used, aiLeft: q.left };
      return { ok: false, error: k, aiUsed: q.used, aiLeft: q.left };
    }
    const parsed = parseModelJSON(out.content);
    if (!parsed || parsed.valid === false) {
      return { ok: true, valid: false, reason: parsed && parsed.valid === false ? 'INVALID_GOAL' : 'BAD_REPLY', aiUsed: q.used, aiLeft: q.left };
    }
    const stacks = sanitizeStackList(parsed.stacks);
    if (stacks.length < 2) return { ok: true, valid: false, reason: 'BAD_REPLY', aiUsed: q.used, aiLeft: q.left };
    return { ok: true, valid: true, stacks: stacks, aiUsed: q.used, aiLeft: q.left };
  }

  if (action === 'ai.split') {
    const goal = cleanText(event.goal, GOAL_MAX);
    const stackName = cleanText(event.stackName, 20);
    if (goal.length < 2 || !stackName) return { ok: false, error: 'BAD_INPUT' };
    if (BAD_GOAL_RE.test(goal)) return { ok: true, valid: false, reason: 'BLOCKED' };
    const weight = Math.max(1, Math.min(100, Math.round(Number(event.weight) || 20)));
    const targetMinutes = Math.max(30, Math.min(4000, Math.round(Number(event.targetMinutes) || 300)));
    const dailyMinutes = Math.max(30, Math.min(160, Math.round(Number(event.dailyMinutes) || 60)));
    const maxTasks = Math.max(6, Math.min(14, Math.round(Number(event.maxTasks) || 12)));
    const q = await chargeAi();
    if (!q.ok) return q;
    const out = await glm({
      system: SPLIT_SYS,
      user: JSON.stringify({
        学习目标: goal, 知识栈: stackName, 权重: weight,
        每日投入分钟: dailyMinutes, 这一栈要覆盖的分钟数: targetMinutes, 最多任务数: maxTasks
      }),
      maxTokens: 1400, temperature: 0.7, timeoutMs: 45000
    });
    if (!out || !out.ok) {
      const k = errName(out);
      if (k === 'BLOCKED') return { ok: true, valid: false, reason: 'BLOCKED', aiUsed: q.used, aiLeft: q.left };
      return { ok: false, error: k, aiUsed: q.used, aiLeft: q.left };
    }
    const data = sanitizeSplit(parseModelJSON(out.content), maxTasks);
    if (!data) return { ok: false, error: 'BAD_REPLY', aiUsed: q.used, aiLeft: q.left };
    return { ok: true, valid: true, stack: stackName, topics: data.topics, tasks: data.tasks, aiUsed: q.used, aiLeft: q.left };
  }

  if (action === 'ai.units') {
    const goal = cleanText(event.goal, GOAL_MAX);
    const stackName = cleanText(event.stackName, 20);
    if (goal.length < 2 || !stackName) return { ok: false, error: 'BAD_INPUT' };
    if (BAD_GOAL_RE.test(goal)) return { ok: true, valid: false, reason: 'BLOCKED' };
    const need = Math.max(1, Math.min(3, Math.round(Number(event.units) || 3)));
    const dailyMinutes = Math.max(30, Math.min(160, Math.round(Number(event.dailyMinutes) || 90)));
    const offset = Math.max(0, Math.min(200, Math.round(Number(event.offset) || 0)));
    const refPoints = (Array.isArray(event.refPoints) ? event.refPoints : []).slice(0, 12).map(function (p) { return cleanText(p, 30); }).filter(Boolean);
    const prevPoints = (Array.isArray(event.prevPoints) ? event.prevPoints : []).slice(-8).map(function (p) { return cleanText(p, 30); }).filter(Boolean);
    const kindLabels = (event.kindLabels && typeof event.kindLabels === 'object') ? event.kindLabels : {};
    const planToken = cleanText(event.planToken, 80) || ('legacy_' + stackName + '_' + offset + '_' + today);
    const musicGoal = unitsMusicGoal(event, goal, stackName);
    const gate = await planGate(planToken);
    if (!gate.ok) return gate;
    const q = await chargeAi();
    if (!q.ok) { await releasePlanSafe(planToken); return q; }
    const user = JSON.stringify({
      学习目标: goal, 知识栈: stackName, 每日投入分钟: dailyMinutes, 本批单元数: need,
      从第几个学习单元开始: offset + 1, 参考知识点: refPoints, 前面已生成的知识点: prevPoints,
      类型标签: cleanText(event.typeLabel, 20), 步骤标签: {
        learn: cleanText(kindLabels.learn, 20), practice: cleanText(kindLabels.practice, 20),
        output: cleanText(kindLabels.output, 20), wrap: cleanText(kindLabels.wrap, 20)
      }
    });
    const system = UNITS_SYS + '\n本次学习目标的类型是「' + (cleanText(event.typeLabel, 20) || '通用') + '」；' + (musicGoal ? '这是音乐/节奏类目标，必要时可以使用节拍器/bpm/拍子等术语。' : '这不是音乐/节奏类目标，禁止出现节拍器/bpm/拍子/伴奏等术语。');
    let out;
    try { out = await glm({ system: system, user: user, maxTokens: 2600, temperature: 0.7, timeoutMs: 50000 }); }
    catch (e) { await releasePlanSafe(planToken); throw e; }
    if (!out || !out.ok) {
      await releasePlanSafe(planToken);
      const k = errName(out);
      if (k === 'BLOCKED') return { ok: true, valid: false, reason: 'BLOCKED', aiUsed: q.used, aiLeft: q.left };
      return { ok: false, error: k, aiUsed: q.used, aiLeft: q.left };
    }
    const units = sanitizeUnits(parseModelJSON(out.content), need);
    if (!units) { await releasePlanSafe(planToken); return { ok: false, error: 'BAD_REPLY', aiUsed: q.used, aiLeft: q.left }; }
    const unitIssues = validateUnits(units, musicGoal);
    if (unitIssues.length) { await releasePlanSafe(planToken); return { ok: false, error: 'BAD_OUTPUT', issues: unitIssues.slice(0, 6), aiUsed: q.used, aiLeft: q.left }; }
    await markPlanSuccess(planToken);
    return { ok: true, valid: true, stack: stackName, units: units, aiUsed: q.used, aiLeft: q.left };
  }

  if (action === 'ai.steps') {
    const title = cleanText(event.title, 60);
    if (!title) return { ok: false, error: 'BAD_INPUT' };
    const q = await chargeAi();
    if (!q.ok) return q;
    const prev = (Array.isArray(event.prevVersions) ? event.prevVersions : []).slice(-3).map(function (v) {
      return (Array.isArray(v) ? v : []).map(function (s) { return cleanText(s, 36); }).slice(0, 3);
    });
    const user = JSON.stringify({
      任务: title, 所属知识点: cleanText(event.topic, 30), 知识栈: cleanText(event.stack, 30),
      预计分钟: Math.max(1, Math.min(240, Math.round(Number(event.minutes) || 20))),
      拆法: cleanText(event.style, 20),
      第几版: Math.max(1, Math.min(9, Math.round(Number(event.round) || 1))),
      之前版本: prev
    });
    const out = await glm({ system: STEPS_SYS, user: user, maxTokens: 500, temperature: 0.7, timeoutMs: 30000 });
    if (!out || !out.ok) return { ok: false, error: errName(out), aiUsed: q.used, aiLeft: q.left };
    const data = sanitizeSteps(parseModelJSON(out.content));
    if (!data) return { ok: false, error: 'BAD_REPLY', aiUsed: q.used, aiLeft: q.left };
    return { ok: true, intro: data.intro, steps: data.steps, aiUsed: q.used, aiLeft: q.left };
  }

  return { ok: false, error: 'UNKNOWN_ACTION' };
}

function cleanTaskTitle(v) {
  let s = cleanText(v, 36);
  const labels = ['看范例', '拆/试一下', '反复练', '录一段', '看示范', '收尾', '学一点', '动手练', '做出来', '收个尾', '先听懂', '跟读/造句', '开口说出来', '弄懂', '举例/练习', '讲清楚', '做一版'];
  labels.sort(function (a, b) { return b.length - a.length; });
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < labels.length; i++) {
      if (s.indexOf(labels[i]) === 0) { s = s.slice(labels[i].length).replace(/^[\s：:·\-—、.]+/, ''); break; }
    }
  }
  s = s.replace(/[，,、；;]?\s*\d+\s*分钟/g, '').replace(/几分钟/g, '').replace(/\s*分钟/g, '');
  return s.replace(/[，,、；;：:]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
}
function sanitizeUnits(raw, maxUnits) {
  if (!raw || !Array.isArray(raw.units)) return null;
  const kinds = ['learn', 'practice', 'output', 'wrap'];
  const out = [];
  raw.units.slice(0, Math.max(1, Math.min(3, maxUnits || 3))).forEach(function (u) {
    const topic = cleanText(u && u.topic, 30);
    const point = cleanText(u && (u.point || u.topic), 40);
    const tasks = (u && Array.isArray(u.tasks) ? u.tasks : []).map(function (t) {
      const kind = kinds.indexOf(t && t.kind) >= 0 ? t.kind : 'practice';
      const title = cleanTaskTitle(t && t.title);
      const minutes = Math.max(5, Math.min(45, Math.round(Number(t && t.minutes) || 10)));
      return { kind: kind, title: title, minutes: minutes };
    }).filter(function (t) { return !!t.title; });
    if (tasks.length) out.push({ topic: topic || '本单元知识点', point: point || topic || '', tasks: tasks });
  });
  return out.length ? out : null;
}

module.exports = {
  handleApi: handleApi,
  LIMIT_CHAT_PER_DAY: LIMIT_CHAT_PER_DAY,
  LIMIT_AI_OTHER_PER_DAY: LIMIT_AI_OTHER_PER_DAY,
  LIMIT_AI_PLANS_PER_DAY: LIMIT_AI_PLANS_PER_DAY,
  isDevBypass: isDevBypass,
  STATE_MAX_BYTES: STATE_MAX_BYTES,
  PLAN_PENDING_TTL: PLAN_PENDING_TTL,
  parseModelJSON: parseModelJSON,
  normalizeName: normalizeName,
  sanitizeStackList: sanitizeStackList,
  sanitizeSplit: sanitizeSplit,
  sanitizeSteps: sanitizeSteps,
  sanitizeUnits: sanitizeUnits,
  validateUnits: validateUnits,
  unitsMusicGoal: unitsMusicGoal
};
