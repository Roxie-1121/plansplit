/* 条件更新（CAS）数据访问层
 * 背景：本环境是 CloudBase PG/pgdoc，事务为 READ COMMITTED，读后写不会被检测为冲突。
 * 因此 rev 校验、用户配额、计划 token 都使用「where 旧版本 + update/stats.updated」的 CAS 循环。
 * 不依赖 db.runTransaction；需要 wx-server-sdk >= 4 的 where().update 与 db.command.exists。
 */
'use strict';

function msgOf(e) { return String((e && (e.errMsg || e.message)) || e); }
function isDupError(e) {
  return /duplicate|already exists|already exist|E11000|unique constraint|重复/i.test(msgOf(e));
}
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

function createCas(db, getDoc) {
  const _ = db && db.command;
  function existsFalse() { return _ && typeof _.exists === 'function' ? _.exists(false) : null; }

  async function saveStateAtomic(input) {
    const openid = input.openid;
    const expectedRev = input.expectedRev;
    const hasExpected = expectedRev !== undefined && expectedRev !== null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const cur = await getDoc('states', openid);
      const curRev = cur ? (Number(cur.rev) || 0) : 0;
      if (hasExpected && Number(expectedRev) !== curRev) {
        return { conflict: true, rev: curRev, updatedAt: cur ? (cur.updatedAt || 0) : 0 };
      }
      const updatedAt = Number(input.ms) || Date.now();
      const nextRev = curRev + 1;
      const doc = {
        openid: openid,
        rev: nextRev,
        state: input.state,
        size: Number(input.size) || 0,
        schemaVersion: Number(input.schemaVersion) || 0,
        updatedAt: updatedAt
      };
      if (!cur) {
        try {
          await db.collection('states').add({ data: Object.assign({ _id: openid }, doc) });
          return { conflict: false, rev: nextRev, updatedAt: updatedAt, size: doc.size };
        } catch (e) {
          if (!isDupError(e)) throw e;
          if (hasExpected) {
            const now = await getDoc('states', openid);
            return { conflict: true, rev: now ? (Number(now.rev) || 0) : 0, updatedAt: now ? (now.updatedAt || 0) : 0 };
          }
          continue;
        }
      }
      const cond = { _id: openid };
      if (cur.rev === undefined || cur.rev === null) {
        const ex = existsFalse();
        if (!ex) return { conflict: true, rev: curRev, updatedAt: cur.updatedAt || 0 };
        cond.rev = ex;
      } else {
        cond.rev = curRev;
      }
      const res = await db.collection('states').where(cond).update({ data: doc });
      if (res && res.stats && Number(res.stats.updated) >= 1) {
        return { conflict: false, rev: nextRev, updatedAt: updatedAt, size: doc.size };
      }
      if (!hasExpected) continue;
      const now = await getDoc('states', openid);
      return { conflict: true, rev: now ? (Number(now.rev) || 0) : 0, updatedAt: now ? (now.updatedAt || 0) : 0 };
    }
    throw new Error('STATE_CAS_RETRY_EXHAUSTED');
  }

  async function mutateUserAtomic(openid, mutator) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const cur = await getDoc('users', openid);
      const user = cur ? clone(cur) : null;
      const out = await mutator(user);
      if (!out) return null;
      if (!out.write) return out.value;
      const next = Object.assign({}, out.user || user || {});
      delete next._id;
      next.openid = openid;
      if (!cur) {
        next.quotaRev = 1;
        try {
          await db.collection('users').add({ data: Object.assign({ _id: openid }, next) });
          return out.value;
        } catch (e) {
          if (isDupError(e)) continue;
          throw e;
        }
      }
      const prevRev = (cur.quotaRev === undefined || cur.quotaRev === null) ? 0 : (Number(cur.quotaRev) || 0);
      next.quotaRev = prevRev + 1;
      const cond = { _id: openid };
      if (cur.quotaRev === undefined || cur.quotaRev === null) {
        const ex = existsFalse();
        if (!ex) throw new Error('QUOTA_REV_UNAVAILABLE');
        cond.quotaRev = ex;
      } else {
        cond.quotaRev = prevRev;
      }
      const res = await db.collection('users').where(cond).update({ data: next });
      if (res && res.stats && Number(res.stats.updated) >= 1) return out.value;
    }
    throw new Error('USER_CAS_RETRY_EXHAUSTED');
  }

  return { saveStateAtomic: saveStateAtomic, mutateUserAtomic: mutateUserAtomic };
}

module.exports = { createCas: createCas };
