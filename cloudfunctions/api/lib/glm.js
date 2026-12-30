/* 云端调用智谱 GLM（只用 Node 内置 https，不依赖 fetch / 额外 npm 包） */
const https = require('https');
const fs = require('fs');
const path = require('path');
const ENDPOINT = { hostname: 'open.bigmodel.cn', path: '/api/paas/v4/chat/completions' };
const MODEL = process.env.GLM_MODEL || 'glm-4-flash';
/* Key 来源优先级：云函数环境变量 GLM_KEY → 同目录 ../_key.txt（仅服务端可见、已 gitignore） */
function readKey() {
  const fromEnv = (process.env.GLM_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try { return fs.readFileSync(path.join(__dirname, '..', '_key.txt'), 'utf8').trim(); } catch (e) { return ''; }
}

function extractContent(bodyText) {
  let j = null;
  try { j = JSON.parse(bodyText); } catch (e) { return ''; }
  if (!j) return '';
  if (j.error) {
    const e = j.error;
    return '';
  }
  const c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  return typeof c === 'string' ? c : '';
}

function glmChat(opt) {
  opt = opt || {};
  const key = opt.key || readKey();
  return new Promise(function (resolve) {
    if (!key) { resolve({ ok: false, kind: 'nokey', error: 'GLM_KEY 未配置' }); return; }
    const payload = JSON.stringify({
      model: opt.model || MODEL,
      temperature: (opt.temperature === undefined ? 0.6 : opt.temperature),
      max_tokens: opt.maxTokens || 600,
      messages: [
        { role: 'system', content: String(opt.system || '') },
        { role: 'user', content: String(opt.user || '') }
      ]
    });
    const req = https.request({
      hostname: ENDPOINT.hostname, path: ENDPOINT.path, method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'Authorization': 'Bearer ' + key
      }
    }, function (res) {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', function (c) { body += c; });
      res.on('end', function () {
        let j = null; try { j = JSON.parse(body); } catch (e) {}
        const errMsg = (j && j.error) ? String((j.error.message || j.error.code || j.error)) : '';
        if (res.statusCode !== 200) {
          resolve({ ok: false, kind: res.statusCode === 429 ? 'ratelimit' : (res.statusCode === 400 ? 'blocked' : 'http'), status: res.statusCode, error: errMsg.slice(0, 200) || ('HTTP ' + res.statusCode) });
          return;
        }
        const content = extractContent(body);
        if (!content) { resolve({ ok: false, kind: 'empty', status: res.statusCode, error: '模型没返回内容' }); return; }
        resolve({ ok: true, status: res.statusCode, content: content });
      });
    });
    req.setTimeout(opt.timeoutMs || 45000, function () {
      req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    });
    req.on('error', function (err) {
      const kind = /timeout|ETIMEDOUT|aborted/i.test(String((err && err.code) || '') + ' ' + String((err && err.message) || '')) ? 'timeout' : 'network';
      resolve({ ok: false, kind: kind, error: String((err && err.message) || err) });
    });
    req.write(payload);
    req.end();
  });
}

module.exports = { glmChat };
