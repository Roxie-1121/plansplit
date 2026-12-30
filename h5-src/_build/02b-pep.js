/* ==========================================================================
   阿拆语料库（依据 04-每日任务/每日打卡模块-整体设计方案_V1.1.txt §4.4）
   4.4.2 进度快照 14 槽位 · 4.4.3 只输出一句拟人叙事（禁 KPI 盘点行）
   4.4.4 开篇 15 条 + 结算 15 条，按「日期+进度」确定性取词，槽位为空/0 该条不参选
   4.4.5 不催促、不施压、不 KPI 腔
   ========================================================================== */
function progressSnapshot(cyc, key) {
  const st = dayStats(cyc, key);
  const full = cycleDoneStats(cyc);
  const doneItems = st.list.filter(i => taskOf(i.id).status === 'done');
  const pendingToday = st.list.filter(i => taskOf(i.id).status !== 'done');
  const pendingAll = cyc.items.filter(i => taskOf(i.id).status !== 'done');
  const byStack = {};
  (pendingAll.length ? pendingAll : cyc.items).forEach(i => { byStack[i.stack] = (byStack[i.stack] || 0) + i.minutes; });
  const stack = Object.keys(byStack).sort((a, b) => byStack[b] - byStack[a])[0] || '';
  const deferN = st.list.filter(i => taskOf(i.id).status === 'deferred').length;
  const restDay = (typeof isRest === 'function') ? isRest(cyc, key) : false;
  const backlogMin = (cyc.items || []).filter(i => taskOf(i.id).status === 'deferred').reduce((a, i) => a + i.minutes, 0);
  let lastDoneKey = null;
  (cyc.items || []).forEach(it => {
    const t = taskOf(it.id);
    if (t.status === 'done' && t.doneAt) {
      const k = D.key(new Date(t.doneAt));
      if (k < key && (!lastDoneKey || k > lastDoneKey)) lastDoneKey = k;
    }
  });
  const gap = lastDoneKey ? D.daysBetween(lastDoneKey, key) : 0;
  /* 连续打卡天数（今天有完成就从今天起算，否则从昨天起算） */
  let streak = 0;
  {
    let cur = st.done > 0 ? key : D.key(D.addDays(D.date(key), -1));
    for (let n = 0; n < 400; n++) {
      const s2 = dayStats(cyc, cur);
      if (s2.done > 0) { streak++; cur = D.key(D.addDays(D.date(cur), -1)); } else break;
    }
  }
  const nextItem = pendingToday.filter(i => taskOf(i.id).status === 'deferred')[0] || pendingToday[0] || pendingAll[0];
  const total = cyc.items.length;
  const done = full.done;
  const halfLeft = Math.ceil(total / 2) - done;
  return {
    day: clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days),
    days: cyc.days,
    done: done, total: total, rate: total ? Math.round(done / total * 100) : 0,
    left: Math.max(0, total - done),
    half: halfLeft > 0 ? halfLeft : 0,
    stack: stack,
    next: nextItem ? nextItem.topic : '',
    nextMin: nextItem ? nextItem.minutes : 0,
    d1: doneItems.length ? doneItems[0].topic : '',
    dn: doneItems.length > 1 ? doneItems[doneItems.length - 1].topic : '',
    mins: st.doneMin,
    doneN: st.done,
    todayTotal: st.total,
    todayLeft: st.total - st.done,
    moved: st.total - st.done,
    deferN: deferN,
    todayMin: st.min,
    streak: streak,
    pace: (function () {
      const dayN = clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days);
      const dayPct = cyc.days ? dayN / cyc.days : 0;
      const donePct = total ? done / total : 0;
      if (donePct >= dayPct + 0.08) return 'ahead';
      if (dayN >= 3 && donePct <= dayPct - 0.10) return 'behind';
      return 'on';
    })(),
    rest: restDay,
    backlogMin: backlogMin,
    gap: gap,
    daysLeft: Math.max(0, cyc.days - clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days))
  };
}

