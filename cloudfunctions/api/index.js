/* 云函数 api：拆个计划小程序统一后端入口（静默登录 / 云端状态 / AI 对话 / 计划命名）
   - 启动与运行错误全部兜成 JSON（{ok:false,error,message}），方便小程序端直接显示原因
   - Key 已在同目录 _key.txt（仅服务端）；也可用环境变量 GLM_KEY 覆盖
   - 超时：请在云开发控制台把本函数超时调到 60s（config.json 里也写了 60） */
let cloud = null, sdkErr = '';
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (e) {
  sdkErr = String((e && e.message) || e);
}
let mods = { handleApi: null, glmChat: null, cnDate: null }, loadErr = '';
try {
  mods = Object.assign(mods, require('./lib/handler'), require('./lib/glm'), require('./lib/data'), require('./lib/cas'));
} catch (e) {
  loadErr = String((e && e.stack) || e);
}
let db = null, dbErr = '';
try { if (cloud) db = cloud.database(); } catch (e) { dbErr = String((e && e.message) || e); }

const ensured = {};
function isNoCollect(msg) {
  return /collection.*(not exist|not found)|DATABASE_COLLECTION_NOT_EXIST|集合不存在|resource is not found|no document database instance|-501001|-502005|database collection not exists/i.test(String(msg || ''));
}
async function ensureColl(coll) {
  if (ensured[coll]) return;
  try {
    if (db && typeof db.createCollection === 'function') await db.createCollection(coll);
  } catch (e) { /* 已存在 / 不支持自动建集合：忽略，后面 set 时再报具体错误 */ }
  ensured[coll] = true;
}
function msgOf(e) { return String((e && (e.errMsg || e.message)) || e); }
async function getDoc(coll, id) {
  try {
    const r = await db.collection(coll).doc(id).get();
    const doc = r.data || null;
    if (doc && typeof doc === 'object') { try { delete doc._id; } catch (e) {} }
    return doc;
  } catch (e) {
    const msg = msgOf(e);
    if (isNoCollect(msg)) {
      await ensureColl(coll);
      return null;
    }
    if (!/not exist|not found|does not exist|cannot find/i.test(msg)) console.warn('[getDoc]', coll, id, msg);
    return null;
  }
}
async function setDoc(coll, id, data) {
  const doc = Object.assign({}, data || {});
  delete doc._id;   /* 云端回写禁止带 _id */
  try {
    await db.collection(coll).doc(id).set({ data: doc });
  } catch (e) {
    const msg = msgOf(e);
    if (isNoCollect(msg)) {
      await ensureColl(coll);
      await db.collection(coll).doc(id).set({ data: doc });
      return;
    }
    throw e;
  }
}

let cas = null, casErr = '';
try { if (db && mods.createCas) cas = mods.createCas(db, getDoc); } catch (e) { casErr = msgOf(e); }

exports.main = async (event) => {
  if (!cloud || !db) return { ok: false, error: 'NO_SDK', message: sdkErr || dbErr || 'wx-server-sdk 不可用（依赖可能没装上）' };
  if (!mods.handleApi) return { ok: false, error: 'LOAD_ERROR', message: loadErr };
  if (!cas) return { ok: false, error: 'NO_CAS', message: casErr || 'CAS 数据访问层初始化失败' };
  let openid = '';
  try {
    const wxContext = cloud.getWXContext();
    openid = wxContext.OPENID || '';
  } catch (e) {
    return { ok: false, error: 'NO_OPENID', message: msgOf(e) };
  }
  try {
    await ensureColl('users');
    await ensureColl('states');
    return await mods.handleApi({
      event: event || {},
      openid: openid,
      getDoc: getDoc,
      setDoc: setDoc,
      saveStateAtomic: cas.saveStateAtomic,
      mutateUserAtomic: cas.mutateUserAtomic,
      glm: mods.glmChat,
      now: { ms: function () { return Date.now(); }, cnDate: function () { return mods.cnDate(Date.now()); } }
    });
  } catch (e) {
    console.error('[api] fatal', e);
    return { ok: false, error: 'INTERNAL', message: msgOf(e) };
  }
};
