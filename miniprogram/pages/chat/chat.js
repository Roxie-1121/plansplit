const C = require('../../utils/core');
const U = require('../../utils/ui');
const Cloud = require('../../utils/cloud');

/* 聊天记录：本地保存，按“凌晨 4 点”切日；当天全天保留，跨过 4 点清空 */
const CHAT_STORE_KEY = 'plansplit.chat.v1';
const CHAT_RESET_HOUR = 4;
function chatDayKey(ms) {
  const d = new Date(ms || Date.now());
  d.setHours(d.getHours() - CHAT_RESET_HOUR);
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}
function chatDaySep(ms) {
  const d = new Date(ms || Date.now());
  const hh = (d.getHours() < 10 ? '0' : '') + d.getHours();
  const mm = (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
  return '今天 ' + hh + ':' + mm;
}
function chatGreeting() {
  const initText = '把那些觉得遥不可及的目标拆解成每天可以完成的小事，一步一个脚印，量变或许会带来质变哦~\n阿拆就在这里见证你的成长。';
  const mood = U.pickMood(initText);
  return { who: 'az', id: 'm0', text: initText, ava: U.avatarFor(mood), mood: mood ? 'm-' + mood : '' };
}
function readChatStore() {
  try {
    const v = wx.getStorageSync(CHAT_STORE_KEY);
    return (v && typeof v === 'object') ? v : null;
  } catch (e) { return null; }
}
function writeChatStore(payload) {
  try { wx.setStorageSync(CHAT_STORE_KEY, payload); } catch (e) {}
}

function plain(s) {
  return String(s == null ? '' : s)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?em>/gi, '')
    .replace(/<[^>]+>/g, '');
}
function azMsg(text, msgs) {
  const mood = U.pickMood(text);
  return {
    who: 'az', id: 'm' + msgs.length, text: plain(text),
    ava: U.avatarFor(mood), mood: mood ? 'm-' + mood : ''
  };
}
function sysMsg(text, msgs) {
  return { who: 'sys', id: 's' + msgs.length, text: String(text || '') };
}

/* 明确指令（顺延/挪）走本地规则，不耗 AI 额度（对齐 H5 chatLocalIntent） */
function localIntent(v, msgs) {
  const t = String(v || '').replace(/\s/g, '');
  const isQ = /[?？]|吗|呢|怎么|为什么|为何|是什么|什么意思|多少|几个|哪些|哪个/.test(t);
  const wantsMove = /挪|顺延|移|推/.test(t);
  const polite = /帮我|麻烦|请你|请把|把/.test(t);
  const moveCmd = wantsMove && (/帮我|麻烦|请你?|把|全部|全都|剩下的?|全/.test(t) ||
    /(挪|顺延|移|推)(到|去)(明天|明日|后面|之后)/.test(t) || /^(挪|顺延)(吧|一下)/.test(t));
  if (moveCmd && (!isQ || polite)) return replyFor(v, msgs);
  if (wantsMove && !isQ) return replyFor(v, msgs);
  return null;
}