const PEP_OPEN = [
  { c: '通用', t: '你现在在第 {day} 天，攒下 {done} 项了。路还长，但方向是对的。', need: ['day', 'done'] },
  { c: '通用', t: '下一个要碰的是「{next}」，大概 {nextMin} 分钟，不大不小。', need: ['next', 'nextMin'] },
  { c: '通用', t: '今天主攻「{stack}」，它在待办里占的分钟最多。', need: ['stack'] },
  { c: '通用', t: '离半程还差 {half} 项，走到那儿我给你盖个章。', need: ['half'] },
  { c: '通用', t: '离终点还剩 {left} 项，按你现在的速度，不算远。', need: ['left'] },
  { c: '含顺延', t: '顺延来的 {deferN} 项还在今天，先顾它们，别的都不急。', need: ['deferN'] },
  { c: '含顺延', t: '顺延来的 {deferN} 项排在最前，先挑顺手的那项开始。', need: ['deferN'] },
  { c: '含顺延', t: '挪过来的 {deferN} 项还在最前头，先动一项试试水。', need: ['deferN'] },
  { c: '含顺延', t: '手上多了 {deferN} 项昨天的，做完一项就少一项。', need: ['deferN'] },
  { c: '今日全处理完', t: '今天 {todayTotal} 项都清了，这一天你走完了。', need: ['todayTotal'] },
  { c: '今日全处理完', t: '从「{d1}」到「{dn}」，今天这段路你走完整了。', need: ['d1', 'dn'] },
  { c: '今日全处理完', t: '{mins} 分钟全花在正事上，收得漂亮。', need: ['mins'] },
  { c: '今日全处理完', t: '今天没留尾巴，{mins} 分钟收得干净。', need: ['mins'] },
  { c: '今日全处理完', t: '全清了，这一天是你自己走完的。', need: [] },
  { c: '休息日', t: '今天是休息日，好好休息，书我先替你合上。', need: [] },
  { c: '休息日', t: '休息日就该休息，出去走走，回来接着学。', need: [] },
  { c: '休息日', t: '今天不用学，计划在这儿等你。', need: [] },
  { c: '休息日', t: '休息也是计划的一部分，今天放心玩。', need: [] },
  { c: '做了一半', t: '今天先动了几项，剩下的明天接着来。', need: [] },
  { c: '做了一半', t: '开了个头，今天的进度已经动起来了。', need: [] },
  { c: '做了一半', t: '已经往前挪了一截，慢慢来。', need: ['doneN'] },
  { c: '积压过200分钟', t: '积压过 200 分钟了，先挑最短的那条做。', need: [] },
  { c: '积压过200分钟', t: '今天有点重，能清一条是一条。', need: [] },
  { c: '积压过200分钟', t: '积压多点也别急，先顾最前面那项。', need: [] },
  { c: '第 1 天', t: '第 1 天，从今天起它就是你的第 1 页。', need: [] },
  { c: '第 1 天', t: '开篇第一天，先把第一项做掉。', need: [] },
  { c: '临近结束', t: '离结束只剩 {daysLeft} 天，收个尾。', need: ['daysLeft'] },
  { c: '临近结束', t: '最后几天了，把最想弄懂的那几项拿下。', need: [] },
  { c: '久别重逢', t: '好几天没见，今天回来就算重启成功。', need: [] },
  { c: '久别重逢', t: '中间空了多少天没关系，今天接着走。', need: [] },
  { c: '今日无任务', t: '今天是我给你留的白，什么都不用做。', need: [] },
  { c: '今日无任务', t: '没排任务的一天也是计划的一部分，去干点别的。', need: [] },
  { c: '通用', t: '第 {day} 天，你手上这摊事越来越顺手了。', need: ['day'] },
  { c: '通用', t: '今天已经往里投了 {mins} 分钟，够意思了。', need: ['mins'] },
  { c: '通用', t: '慢慢来比较快，我在旁边记着你的进度。', need: [] },
  /* —— 2026-12-18 扩充：按时间 / 进度 / 连击变化 —— */
  { c: '进度靠前', t: '比日历快了半拍，照这个手感，{left} 项会提前收尾。', need: ['left'] },
  { c: '进度靠前', t: '进度走在时间前面了，今天挑个顺手的继续。', need: [] },
  { c: '进度靠前', t: '照现在的节奏，这一套会比计划早几天走完。', need: [] },
  { c: '进度慢一点', t: '进度比日历慢了一点，不急，今天做完最小那项就追回一点。', need: [] },
  { c: '进度慢一点', t: '慢几天没关系，今天打开这一步就算接上了。', need: [] },
  { c: '进度慢一点', t: '不用追进度，把眼前这项做完就好。', need: [] },
  { c: '连续打卡', t: '连着 {streak} 天都动了手，这个手感很难得。', need: ['streak'] },
  { c: '连续打卡', t: '已经连上 {streak} 天了，今天续上就成一条线。', need: ['streak'] },
  { c: '最后一天', t: '今天就是最后一天，把这一页写完。', need: [] },
  { c: '最后一天', t: '最后一天了，把最想弄懂的那几项收好。', need: [] },
  { c: '快收尾', t: '今天只剩 {todayLeft} 项，收个尾就齐了。', need: ['todayLeft'] },
  { c: '快收尾', t: '就差 {todayLeft} 项，挑最短的那条先收。', need: ['todayLeft'] },
  { c: '今天活多', t: '今天排了 {todayMin} 分钟，挑要紧的先做，剩下的我会替你顺延。', need: ['todayMin'] },
  { c: '今天活多', t: '今天份量足，{todayMin} 分钟，做多少都算数。', need: ['todayMin'] },
  { c: '今天活少', t: '今天只有 {todayMin} 分钟，几分钟就开个好头。', need: ['todayMin'] },
  { c: '今天活少', t: '今天轻松，{todayMin} 分钟，做完还能剩大把时间。', need: ['todayMin'] },
  { c: '做了一半', t: '今天已经有 {doneN} 项落袋，剩下的慢慢来。', need: ['doneN'] },
  { c: '第 1 天', t: '第一天，先把最想学的那项打开。', need: [] },
  { c: '第 1 天', t: '新的开始，先把第一项勾上。', need: [] },
  { c: '临近结束', t: '只剩最后 {daysLeft} 天，把还想学的几项排进来。', need: ['daysLeft'] }
];


