/* 拆个计划 PlanSplit · H5 演示用 AI 代理
   - 只暴露一个受控的 HTTP 接口：GET 健康检查 / POST {system,user} -> {content}
   - 密钥只从云函数环境变量 GLM_KEY 或同目录 _key.txt 读取，绝不下发到前端
   - 用 CloudBase HTTP 访问服务调用；兼容 API 网关事件格式
   - 简单按 IP 限流 + 请求大小/模型参数限制，适合小范围作品演示；正式公开运营需接入鉴权/风控
*/
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');

const ENDPOINT = { hostname: 'open.bigmodel.cn', path: '/api/paas/v4/chat/completions' };
const MODEL = process.env.GLM_MODEL || 'glm-4-flash';
const MAX_SYSTEM_CHARS = 32000;
const MAX_USER_CHARS = 12000;
const MAX_TOKENS = 2048;
const UPSTREAM_TIMEOUT_MS = 50000;

function readKey() {
  const fromEnv = String(process.env.GLM_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try { return fs.readFileSync(path.join(__dirname, '_key.txt'), 'utf8').trim(); } catch (e) { return ''; }
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Max-Age': '600',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  };
}

function reply(statusCode, payload, extraHeaders) {
  const headers = Object.assign({}, corsHeaders(), extraHeaders || {});
  return {
    statusCode: statusCode,
    headers: headers,
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    isBase64Encoded: false
  };
}

function headerOf(event, name) {
  const headers = event && event.headers && typeof event.headers === 'object' ? event.headers : {};
  const target = String(name || '').toLowerCase();
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === target) return String(headers[k] || '');
  }
  return '';
}

function clientIp(event) {
  const xff = headerOf(event, 'x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const direct = headerOf(event, 'x-real-ip') || headerOf(event, 'x-client-ip');
  if (direct) return direct.trim();
  const ctx = event && event.requestContext && typeof event.requestContext === 'object' ? event.requestContext : {};
  const identity = ctx.identity && typeof ctx.identity === 'object' ? ctx.identity : {};
  return String(ctx.sourceIp || ctx.sourceIpAddress || identity.sourceIp || '').trim() || 'unknown';
}

/* 内存窗口限流：按实例生效，多实例不会互相共享；只用于降低演示接口被随意刷的概率。 */
const buckets = new Map();
const MAX_PER_MIN = Number(process.env.H5_MAX_PER_MIN || 30);
const MAX_PER_DAY = Number(process.env.H5_MAX_PER_DAY || 200);
function cnDay(ms) {
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function checkLimit(ip) {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b) {
    b = { minStart: now, minCount: 0, dayKey: cnDay(now), dayCount: 0 };
    buckets.set(ip, b);
  }
  if (now - b.minStart >= 60000) { b.minStart = now; b.minCount = 0; }
  const day = cnDay(now);
  if (b.dayKey !== day) { b.dayKey = day; b.dayCount = 0; }
  if (b.minCount >= MAX_PER_MIN) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((60000 - (now - b.minStart)) / 1000)) };
  }
  if (b.dayCount >= MAX_PER_DAY) return { ok: false, retryAfter: 3600 };
  b.minCount += 1;
  b.dayCount += 1;
  if (buckets.size > 3000) {
    const staleBefore = now - 24 * 3600 * 1000;
    for (const [k, v] of buckets) {
      if (v.minStart < staleBefore) buckets.delete(k);
    }
  }
  return { ok: true };
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function extractContent(bodyText) {
  let j = null;
  try { j = JSON.parse(bodyText); } catch (e) { return { error: '上游返回不是 JSON' }; }
  if (j && j.error) return { error: String(j.error.message || j.error.code || j.error).slice(0, 300) };
  const content = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (typeof content !== 'string' || !content.trim()) return { error: '模型没有返回内容' };
  return { content: content };
}