/* 本地规则答复（AI 额度用完 / AI 失败 / 明确指令时兜底） */
function replyFor(text, msgs) {
  const S = C.getS();
  const D = C.D;
  const cyc = C.activeCycle();
  const today = D.todayKey();
  const st = cyc ? C.dayStats(cyc, today) : { total: 0, done: 0, min: 0, doneMin: 0 };
  const left = st.total - st.done;
  const leftMin = st.min - st.doneMin;
  const t = String(text || '').replace(/\s/g, '');
  const isQ = /[?？]|吗|呢|怎么|为什么|为何|是什么|什么意思|多少|几个|哪些|哪个/.test(t);
  const wantsMove = /挪|顺延|移|推/.test(t);
  const polite = /帮我|麻烦|请你|请把|把/.test(t);
  const moveCmd = wantsMove && (/帮我|麻烦|请你?|把|全部|全都|剩下的?|全/.test(t) ||
    /(挪|顺延|移|推)(到|去)(明天|明日|后面|之后)/.test(t) || /^(挪|顺延)(吧|一下)/.test(t));

  if (/拆解|拆任务|拆成步骤/.test(t)) {
    return { who: 'az', text: '拆解在任务详情里：点开任意一条任务卡，右上角「再拆解」会把这条任务拆成 3 个小步骤（按时间切段 / 按难度递进 / 按步骤流程化）。每条最多再拆 5 次，拆出来的步骤可以逐条打勾。' };
  }
  if (/积压/.test(t) && !(moveCmd && polite)) {
    return { who: 'az', text: '积压 = 顺延过来但还没做的分钟数。当日未完成总时长超过 200 分钟会进入冻结，冻结期间不能继续顺延、不出现下一日计划、第 x/xx 天不变、休息日也不解锁；当前总量降到 100 分钟及以下才解除冻结。' };
  }
  if (/扣|影响|完成率|进度/.test(t) && !(moveCmd && polite)) {
    return { who: 'az', text: '顺延不扣完成率，只是把任务挪到后面。完成率按「已完成 ÷ 全部任务」算，早晚做完都算数；真正会掉的是连续打卡天数。' };
  }
  if (/怎么|怎样|如何/.test(t) && wantsMove && !moveCmd) {
    return { who: 'az', text: '顺延有两种：① 打卡页长按任务卡进多选，选好点「顺延」；② 直接跟我说「帮我挪到明天」，我把今天剩下的整体挪到下一个活跃日（积压上限 200 分钟（冻结后降到 100 分钟及以下才解除））。' };
  }
  if (moveCmd && (!isQ || polite)) {
    if (!cyc) return { who: 'az', text: '现在还没有进行中的计划，先建一个吧。' };
    const todos = st.list.filter(i => C.taskOf(i.id).status !== 'done');
    if (!todos.length) return { who: 'az', text: '今天的都清完了，没有能挪的啦。' };
    if (C.deferWouldOverflow(cyc, todos.map(i => i.id))) return { who: 'az', text: '再挪积压就要超过 200 分钟了，先做掉几条，我再帮你挪。' };
    todos.forEach(i => C.deferItem(cyc, i.id, today));
    const min = todos.reduce((a, i) => a + i.minutes, 0);
    msgs.push(sysMsg('已将 ' + todos.length + ' 项任务移至明日 · 积压 ' + min + ' 分钟', msgs));
    return { who: 'az', text: '挪好了，' + todos.length + ' 项整体顺延到下一个活跃日，会排在最前面。今天剩下的时间就还给休息。' };
  }
  if (wantsMove && !isQ) {
    return { who: 'az', text: '要我把今天剩下的都挪到下一个活跃日吗？说「帮我挪到明天」我就动手。' };
  }
  if (/累|不想|烦/.test(t)) {
    return { who: 'az', text: '累了就先歇会儿。要做的话挑最短的那项；实在不想做，说「帮我挪到明天」，我一次挪到下一个活跃日。' };
  }
  if (/还剩|剩几|多少|今天|今日/.test(t)) {
    return { who: 'az', text: '今天共 ' + st.total + ' 项，已完成 ' + st.done + ' 项，还剩 ' + left + ' 项、' + leftMin + ' 分钟。挑最短的那条先动，剩下会自己变轻。' };
  }
  if (/明天|明日/.test(t)) {
    if (!cyc) return { who: 'az', text: '现在还没有进行中的计划，先建一个吧。' };
    const nk = Object.keys(cyc.schedule || {}).map(k => ({ k: k, n: (cyc.schedule[k] || []).length }))
      .filter(x => x.k > today && x.n > 0).sort((a, b) => (a.k < b.k ? -1 : 1))[0];
    if (!nk) return { who: 'az', text: '后面没有排任务了。' };
    const ts = C.dayStats(cyc, nk.k);
    return { who: 'az', text: D.md(nk.k) + ' 排了 ' + (ts.total || (cyc.schedule[nk.k] || []).length) + ' 项、' + (ts.min || 0) + ' 分钟，不用现在操心。' };
  }
  if (/调|改|加练|多/.test(t)) {
    return { who: 'az', text: '要调计划的话，去「新建」重新走一遍四步向导；在计划预览里点选休息日可以挪到别的日子。' };
  }
  if (/你好|在吗|hi|hello/i.test(t)) {
    return { who: 'az', text: '在的。今天还剩 ' + left + ' 项，' + leftMin + ' 分钟。要不要我按「最短优先」帮你排一下？' };
  }
  if (/下一步|先做哪|做什么|学什么/.test(t)) {
    if (!cyc) return { who: 'az', text: '先建一个计划吧，我才能告诉你从哪儿开始。' };
    const pend = cyc.items.filter(i => C.taskOf(i.id).status !== 'done').sort((a, b) => a.minutes - b.minutes);
    if (!pend.length) return { who: 'az', text: '全部做完了，今天可以收工了。' };
    return { who: 'az', text: '最短的是「' + pend[0].title + '」，' + pend[0].minutes + ' 分钟，先做它。' };
  }
  if (/谢谢|谢了|感谢/.test(t)) return { who: 'az', text: '不客气，去忙吧。' };
  if (/再见|拜拜|晚安/.test(t)) return { who: 'az', text: '明天见，我把今天存好了。' };
  if (/制作方|谁做|谁开发|谁写|谁创造|作者|出品|哪个公司|什么公司|哪个团队|哪家公司|哪个学校|vibe/i.test(t)) {
    return { who: 'az', text: '我是阿拆——某个在校大学生的 vibe coding 作品，一只陪你拆计划的小狗。' };
  }
  if (/你是谁|你叫什么|你是什么/.test(t)) return { who: 'az', text: '我是阿拆，这只陪你拆计划的小狗——某个在校大学生的 vibe coding 作品。' };
  return { who: 'az', text: '我记下了。关于计划的事我可以做三件：报今天的剩余、解释顺延与积压、帮你把剩下的挪到明天。想拆任务的话，点开任意一条任务进详情页，那里才是拆解的地方。' };
}

