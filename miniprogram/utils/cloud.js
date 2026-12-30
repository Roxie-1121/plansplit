/* 云函数统一调用封装：页面只认 action，不直接碰 wx.cloud */
const config = require('../config');

function callApi(action, data) {
  return new Promise(function (resolve, reject) {
    wx.cloud.callFunction({ name: config.apiFunctionName, data: Object.assign({ action: action }, data || {}) })
      .then(function (res) { resolve((res && res.result) || { ok: false, error: 'EMPTY_RESULT' }); })
      .catch(reject);
  });
}
function login() { return callApi('login'); }
function getState() { return callApi('state.get'); }
function saveState(state, rev) { return callApi('state.save', { state: state, rev: rev }); }
function aiChat(text, history) { return callApi('ai.chat', { text: text, history: history || [] }); }
function aiName(goal, stacks) { return callApi('ai.name', { goal: goal, stacks: stacks || [] }); }
function aiStacks(goal) { return callApi('ai.stacks', { goal: goal }); }
function aiSplit(payload) { return callApi('ai.split', payload || {}); }
function aiSteps(payload) { return callApi('ai.steps', payload || {}); }
function aiUnits(payload) { return callApi('ai.units', payload || {}); }

module.exports = {
  callApi: callApi, login: login, getState: getState, saveState: saveState,
  aiChat: aiChat, aiName: aiName, aiStacks: aiStacks, aiSplit: aiSplit, aiSteps: aiSteps, aiUnits: aiUnits
};
