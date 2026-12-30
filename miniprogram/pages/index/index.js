const cloud = require('../../utils/cloud');

const LIMIT_TEXT = 120;

Page({
  data: {
    loading: true,
    openid: '',
    createdAtText: '',
    loginError: '',
    quotaLeft: '-', limit: 10,
    aiQuotaLeft: '-',
    stateInfo: '还没读',
    aiInput: '',
    aiBusy: false,
    replyText: '',
    replyMeta: '',
    steps: [
      { key: 'login', name: '静默登录（openid，零操作）', done: false },
      { key: 'state', name: '云端状态读取 / 写入（states 集合 + rev 防覆盖）', done: false },
      { key: 'chat', name: 'AI 对话 + 每日 10 次（服务端强制额度）', done: false },
      { key: 'name', name: 'AI 起默认计划名（≤7 字）', done: false },
      { key: 'engine', name: '移植引擎 JS（拆解 / 排程 / 语料 / 徽章 / 手账）', done: false },
      { key: 'screens', name: '按原型迁移 11 屏 UI（WXML / WXSS）', done: false },
      { key: 'deploy', name: '云端部署 + 真机验收', done: false }
    ]
  },

  onLoad() { this.refreshLogin(); },

  markStep(key) {
    const steps = this.data.steps.map(function (s) {
      return s.key === key ? Object.assign({}, s, { done: true }) : s;
    });
    this.setData({ steps: steps });
  },

  async refreshLogin() {
    this.setData({ loading: true, loginError: '' });
    try {
      const app = getApp();
      const r = (await app.getLogin()) || (await cloud.login());
      if (!r || !r.ok) {
        this.setData({ loading: false, loginError: (r && r.error ? r.error + (r.message ? '：' + r.message : '') : '未知错误') });
        return;
      }
      this.rev = r.state ? r.state.rev : 0;
      this.setData({
        loading: false,
        openid: r.openid || '',
        createdAtText: r.createdAt ? new Date(r.createdAt).toLocaleString() : '',
        quotaLeft: r.quota ? r.quota.left : '-',
        limit: (r.quota && r.quota.limit) || 10,
        aiQuotaLeft: r.aiQuota ? r.aiQuota.left : '-',
        stateInfo: r.state ? ('rev ' + r.state.rev + ' · ' + (r.state.size || 0) + ' 字节') : '云端还没有状态（首次使用）'
      });
      this.markStep('login');
    } catch (e) {
      this.setData({ loading: false, loginError: String((e && (e.errMsg || e.message)) || e) });
    }
  },

  async readState() {
    try {
      const r = await cloud.getState();
      if (!r || !r.ok) { wx.showToast({ title: '读取失败：' + ((r && r.error) || ''), icon: 'none' }); return; }
      this.rev = r.rev || 0;
      this.setData({ stateInfo: r.rev ? ('rev ' + r.rev + ' · 已读取') : '云端还没有状态' });
      this.markStep('state');
      wx.showToast({ title: '已读取', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: '读取失败', icon: 'none' });
    }
  },

  async writeState() {
    try {
      const r = await cloud.saveState({ pingAt: Date.now(), mark: '接入自检' }, this.rev || 0);
      if (r && r.ok) {
        this.rev = r.rev;
        this.setData({ stateInfo: 'rev ' + r.rev + ' · ' + r.size + ' 字节 · 刚刚写入' });
        this.markStep('state');
        wx.showToast({ title: '已写入云端', icon: 'success' });
      } else if (r && r.error === 'REV_CONFLICT') {
        this.setData({ stateInfo: '版本冲突（云端 rev ' + r.rev + '），请先点「读取云端」' });
        wx.showToast({ title: '版本冲突，请先读取', icon: 'none' });
      } else {
        wx.showToast({ title: '写入失败：' + ((r && r.error) || ''), icon: 'none' });
      }
    } catch (e) {
      wx.showToast({ title: '写入失败', icon: 'none' });
    }
  },

  onAiInput(e) {
    let v = (e.detail && e.detail.value) || '';
    if (v.length > LIMIT_TEXT) {
      v = v.slice(0, LIMIT_TEXT);
      const now = Date.now();
      if (now - (this._toastAt || 0) > 900) { this._toastAt = now; wx.showToast({ title: '最大范围 120 字', icon: 'none' }); }
    }
    this.setData({ aiInput: v });
  },

  async sendAi() {
    if (this.data.aiBusy) return;
    let text = (this.data.aiInput || '').trim();
    if (!text) { wx.showToast({ title: '先写一句想问的', icon: 'none' }); return; }
    if (text.length > LIMIT_TEXT) text = text.slice(0, LIMIT_TEXT);
    if (this.data.quotaLeft !== '-' && Number(this.data.quotaLeft) <= 0) {
      wx.showToast({ title: '今日对话 10 次已用完', icon: 'none' });
      return;
    }
    this.setData({ aiBusy: true, replyText: '', replyMeta: '', aiInput: '' });
    try {
      const hist = this._history || [];
      const r = await cloud.aiChat(text, hist);
      if (r && r.ok) {
        if (r.limited) {
          this.setData({ replyText: '今天的 10 次对话额度用完了，明天 0 点恢复；本地规则回答会在迁移聊天页时接上。',
            replyMeta: '剩余 0/' + r.limit + ' 次', quotaLeft: 0 });
        } else {
          if (r.reply) {
            this._history = hist.concat([{ who: 'me', text: text }, { who: 'az', text: r.reply }]).slice(-6);
          }
          this.setData({
            replyText: r.reply || ('AI 这次没答上（' + (r.error || '未知') + '），稍后再试'),
            replyMeta: '剩余 ' + r.left + '/' + r.limit + ' 次',
            quotaLeft: r.left
          });
          if (r.reply) this.markStep('chat');
        }
      } else {
        this.setData({ replyText: '调用失败：' + ((r && r.error) || '未知错误') });
      }
    } catch (e) {
      this.setData({ replyText: '调用失败：' + String((e && (e.errMsg || e.message)) || e) });
    } finally {
      this.setData({ aiBusy: false });
    }
  },

  async testName() {
    try {
      const r = await cloud.aiName('学做手冲咖啡', ['咖啡豆知识', '冲煮技巧']);
      if (r && r.ok) {
        this.markStep('name');
        this.setData({ aiQuotaLeft: r.aiLeft });
        wx.showToast({ title: '计划名：' + (r.name || '（空）'), icon: 'none', duration: 2000 });
      } else {
        wx.showToast({ title: '起名失败：' + ((r && r.error) || ''), icon: 'none' });
      }
    } catch (e) {
      wx.showToast({ title: '调用失败', icon: 'none' });
    }
  }
});