Page({
  data: {
    msgs: [], input: '', typing: false,
    quotaLeft: 10, quotaLimit: 10,
    scrollTarget: '', chips: ['怎么拆解每日任务', '积压是什么意思', '顺延是什么意思'],
    statusBar: 20, navRight: 12, daySep: ''
  },

  onLoad() {
    let statusBar = 20, navRight = 12;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBar = info.statusBarHeight || 20;
      const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (mb) navRight = Math.max(12, info.windowWidth - mb.left + 6);
    } catch (e) {}
    const now = Date.now();
    const day = chatDayKey(now);
    const saved = readChatStore();
    let msgs, daySep;
    if (saved && saved.day === day && Array.isArray(saved.msgs) && saved.msgs.length) {
      msgs = saved.msgs;
      daySep = saved.daySep || chatDaySep(now);
    } else {
      msgs = [chatGreeting()];
      daySep = chatDaySep(now);
      writeChatStore({ day: day, daySep: daySep, msgs: msgs });
    }
    this._chatDay = day;
    this.setData({ msgs: msgs, statusBar: statusBar, navRight: navRight, daySep: daySep });
    this.scheduleChatReset();
    this.scrollBottom();
    this.refreshQuota();
  },
  onShow() {
    this.ensureChatDay();
    this.refreshQuota();
  },
  onHide() { this.saveChat(); },
  onUnload() {
    this.saveChat();
    if (this._chatResetTimer) { clearTimeout(this._chatResetTimer); this._chatResetTimer = null; }
  },
  ensureChatDay() {
    const now = Date.now();
    const day = chatDayKey(now);
    if (this._chatDay === day) return false;
    this._chatDay = day;
    const daySep = chatDaySep(now);
    const msgs = [chatGreeting()];
    this.setData({ msgs: msgs, daySep: daySep, typing: false });
    writeChatStore({ day: day, daySep: daySep, msgs: msgs });
    return true;
  },
  saveChat() {
    const msgs = (this.data.msgs || []).filter(function (m) { return m && m.who && m.who !== 'typing' && m.id !== 'chatTyping'; });
    writeChatStore({ day: chatDayKey(Date.now()), daySep: this.data.daySep || chatDaySep(Date.now()), msgs: msgs });
  },
  scheduleChatReset() {
    if (this._chatResetTimer) clearTimeout(this._chatResetTimer);
    const now = Date.now();
    const next = new Date(now);
    next.setHours(CHAT_RESET_HOUR, 0, 0, 0);
    if (next.getTime() <= now) next.setDate(next.getDate() + 1);
    const wait = Math.min(Math.max(1000, next.getTime() - now + 500), 2147483647);
    this._chatResetTimer = setTimeout(() => {
      this.ensureChatDay();
      this.scheduleChatReset();
    }, wait);
  },
  scrollBottom() {
    this.setData({ scrollTarget: '' });
    setTimeout(() => this.setData({ scrollTarget: 'chBottom' }), 60);
  },
  async refreshQuota() {
    try {
      const app = getApp();
      if (app && app.ready) await app.ready;
      this.setData({ quotaLeft: 10, quotaLimit: 10 }); /* 默认值，等 server 回包覆盖 */
      const r = await Cloud.login();
      if (r && r.ok && r.quota) this.setData({ quotaLeft: r.quota.left, quotaLimit: r.quota.limit });
    } catch (e) { console.warn('[chat] quota', e); }
  },
  onInput(e) {
    let v = String(e.detail.value || '');
    if (v.length > 120) { v = v.slice(0, 120); U.toast('最大范围 120 字'); }
    this.setData({ input: v });
  },
  onChip(e) {
    const v = e.currentTarget.dataset.v;
    this.setData({ input: v });
    this.onSend();
  },
  onSend() {
    this.ensureChatDay();
    const text = String(this.data.input || '').trim();
    if (!text) return;
    if (this.data.typing) { U.toast('阿拆还在回上一条，稍等一下'); return; }
    const msgs = this.data.msgs.slice();
    const S = C.getS();
    if (S && !S.firstChatAt) { S.firstChatAt = C.D.todayKey(); C.saveState(); }
    msgs.push({ who: 'me', id: 'm' + msgs.length, text: text.slice(0, 120) });
    this.setData({ msgs: msgs, input: '' });
    this.saveChat();
    this.scrollBottom();

    const local = localIntent(text, msgs);
    if (local) {
      msgs.push(azMsg(local.text, msgs));
      this.setData({ msgs: msgs });
      this.saveChat();
      this.scrollBottom();
      return;
    }
    if (this.data.quotaLeft <= 0) {
      msgs.push(sysMsg('今天和阿拆的 AI 对话 ' + this.data.quotaLimit + ' 次用完了，下面先用本地规则答复（明天 0 点恢复）', msgs));
      const lr = replyFor(text, msgs);
      msgs.push(azMsg(lr.text, msgs));
      this.setData({ msgs: msgs });
      this.saveChat();
      this.scrollBottom();
      return;
    }
    const histAll = msgs.filter(m => m.who === 'me' || m.who === 'az').map(m => ({ who: m.who, text: plain(m.text) }));
    const histSend = histAll.slice(Math.max(0, histAll.length - 7), histAll.length - 1);
    this.setData({ typing: true });
    this.scrollBottom();
    Cloud.aiChat(text, histSend).then((r) => {
      const list = this.data.msgs.slice();
      let left = this.data.quotaLeft;
      let limit = this.data.quotaLimit || 10;
      if (r && r.ok) {
        if (typeof r.left === 'number') left = r.left;
        if (typeof r.limit === 'number') limit = r.limit;
        if (r.limited) {
          list.push(sysMsg('今天和阿拆的 AI 对话 ' + limit + ' 次用完了，下面先用本地规则答复（明天 0 点恢复）', list));
          const lr = replyFor(text, list);
          list.push(azMsg(lr.text, list));
        } else if (r.reply) {
          list.push(azMsg(r.reply, list));
        } else {
          list.push(sysMsg('AI 这次没答上（' + (r.error || '网络或模型异常') + '），先用本地规则答复', list));
          const lr = replyFor(text, list);
          list.push(azMsg(lr.text, list));
        }
      } else {
        list.push(sysMsg('AI 这次没答上（' + ((r && r.error) || '调用失败') + '），先用本地规则答复', list));
        const lr = replyFor(text, list);
        list.push(azMsg(lr.text, list));
      }
      this.setData({ msgs: list, typing: false, quotaLeft: left, quotaLimit: limit });
      this.saveChat();
      this.scrollBottom();
    }).catch((err) => {
      const list = this.data.msgs.slice();
      list.push(sysMsg('AI 这次没答上（' + String((err && err.errMsg) || err || '网络异常') + '），先用本地规则答复', list));
      const lr = replyFor(text, list);
      list.push(azMsg(lr.text, list));
      this.setData({ msgs: list, typing: false });
      this.saveChat();
      this.scrollBottom();
    });
  }
});