const PEP_SETTLE = [
  { c: '通用', t: '今天 {doneN} 项、{mins} 分钟，都花在你自己身上了。', need: ['doneN', 'mins'] },
  { c: '结算时完成≥2项', t: '从「{d1}」到「{dn}」，今天这段是实打实的。', need: ['d1', 'dn'] },
  { c: '结算时完成≥2项', t: '「{dn}」也拿下了，今天不虚。', need: ['dn'] },
  { c: '结算时完成≥2项', t: '{doneN} 项落袋，这一天没白过。', need: ['doneN'] },
  { c: '结算时完成≥2项', t: '今天这 {doneN} 项，是一点一点啃下来的。', need: ['doneN'] },
  { c: '结算时有移交', t: '{moved} 项排到明天了，位置我先替你留好。', need: ['moved'] },
  { c: '通用', t: '今天这页翻过去了，明天接着写。', need: [] },
  { c: '通用', t: '周期第 {day} 天收工，还剩 {left} 项，不急。', need: ['day', 'left'] },
  { c: '通用', t: '写一句手记吧，过两个月你会想回来看今天。', need: [] },
  { c: '通用', t: '今天的 {mins} 分钟，是你给自己留的。', need: ['mins'] },
  { c: '通用', t: '手账这一页我替你收好了。', need: [] },
  { c: '今日全处理完', t: '全清的一天，值得在日历上标个点。', need: [] },
  { c: '通用', t: '明天见，我先把今天存起来。', need: [] },
  { c: '通用', t: '你今天走到第 {day} 天了，节奏还在。', need: ['day'] },
  { c: '通用', t: '「{next}」留给明天，不着急。', need: ['next'] },
  { c: '全部顺延', t: '今天先放一放，明天从最前面那项开始。', need: [] },
  { c: '全部顺延', t: '今天到这儿，明天开头接着做。', need: [] },
  { c: '结算时完成1项', t: '清了一项，也是稳稳往前一步。', need: [] },
  { c: '结算时完成1项', t: '今天这一项，算是把门推开了一点。', need: [] },
  { c: '通用', t: '今天这样就很好了，不用再给自己加码。', need: [] },
  /* —— 2026-12-18 扩充 —— */
  { c: '进度靠前', t: '今天这页收得漂亮，进度比日历还快半拍。', need: [] },
  { c: '进度靠前', t: '按这个节奏，这一套会提前走完。', need: [] },
  { c: '进度慢一点', t: '慢一点也没关系，今天写下的都算数。', need: [] },
  { c: '进度慢一点', t: '今天往前挪了一点，日历会记得。', need: [] },
  { c: '连续打卡', t: '连着 {streak} 天有收成，今天又加了一天。', need: ['streak'] },
  { c: '连续打卡', t: '{streak} 天了，你把这个习惯养起来了。', need: ['streak'] },
  { c: '最后一天', t: '最后一天收工，这本手账写完了，点右上角看看报告。', need: [] },
  { c: '最后一天', t: '周期最后一天，这一程先到这儿。', need: [] },
  { c: '今日全处理完', t: '今天 {doneN} 项全清了，明天可以轻装上阵。', need: ['doneN'] },
  { c: '今日全处理完', t: '全清的一天，手账这一页特别干净。', need: [] },
  { c: '结算时完成≥2项', t: '今天 {doneN} 项都走完了，步子很稳。', need: ['doneN'] },
  { c: '结算时完成≥2项', t: '「{d1}」到「{dn}」都打了勾，这一天有分量。', need: ['d1', 'dn'] },
  { c: '结算时完成1项', t: '今天认真做完一项，也是把自己往前推了一格。', need: [] },
  { c: '全部顺延', t: '今天把这页留白，明天从最前那项开始。', need: [] },
  { c: '结算时有移交', t: '{moved} 项排好了，明天开头见。', need: ['moved'] }
];