function callGLM(key, input) {
  return new Promise(function (resolve) {
    const payload = JSON.stringify({
      model: MODEL,
      temperature: clampNumber(input.temperature, 0, 1, 0.6),
      max_tokens: clampNumber(input.maxTokens, 64, MAX_TOKENS, MAX_TOKENS),
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user }
      ]
    });
    const req = https.request({
      hostname: ENDPOINT.hostname,
      path: ENDPOINT.path,
      method: 'POST',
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
        if (res.statusCode !== 200) {
          let msg = '';
          try {
            const j = JSON.parse(body);
            msg = j && j.error ? String(j.error.message || j.error.code || j.error) : '';
          } catch (e) {}
          resolve({ ok: false, status: res.statusCode, error: msg.slice(0, 240) || ('上游 HTTP ' + res.statusCode) });
          return;
        }
        const parsed = extractContent(body);
        if (parsed.error) { resolve({ ok: false, status: 502, error: parsed.error }); return; }
        resolve({ ok: true, status: 200, content: parsed.content });
      });
    });
    req.setTimeout(UPSTREAM_TIMEOUT_MS, function () {
      req.destroy(Object.assign(new Error('upstream timeout'), { code: 'ETIMEDOUT' }));
    });
    req.on('error', function (err) {
      const timedOut = /timeout|ETIMEDOUT|abort/i.test(String((err && err.code) || '') + ' ' + String((err && err.message) || ''));
      resolve({ ok: false, status: timedOut ? 504 : 502, error: timedOut ? '模型响应超时' : '模型服务连接失败' });
    });
    req.write(payload);
    req.end();
  });
}

function parseInput(event) {
  let body = event && event.body;
  if (event && event.isBase64Encoded) body = Buffer.from(String(body || ''), 'base64').toString('utf8');
  let obj = body;
  if (typeof body === 'string') {
    if (!body || body.length > 140000) return { error: '请求体为空或过大' };
    try { obj = JSON.parse(body); } catch (e) { return { error: '请求体不是合法 JSON' }; }
  }
  if (!obj || typeof obj !== 'object') return { error: '请求体格式不对' };
  const system = typeof obj.system === 'string' ? obj.system : '';
  const user = typeof obj.user === 'string' ? obj.user : '';
  if (!user.trim()) return { error: '缺少 user' };
  if (system.length > MAX_SYSTEM_CHARS || user.length > MAX_USER_CHARS) return { error: '输入内容过长' };
  return {
    system: system,
    user: user,
    temperature: obj.temperature,
    maxTokens: obj.max_tokens
  };
}

exports.main = async function (event) {
  event = event || {};
  const started = Date.now();
  const method = String(event.httpMethod || event.method || '').toUpperCase();
  const headers = corsHeaders();
  try {
    if (method === 'OPTIONS') return { statusCode: 204, headers: headers, body: '' };
    if (method === 'GET') return reply(200, { ok: true, service: 'plansplit-h5-ai', model: MODEL });

    if (!method) {
      return reply(400, { error: { message: '这个函数只通过 CloudBase HTTP 访问服务调用（GET / POST）' } });
    }
    if (method !== 'POST') return reply(405, { error: { message: '只支持 GET / POST' } });

    const key = readKey();
    if (!key) return reply(503, { error: { message: 'AI 代理未配置 GLM_KEY' } });

    const input = parseInput(event);
    if (input.error) return reply(400, { error: { message: input.error } });

    const ip = clientIp(event);
    const limit = checkLimit(ip);
    if (!limit.ok) {
      return reply(429, { error: { message: '调用太频繁，请稍后再试' } }, limit.retryAfter ? { 'Retry-After': String(limit.retryAfter) } : undefined);
    }

    const result = await callGLM(key, input);
    if (!result.ok) {
      const status = result.status === 400 ? 400 : (result.status === 429 ? 429 : (result.status === 504 ? 504 : 502));
      console.warn('[h5api] upstream failure', status, result.error, 'ms=' + (Date.now() - started));
      return reply(status, { error: { message: result.error || '模型调用失败' } });
    }
    console.log('[h5api] ok', 'ms=' + (Date.now() - started));
    return reply(200, { content: result.content });
  } catch (e) {
    console.error('[h5api] fatal', String((e && e.message) || e));
    return reply(500, { error: { message: '服务内部错误' } });
  }
};

/* 供本地测试/维护使用，不暴露给 HTTP 调用方。 */
exports._private = { readKey: readKey, checkLimit: checkLimit, parseInput: parseInput, callGLM: callGLM, buckets: buckets };
