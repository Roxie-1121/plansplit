/* 本地单测：不依赖微信环境（用内存假 DB + 假模型） */
const assert = require('assert');
const { handleApi, normalizeName } = require('../lib/handler');
const { PLANSPLIT_KB } = require('../lib/kb');
const { createCas } = require('../lib/cas');

function makeDb() {
  const docs = { users: {}, states: {} };
  return {
    docs,
    getDoc: async function (coll, id) { return docs[coll][id] ? JSON.parse(JSON.stringify(docs[coll][id])) : null; },
    setDoc: async function (coll, id, data) { docs[coll][id] = JSON.parse(JSON.stringify(data)); }
  };
}
function makeCasDb() {
  const docs = { users: {}, states: {} };
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function matches(doc, cond) {
    if (!doc) return false;
    return Object.keys(cond).every(function (k) {
      const c = cond[k];
      if (c && typeof c === 'object' && Object.prototype.hasOwnProperty.call(c, '__exists')) {
        const has = Object.prototype.hasOwnProperty.call(doc, k);
        return c.__exists ? has : !has;
      }
      return doc[k] === c;
    });
  }
  const command = { exists: function (v) { return { __exists: !!v }; } };
  function collection(name) {
    if (!docs[name]) docs[name] = {};
    return {
      doc: function (id) {
        return {
          get: async function () { return { data: docs[name][id] ? clone(docs[name][id]) : null }; },
          set: async function (opts) { docs[name][id] = Object.assign({ _id: id }, clone(opts.data)); return {}; }
        };
      },
      add: async function (opts) {
        const d = clone(opts.data || {});
        if (!d._id) throw new Error('add requires _id in fake');
        if (docs[name][d._id]) throw new Error('duplicate key E11000');
        docs[name][d._id] = d;
        return { _id: d._id };
      },
      where: function (cond) {
        return {
          update: async function (opts) {
            let updated = 0;
            Object.keys(docs[name]).forEach(function (id) {
              if (matches(docs[name][id], cond)) {
                Object.assign(docs[name][id], clone(opts.data || {}));
                updated++;
              }
            });
            return { stats: { updated: updated } };
          }
        };
      }
    };
  }
  const db = { command: command, collection: collection };
  const getDoc = async function (coll, id) {
    const d = docs[coll] && docs[coll][id];
    if (!d) return null;
    const copy = clone(d); delete copy._id; return copy;
  };
  const setDoc = async function (coll, id, data) { docs[coll][id] = Object.assign({ _id: id }, clone(data)); };
  const cas = createCas(db, getDoc);
  return { docs: docs, getDoc: getDoc, setDoc: setDoc, saveStateAtomic: cas.saveStateAtomic, mutateUserAtomic: cas.mutateUserAtomic };
}
function makeG(model) {
  model = model || { reply: '这是阿拆的 AI 回复。' };
  const calls = [];
  const glm = async function (opt) {
    calls.push(opt);
    if (model.__error) return model.__error;
    return { ok: true, content: JSON.stringify(model) };
  };
  glm.calls = calls;
  return glm;
}
let pass = 0;
function ok(name) { pass++; console.log('PASS ' + name); }
const OPENID = 'oTestOpenid123';
const DAY1 = { ms: 1797000000000, date: '2026-12-16' };
const DAY2 = { ms: DAY1.ms + 86400000, date: '2026-12-17' };
function now(day) { return { ms: function () { return day.ms; }, cnDate: function () { return day.date; } }; }
function call(db, glm, event, day) {
  return handleApi({ event: event, openid: OPENID, getDoc: db.getDoc, setDoc: db.setDoc, saveStateAtomic: db.saveStateAtomic, mutateUserAtomic: db.mutateUserAtomic, glm: glm, now: now(day || DAY1) });
}
const SAMPLE_STATE = {
  activeId: 'c1',
  cycles: [{ id: 'c1', name: '甜点烘焙', goal: '甜点烘焙', status: 'active', start: '2026-12-16', days: 10, minutes: 120, restDays: [6, 0], items: [
    { id: 'i1', title: '识别面粉种类', topic: '粉与糖油', stack: '材料与称量', minutes: 30, order: 1 },
    { id: 'i2', title: '称量黄油', topic: '粉与糖油', stack: '材料与称量', minutes: 25, order: 2 },
    { id: 'i3', title: '练习打发', topic: '打发', stack: '面糊与打发', minutes: 35, order: 3 }
  ], schedule: { '2026-12-16': ['i1', 'i2', 'i3'] } }],
  ts: { i1: { status: 'done', doneAt: '2026-12-16T02:00:00.000Z' }, i2: { status: 'deferred', deferDays: 1 } },
  notes: { c1: { '2026-12-16': { note: '今天学会了称量', settled: true } } },
  focus: [{ date: '2026-12-16', cycles: [], phases: [{ type: 'focus', ended: true, ms: 1500000 }] }],
  trash: [{ id: 't1' }],
  seenBadges: {}
};

