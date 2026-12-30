/* 三方合并（base = 上次同步成功的云端快照，local = 本地，remote = 云端最新）
 * 策略：本地改动优先；只改了一侧时取改动侧；两侧都改时进入递归/数组按 id 等键合并。
 * 不依赖小程序 API，可被 Node 单测直接 require。
 */
'use strict';

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function get(o, k) { return has(o, k) ? o[k] : undefined; }

function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (isObj(v)) {
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) {
      return JSON.stringify(k) + ':' + canonical(v[k]);
    }).join(',') + '}';
  }
  return v === undefined ? 'undefined' : JSON.stringify(v);
}
function deepEqual(a, b) { return canonical(a) === canonical(b); }

/* 找出数组对象共同可用的主键：id > date > key > name；每个数组内部主键必须唯一。 */
function pickArrayKey(arrays) {
  const unions = arrays.filter(Array.isArray).reduce(function (a, x) { return a.concat(x); }, []);
  if (!unions.length) return null;
  const fields = ['id', 'date', 'key', 'name'];
  for (let fi = 0; fi < fields.length; fi++) {
    const f = fields[fi];
    let ok = true;
    for (let ai = 0; ai < arrays.length && ok; ai++) {
      const arr = arrays[ai];
      if (!Array.isArray(arr)) continue;
      const seen = {};
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!isObj(it) || it[f] === undefined || it[f] === null || it[f] === '') { ok = false; break; }
        const key = String(it[f]);
        if (seen[key]) { ok = false; break; }
        seen[key] = 1;
      }
    }
    if (ok) return f;
  }
  return null;
}

function mergeArrays(baseArr, localArr, remoteArr) {
  const base = Array.isArray(baseArr) ? baseArr : [];
  const local = Array.isArray(localArr) ? localArr : [];
  const remote = Array.isArray(remoteArr) ? remoteArr : [];
  const key = pickArrayKey([base, local, remote]);
  if (!key) return clone(local); /* 没有稳定主键时，两侧都改则本地优先 */
  function mapOf(arr) {
    const m = new Map();
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      if (isObj(it) && it[key] !== undefined && it[key] !== null && it[key] !== '') {
        const k = String(it[key]);
        if (!m.has(k)) m.set(k, it);
      }
    }
    return m;
  }
  const bm = mapOf(base), lm = mapOf(local), rm = mapOf(remote);
  const order = [], seen = {};
  function addOrder(arr) {
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      if (!isObj(it) || it[key] === undefined || it[key] === null || it[key] === '') continue;
      const k = String(it[key]);
      if (!seen[k]) { seen[k] = 1; order.push(k); }
    }
  }
  addOrder(base); addOrder(local); addOrder(remote);
  const out = [];
  for (let i = 0; i < order.length; i++) {
    const k = order[i];
    const merged = mergeValue(bm.get(k), lm.get(k), rm.get(k));
    if (merged !== undefined) out.push(merged);
  }
  return out;
}

function mergeObjects(base, local, remote) {
  const b = isObj(base) ? base : {};
  const keys = new Set(Object.keys(b).concat(Object.keys(local)).concat(Object.keys(remote)));
  const out = {};
  keys.forEach(function (k) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    const merged = mergeValue(get(b, k), get(local, k), get(remote, k));
    if (merged !== undefined) out[k] = merged;
  });
  return out;
}

function mergeValue(base, local, remote) {
  if (deepEqual(local, base)) return clone(remote);
  if (deepEqual(remote, base)) return clone(local);
  if (local === undefined) return undefined; /* 本地删除优先于云端修改 */
  if (remote === undefined) return clone(local); /* 本地修改优先于云端删除 */
  if (Array.isArray(local) && Array.isArray(remote)) return mergeArrays(base, local, remote);
  if (isObj(local) && isObj(remote)) return mergeObjects(base, local, remote);
  return clone(local); /* 真冲突：保留本地改动 */
}

function mergeState(base, local, remote) {
  return mergeValue(base, local, remote);
}

module.exports = { mergeState: mergeState, mergeValue: mergeValue, deepEqual: deepEqual, clone: clone, canonical: canonical };