function pepSlotOk(ctx, need) {
  const n = need || [];
  if (n.indexOf('d1') >= 0 && n.indexOf('dn') >= 0 && ctx.d1 === ctx.dn) return false;
  return n.every(k => {
    const v = ctx[k];
    return !(v === undefined || v === null || v === '' || v === 0);
  });
}
function fillTpl(tpl, ctx) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => {
    const v = ctx[k];
    return (v === undefined || v === null || v === 0) ? '' : String(v);
  }).replace(/「」/g, '').replace(/（\s*）/g, '').replace(/\s{2,}/g, ' ').trim();
}
function pepConds(ctx, settle) {
  const c = ['通用'];
  if (ctx.pace === 'ahead') c.push('进度靠前');
  if (ctx.pace === 'behind') c.push('进度慢一点');
  if (ctx.streak >= 3) c.push('连续打卡');
  if (ctx.daysLeft === 0) c.push('最后一天');
  if (!settle) {
    if (ctx.rest) c.push('休息日');   /* 休息日一律优先用休息日语料（哪怕有顺延来的任务） */
    else if (ctx.todayTotal === 0) c.push('今日无任务');
    else if (ctx.todayLeft === 0) c.push('今日全处理完');
    else {
      if (ctx.doneN > 0) c.push('做了一半');
      if (ctx.backlogMin > 200) c.push('积压过200分钟');
    }
    if (ctx.day === 1) c.push('第 1 天');
    if (ctx.day > 1 && (ctx.days - ctx.day) <= 2) c.push('临近结束');
    if (ctx.doneN > 0 && ctx.todayLeft > 0 && ctx.todayLeft <= 2) c.push('快收尾');
    if (ctx.todayMin >= 120) c.push('今天活多');
    else if (ctx.todayMin > 0 && ctx.todayMin <= 30) c.push('今天活少');
    if (ctx.gap >= 3) c.push('久别重逢');
    if (ctx.deferN > 0) c.push('含顺延');
  } else {
    if (ctx.moved > 0 && ctx.doneN === 0) c.push('全部顺延');
    else if (ctx.doneN === 1) c.push('结算时完成1项');
    if (ctx.doneN >= 2) c.push('结算时完成≥2项');
    if (ctx.moved > 0) c.push('结算时有移交');
    if (ctx.todayTotal > 0 && ctx.todayLeft === 0 && !(ctx.moved > 0)) c.push('今日全处理完');
  }
  return c;
}
/* 同一日期 + 同一进度 → 同一句（不抖动）；打卡一变进度就换句
   取词顺序：先满足条件的专属条目，没有才退通用条目（保证语气贴当前状态） */
function pickPep(cyc, key, settle, extra) {
  const ctx = progressSnapshot(cyc, key);
  if (extra) Object.keys(extra).forEach(k => { ctx[k] = extra[k]; });
  const conds = pepConds(ctx, settle);
  const all = (settle ? PEP_SETTLE : PEP_OPEN).filter(e => conds.indexOf(e.c) >= 0 && pepSlotOk(ctx, e.need));
  if (!all.length) return '';
  /* 休息日：只用休息日语料（不再和 久别重逢/含顺延 等混抽） */
  if (!settle && conds.indexOf('休息日') >= 0) {
    const restPool = PEP_OPEN.filter(e => e.c === '休息日');
    if (restPool.length) {
      const seed0 = hashStr(D.todayKey() + '|' + key + '|o|rest');
      return fillTpl(restPool[seed0 % restPool.length].t, ctx);
    }
  }
  const special = all.filter(e => e.c !== '通用');
  const pool = special.length ? special : all;
  const seed = hashStr(D.todayKey() + '|' + key + '|' + (settle ? 's' : 'o'));
  const idx = (seed + ctx.doneN * 7 + ctx.todayTotal * 3 + ctx.deferN * 11) % pool.length;
  return fillTpl(pool[idx].t, ctx);
}