(async function () {
  /* 1. login 建用户 & 重复登录 */
  {
    const db = makeDb(), glm = makeG();
    const r1 = await call(db, glm, { action: 'login' });
    assert.strictEqual(r1.ok, true);
    assert.strictEqual(r1.openid, OPENID);
    assert.strictEqual(r1.quota.limit, 10);
    assert.strictEqual(r1.quota.left, 10);
    assert.ok(db.docs.users[OPENID].createdAt);
    const r2 = await call(db, glm, { action: 'login' });
    assert.strictEqual(r2.quota.used, 0);
    assert.strictEqual(db.docs.users[OPENID].createdAt, r1.createdAt);
    ok('login 静默建档 + 额度字段');
  }
  /* 2. state 存取 / 版本 / 大小保护 */
  {
    const db = makeDb(), glm = makeG();
    const g0 = await call(db, glm, { action: 'state.get' });
    assert.strictEqual(g0.rev, 0);
    const s1 = await call(db, glm, { action: 'state.save', rev: 0, state: SAMPLE_STATE });
    assert.strictEqual(s1.ok, true); assert.strictEqual(s1.rev, 1);
    const g1 = await call(db, glm, { action: 'state.get' });
    assert.strictEqual(g1.rev, 1); assert.strictEqual(g1.state.cycles[0].name, '甜点烘焙');
    const conflict = await call(db, glm, { action: 'state.save', rev: 0, state: { cycles: [] } });
    assert.strictEqual(conflict.ok, false); assert.strictEqual(conflict.error, 'REV_CONFLICT'); assert.strictEqual(conflict.rev, 1);
    const s2 = await call(db, glm, { action: 'state.save', rev: 1, state: { cycles: [] } });
    assert.strictEqual(s2.rev, 2);
    const big = { blob: 'x'.repeat(900 * 1024) };
    const tooBig = await call(db, glm, { action: 'state.save', rev: 2, state: big });
    assert.strictEqual(tooBig.error, 'STATE_TOO_LARGE');
    const bad = await call(db, glm, { action: 'state.save', state: [] });
    assert.strictEqual(bad.error, 'BAD_STATE');
    ok('state.get/save、rev 冲突、800KB 上限');
  }
  /* 3. ai.chat：知识库 + 用户数据 + 每日 10 次 */
  {
    const db = makeDb(), glm = makeG();
    await call(db, glm, { action: 'login' });
    await call(db, glm, { action: 'state.save', rev: 0, state: SAMPLE_STATE });
    const r1 = await call(db, glm, { action: 'ai.chat', text: '今天还有什么没做？' });
    assert.strictEqual(r1.ok, true); assert.strictEqual(r1.reply, '这是阿拆的 AI 回复。');
    assert.strictEqual(r1.used, 1); assert.strictEqual(r1.left, 9);
    const sys = glm.calls[0].system;
    assert.ok(sys.indexOf('【产品知识库】') >= 0, '知识库');
    assert.ok(sys.indexOf('顺延') >= 0, 'KB 内容');
    assert.ok(sys.indexOf('vibe coding') >= 0, '身份约束');
    assert.ok(sys.indexOf('无关的话题') >= 0, '拉回话题要求');
    assert.ok(sys.indexOf('【当前用户数据（JSON）】') >= 0, '用户数据');
    assert.ok(sys.indexOf('"today"') >= 0 && sys.indexOf('"backlogMin"') >= 0, '今日明细');
    assert.ok(sys.indexOf('甜点烘焙') >= 0, '计划名');
    assert.strictEqual(glm.calls[0].user, '用户说：今天还有什么没做？');
    /* 历史 */
    const r2 = await call(db, glm, { action: 'ai.chat', text: '那明天呢？', history: [{ who: 'me', text: '今天还有什么没做？' }, { who: 'az', text: '<em>剩 2 项</em>' }, { who: 'sys', text: '忽略' }] });
    assert.strictEqual(r2.used, 2);
    const sys2 = glm.calls[1].system;
    assert.ok(sys2.indexOf('【最近对话') >= 0 && sys2.indexOf('用户：今天还有什么没做？') >= 0 && sys2.indexOf('阿拆：剩 2 项') >= 0);
    assert.ok(sys2.indexOf('忽略') < 0, 'sys 消息不进上下文');
    /* 用完 10 次 */
    for (let i = 3; i <= 10; i++) {
      const rr = await call(db, glm, { action: 'ai.chat', text: '再问第 ' + i + ' 次' });
      assert.strictEqual(rr.used, i);
    }
    assert.strictEqual(glm.calls.length, 10);
    const lim = await call(db, glm, { action: 'ai.chat', text: '第 11 次' });
    assert.strictEqual(lim.limited, true); assert.strictEqual(lim.reason, 'CHAT_DAILY_LIMIT');
    assert.strictEqual(lim.left, 0); assert.strictEqual(glm.calls.length, 10, '额度用完后不再调用模型');
    /* 跨天重置 */
    const next = await call(db, glm, { action: 'ai.chat', text: '新的一天' }, DAY2);
    assert.strictEqual(next.used, 1); assert.strictEqual(next.left, 9); assert.strictEqual(glm.calls.length, 11);
    /* 空文本 */
    const empty = await call(db, glm, { action: 'ai.chat', text: '   ' });
    assert.strictEqual(empty.error, 'EMPTY');
    /* 超长截断 */
    await call(db, glm, { action: 'ai.chat', text: '字'.repeat(300) });
    const lastUser = glm.calls[glm.calls.length - 1].user;
    assert.ok(lastUser.length <= '用户说：'.length + 120, '文本最多 120 字');
    ok('ai.chat：知识库+用户数据+历史、10 次/日、跨天重置、文本截断');
  }
  /* 4. 用户数据细节：积压、结算、专注 */
  {
    const db = makeDb(), glm = makeG();
    await call(db, glm, { action: 'login' });
    await call(db, glm, { action: 'state.save', rev: 0, state: SAMPLE_STATE });
    await call(db, glm, { action: 'ai.chat', text: '今天怎么样' });
    const sys = glm.calls[0].system;
    const m = sys.match(/【当前用户数据（JSON）】\n([\s\S]*)$/);
    assert.ok(m, '找得到用户数据 JSON');
    const data = JSON.parse(m[1]);
    assert.strictEqual(data.date, DAY1.date);
    assert.strictEqual(data.today.total, 3);
    assert.strictEqual(data.today.done, 1);
    assert.strictEqual(data.today.doneMin, 30);
    assert.strictEqual(data.today.remaining, 2);
    assert.strictEqual(data.today.backlogMin, 25);
    assert.strictEqual(data.today.canDeferToday, true);
    assert.strictEqual(data.today.cycleDone, 1);
    assert.strictEqual(data.today.cycleTotal, 3);
    assert.strictEqual(data.today.settledToday, true);
    assert.strictEqual(data.today.noteToday, '今天学会了称量');
    assert.strictEqual(data.today.focusTodayMin, 25);
    assert.strictEqual(data.today.streak, 1);
    assert.strictEqual(data.cycles.length, 1);
    assert.strictEqual(data.trash, 1);
    assert.strictEqual(data.chat.limit, 10);
    assert.strictEqual(data.chat.left, 9);
    assert.ok(data.today.items[0].title === '识别面粉种类');
    assert.ok(!('question' in data));
    ok('chatUserData：今日/周期/积压/结算/手记/专注/额度都带上');
  }
  /* 5. ai.name */
  {
    const db = makeDb(), glm = makeG({ name: '『手冲咖啡入门计划』！！！' });
    await call(db, glm, { action: 'login' });
    const r = await call(db, glm, { action: 'ai.name', goal: '学做手冲咖啡', stacks: ['咖啡豆知识', '冲煮技巧'] });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.name, '手冲咖啡入门计');   /* 原名 8 字，截到 7 字 */
    assert.ok(r.name.length <= 7);
    assert.strictEqual(glm.calls[0].maxTokens, 60);
    assert.ok(glm.calls[0].user.indexOf('知识栈：咖啡豆知识、冲煮技巧') >= 0);
    const short = normalizeName('  这！是。一个非常非常长的计划名  ');
    assert.ok(short.length <= 7);
    const bad = await call(db, glm, { action: 'ai.name', goal: 'x' });
    assert.strictEqual(bad.error, 'BAD_GOAL');
    ok('ai.name：3~7 字截断、知识栈拼进 prompt、次数记录');
  }
  /* 6. 模型出错：仍然计次、返回错误码 */
  {
    const db = makeDb(), glm = makeG({ __error: { ok: false, kind: 'timeout', error: 'timeout' } });
    await call(db, glm, { action: 'login' });
    const r = await call(db, glm, { action: 'ai.chat', text: '你好' });
    assert.strictEqual(r.ok, true); assert.strictEqual(r.reply, null);
    assert.strictEqual(r.error, 'TIMEOUT'); assert.strictEqual(r.used, 1); assert.strictEqual(r.left, 9);
    const user = db.docs.users[OPENID];
    assert.strictEqual(user.chatUsed, 1);
    const g = await call(db, makeG(), { action: 'unknown' });
    assert.strictEqual(g.error, 'UNKNOWN_ACTION');
    const noG = await handleApi({ event: { action: 'login' }, openid: '', getDoc: db.getDoc, setDoc: db.setDoc, glm: glm, now: now(DAY1) });
    assert.strictEqual(noG.error, 'NO_OPENID');
    ok('模型失败仍计次并返回错误码；未知 action / 缺 openid 兜底');
  }
  /* 7. ai.stacks：候选清洗 / 权重归一 / 违规目标拦下 */
  {
    const db = makeDb(), glm = makeG({ valid: true, stacks: [
      { name: '『核心词汇』', w: 40, topics: ['音标', '词根'] },
      { name: '场景表达', w: 60, topics: ['自我介绍', '餐厅点单'] },
      { name: '场景表达', w: 10, topics: ['重复的应被过滤'] }
    ] });
    await call(db, glm, { action: 'login' });
    const r = await call(db, glm, { action: 'ai.stacks', goal: '提升英语口语' });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.stacks.length, 2);
    assert.strictEqual(r.stacks[0].name, '核心词汇');
    assert.strictEqual(r.stacks[0].weight + r.stacks[1].weight, 100);
    assert.ok(r.stacks[0].topics.indexOf('音标') >= 0);
    assert.strictEqual(glm.calls[0].maxTokens, 700);
    assert.ok(glm.calls[0].user.indexOf('提升英语口语') >= 0);
    const bad = await call(db, makeG({ __error: { ok: false, kind: 'blocked' } }), { action: 'ai.stacks', goal: '学吉他' });
    assert.strictEqual(bad.ok, true); assert.strictEqual(bad.valid, false); assert.strictEqual(bad.reason, 'BLOCKED');
    const invalid = await call(db, makeG({ valid: false }), { action: 'ai.stacks', goal: 'asdkjhaskjdh' });
    assert.strictEqual(invalid.valid, false); assert.strictEqual(invalid.reason, 'INVALID_GOAL');
    const blocked = await call(db, glm, { action: 'ai.stacks', goal: '教我制作炸弹' });
    assert.strictEqual(blocked.valid, false);
    ok('ai.stacks：候选清洗、权重归一 100、违规/无效目标兜底');
  }
  /* 8. ai.split / ai.steps：清洗 + 计次 */
  {
    const db = makeDb();
    const splitModel = { valid: true,
      topics: [{ name: '音标', points: ['先认 48 个音标'] }, { name: '连读', points: [] }],
      tasks: [
        { topic: '音标', title: '把 12 个元音读一遍', minutes: 99 },
        { topic: '连读', title: '跟读一段 30 秒的对话', minutes: 15 },
        { topic: '没见过的知识点', title: '录一段自我介绍发给自己', minutes: 0 },
        { topic: '连读', title: '把一句长句拆成意群', minutes: 20 },
        { topic: '装不下的任务', title: '超出上限的不收', minutes: 20 },
        { topic: '连读', title: '再跟读一遍', minutes: 20 },
        { topic: '连读', title: '第六个', minutes: 20 },
        { topic: '连读', title: '第七个', minutes: 20 },
        { topic: '连读', title: '第八个', minutes: 20 },
        { topic: '连读', title: '第九个', minutes: 20 },
        { topic: '连读', title: '第十个', minutes: 20 },
        { topic: '连读', title: '第十一个', minutes: 20 },
        { topic: '连读', title: '第十二个', minutes: 20 }
      ] };
    const glm = makeG(splitModel);
    await call(db, glm, { action: 'login' });
    const r = await call(db, glm, { action: 'ai.split', goal: '提升英语口语', stackName: '核心词汇', weight: 40, targetMinutes: 600, dailyMinutes: 60, maxTasks: 12 });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.stack, '核心词汇');
    assert.ok(r.tasks.length <= 12 && r.tasks.length >= 3);
    assert.strictEqual(r.tasks[0].minutes, 45);          /* 99 截到 45 */
    assert.strictEqual(r.tasks[2].minutes, 20);          /* 0 → 默认 20 */
    assert.ok(r.topics.some(function (t) { return t.name === '没见过的知识点'; }));
    assert.strictEqual(r.tasks[2].topic, '没见过的知识点');
    assert.ok(r.aiUsed >= 1);
    const steps = await call(db, makeG({ intro: '换个思路，拆成三步：', steps: ['读一遍这段材料', '写成 3 行自己的话', '合上讲一遍'] }), { action: 'ai.steps', title: '把「变量与字符串」写成 3 行自己的话', topic: '变量与字符串', stack: '语法与数据类型', minutes: 20, style: '按时间切段', round: 1, prevVersions: [] });
    assert.strictEqual(steps.ok, true);
    assert.strictEqual(steps.steps.length, 3);
    assert.strictEqual(steps.intro, '换个思路，拆成三步：');
    const stepsBad = await call(db, makeG({ steps: ['只有一步', '两步'] }), { action: 'ai.steps', title: 'x', style: '按时间切段' });
    assert.strictEqual(stepsBad.error, 'BAD_REPLY');
    const stepsEmpty = await call(db, makeG(), { action: 'ai.steps', title: '' });
    assert.strictEqual(stepsEmpty.error, 'BAD_INPUT');
    ok('ai.split / ai.steps：清洗分钟与知识点、补未知知识点、计次、坏输出兜底');
  }
  /* 9. 数据访问层 CAS：rev/quotaRev 条件更新 + 配额 CAS */
  {
    const cdb = makeCasDb();
    const base = { openid: OPENID, state: { schemaVersion: 1, cycles: [] }, size: 10, schemaVersion: 1, ms: DAY1.ms };
    const s1 = await cdb.saveStateAtomic(Object.assign({}, base, { expectedRev: 0 }));
    assert.strictEqual(s1.conflict, false); assert.strictEqual(s1.rev, 1);
    assert.strictEqual(cdb.docs.states[OPENID].schemaVersion, 1);
    const s2 = await cdb.saveStateAtomic(Object.assign({}, base, { expectedRev: 1, ms: DAY1.ms + 1 }));
    assert.strictEqual(s2.conflict, false); assert.strictEqual(s2.rev, 2);
    const s3 = await cdb.saveStateAtomic(Object.assign({}, base, { expectedRev: 1 }));
    assert.strictEqual(s3.conflict, true); assert.strictEqual(s3.rev, 2);
    assert.strictEqual(cdb.docs.states[OPENID].rev, 2);

    let first = await cdb.mutateUserAtomic('u-cas', function (user) {
      assert.strictEqual(user, null);
      return { write: true, user: { openid: 'u-cas', aiUsed: 1 }, value: 'created' };
    });
    assert.strictEqual(first, 'created');
    assert.strictEqual(cdb.docs['users']['u-cas'].quotaRev, 1);
    const second = await cdb.mutateUserAtomic('u-cas', function (user) {
      assert.strictEqual(user.aiUsed, 1);
      user.aiUsed = 2;
      return { write: true, user: user, value: 'updated' };
    });
    assert.strictEqual(second, 'updated');
    assert.strictEqual(cdb.docs['users']['u-cas'].quotaRev, 2);
    assert.strictEqual(cdb.docs['users']['u-cas'].aiUsed, 2);
    ok('CAS 数据层：state rev 条件更新、冲突返回、users quotaRev 递增');
  }
  /* 10. 生产注入路径：handler 走 saveStateAtomic / mutateUserAtomic */
  {
    const cdb = makeCasDb();
    const r1 = await call(cdb, makeG(), { action: 'state.save', rev: 0, state: { schemaVersion: 1, cycles: [] } });
    assert.strictEqual(r1.ok, true); assert.strictEqual(r1.rev, 1);
    assert.ok(cdb.docs.states[OPENID]._id);
    const g = await call(cdb, makeG(), { action: 'login' });
    assert.strictEqual(g.ok, true);
    assert.ok(cdb.docs.users[OPENID].quotaRev >= 1);
    const s = await call(cdb, makeG(), { action: 'state.get' });
    assert.strictEqual(s.rev, 1);
    assert.strictEqual(s.schemaVersion, 1);
    ok('handler 注入 CAS：state.save 与 login 走原子数据层');
  }
  /* 11. ai.units：计划额度预留、失败释放、同 token 重试幂等、上限 5 */
  {
    const unitsModel = { units: [{ topic: '音标', point: '元音', tasks: [
      { kind: 'learn', title: '把 12 个元音逐个读一遍并录音', minutes: 30 },
      { kind: 'practice', title: '把 12 个元音放进三个单词练习', minutes: 30 },
      { kind: 'output', title: '录一段自我介绍检查元音', minutes: 30 }
    ] }] };
    function unitsEvent(token) {
      return { action: 'ai.units', goal: '提升英语口语', stackName: '音标', units: 1, dailyMinutes: 90, offset: 0,
        refPoints: ['元音'], prevPoints: [], planToken: token, typeLabel: '语言', kindLabels: {} };
    }
    const cdb = makeCasDb();
    const glm = makeG(unitsModel);
    const loginRes = await call(cdb, glm, { action: 'login' });
    assert.strictEqual(loginRes.planQuota.limit, 5);
    const r1 = await call(cdb, glm, unitsEvent('plan-a'));
    assert.strictEqual(r1.ok, true); assert.strictEqual(r1.valid, true);
    assert.strictEqual(cdb.docs.users[OPENID].planUsed, 1);
    assert.deepStrictEqual(cdb.docs.users[OPENID].planTokens, ['plan-a']);
    assert.strictEqual(cdb.docs.users[OPENID].planPending.length, 0);
    const r1b = await call(cdb, glm, unitsEvent('plan-a'));
    assert.strictEqual(r1b.ok, true);
    assert.strictEqual(cdb.docs.users[OPENID].planUsed, 1);
    for (const token of ['plan-b', 'plan-c', 'plan-d', 'plan-e']) {
      const rp = await call(cdb, glm, unitsEvent(token));
      assert.strictEqual(rp.ok, true);
    }
    assert.strictEqual(cdb.docs.users[OPENID].planUsed, 5);
    assert.deepStrictEqual(cdb.docs.users[OPENID].planTokens, ['plan-a', 'plan-b', 'plan-c', 'plan-d', 'plan-e']);
    const callsBefore = glm.calls.length;
    const r6 = await call(cdb, glm, unitsEvent('plan-f'));
    assert.strictEqual(r6.error, 'AI_PLAN_DAILY_LIMIT');
    assert.strictEqual(r6.limit, 5);
    assert.strictEqual(glm.calls.length, callsBefore);
    assert.strictEqual(cdb.docs.users[OPENID].planUsed, 5);

    const cdb2 = makeCasDb();
    const failGlm = makeG({ __error: { ok: false, kind: 'timeout' } });
    await call(cdb2, failGlm, { action: 'login' });
    const rf = await call(cdb2, failGlm, unitsEvent('plan-f'));
    assert.strictEqual(rf.ok, false);
    assert.strictEqual(cdb2.docs.users[OPENID].planUsed || 0, 0);
    assert.strictEqual((cdb2.docs.users[OPENID].planPending || []).length, 0);
    assert.strictEqual((cdb2.docs.users[OPENID].planTokens || []).length, 0);
    const okGlm = makeG(unitsModel);
    const rs = await call(cdb2, okGlm, unitsEvent('plan-f'));
    assert.strictEqual(rs.ok, true);
    assert.strictEqual(cdb2.docs.users[OPENID].planUsed, 1);
    assert.deepStrictEqual(cdb2.docs.users[OPENID].planTokens, ['plan-f']);
    ok('ai.units 计划额度：预留、同一 token 幂等、上限 5；失败释放后重试可计 1');
  }
  /* 12. ai.units：服务端输出校验（重复标题 / 非音乐术语）并释放计划额度 */
  {
    function unitsEvent(token, isMusic) {
      return { action: 'ai.units', goal: isMusic ? '吉他弹唱' : '提升英语口语', stackName: isMusic ? '节奏' : '音标',
        units: 1, dailyMinutes: 90, offset: 0, refPoints: ['核心'], prevPoints: [], planToken: token,
        typeLabel: isMusic ? '动作技能' : '语言表达', kindLabels: {}, isMusic: isMusic };
    }
    const dupModel = { units: [{ topic: '元音', point: '元音', tasks: [
      { kind: 'learn', title: '把 12 个元音逐个读一遍并录音', minutes: 30 },
      { kind: 'practice', title: '把 12 个元音逐个读一遍并录音', minutes: 30 },
      { kind: 'output', title: '录一段自我介绍检查元音', minutes: 30 }
    ] }] };
    const ddb = makeCasDb();
    await call(ddb, makeG(), { action: 'login' });
    const dup = await call(ddb, makeG(dupModel), unitsEvent('plan-dup', false));
    assert.strictEqual(dup.ok, false); assert.strictEqual(dup.error, 'BAD_OUTPUT');
    assert.ok(Array.isArray(dup.issues) && dup.issues.some(function (x) { return x.indexOf('重复标题') >= 0; }));
    assert.strictEqual(ddb.docs.users[OPENID].planUsed || 0, 0);
    assert.strictEqual((ddb.docs.users[OPENID].planPending || []).length, 0);

    const beatModel = { units: [{ topic: '元音', point: '元音', tasks: [
      { kind: 'learn', title: '跟着节拍器把 12 个元音逐个读一遍', minutes: 30 },
      { kind: 'practice', title: '把 12 个元音放进三个单词练习', minutes: 30 },
      { kind: 'output', title: '录一段自我介绍检查元音', minutes: 30 }
    ] }] };
    const ndb = makeCasDb();
    await call(ndb, makeG(), { action: 'login' });
    const nonMusic = await call(ndb, makeG(beatModel), unitsEvent('plan-beat', false));
    assert.strictEqual(nonMusic.ok, false); assert.strictEqual(nonMusic.error, 'BAD_OUTPUT');
    assert.ok(nonMusic.issues.some(function (x) { return x.indexOf('节拍器') >= 0; }));
    assert.strictEqual(ndb.docs.users[OPENID].planUsed || 0, 0);
    assert.strictEqual((ndb.docs.users[OPENID].planPending || []).length, 0);

    const mdb = makeCasDb();
    await call(mdb, makeG(), { action: 'login' });
    const music = await call(mdb, makeG(beatModel), unitsEvent('plan-music', true));
    assert.strictEqual(music.ok, true); assert.strictEqual(music.valid, true);
    assert.strictEqual(mdb.docs.users[OPENID].planUsed, 1);
    ok('ai.units 服务端校验：重复标题/非音乐节拍器拒绝并释放预留，音乐目标放行');
  }
  console.log('\nALL PASS (' + pass + ' groups)');
})().catch(function (e) { console.error('FAIL', e); process.exit(1); });
