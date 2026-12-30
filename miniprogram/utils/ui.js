/* 小程序视图小工具：阿拆表情选择 / 头像路径 / toast */
const MOODS = ['happy', 'sleepy', 'zen'];
function pickMood(seedText) {
  const s = String(seedText || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  const D = require('./core').D;
  const day = (D && D.todayKey) ? D.todayKey() : '';
  let dh = 0;
  for (let i = 0; i < day.length; i++) dh = (dh * 7 + day.charCodeAt(i)) % 9973;
  const combo = (h + dh) % 10;
  if (combo < 5) return '';
  return MOODS[(combo - 5) % MOODS.length];
}
function avatarFor(mood) {
  return '/assets/ava/ava-' + (mood || 'main') + '.jpg';
}
function toast(title, icon) {
  try { wx.showToast({ title: String(title || ''), icon: icon || 'none', duration: 2200 }); } catch (e) {}
}
/* 自定义导航主页面：让大标题从胶囊下方开始（px），避免和右上胶囊重叠 */
function topPad() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
    if (mb && mb.bottom) return mb.bottom + 6;
    return (info.statusBarHeight || 20) + 40;
  } catch (e) { return 64; }
}
/* 三个主页面大标题回到 H5 位置：当前 nav-space 用了胶囊底部，标题再上移到 H5 的「状态栏下方」 */
function titleShift() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
    const top = (mb && mb.bottom) ? mb.bottom + 6 : ((info.statusBarHeight || 20) + 40);
    return Math.max(0, Math.round(top - (info.statusBarHeight || 20)));
  } catch (e) { return 40; }
}
/* 顶部安全距离：H5 topbar 紧贴状态栏；胶囊区域只给右侧元素让位，不再把整行挤到下一行 */
function navTop() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    return info.statusBarHeight || 20;
  } catch (e) { return 20; }
}
function capsulePad() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const mb = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
    if (mb && mb.left) return Math.max(12, info.windowWidth - mb.left + 6);
  } catch (e) {}
  return 12;
}
/* 计划标签与书架书本同色（书架 BOOK_COLORS 顺序 = c-cream/c-blue/c-ink/c-sage） */
const BOOK_COLORS = ['c-cream', 'c-blue', 'c-ink', 'c-sage', 'c-orange', 'c-plum', 'c-teal', 'c-rose']; /* 与书架 8 色一致（未归档最多 8 本，不重复；归档 c-gray 不占色） */
function bookColorClass(cycles, cyc) {
  if (!cyc) return 'c-cream';
  if (cyc.bookColor) return cyc.bookColor;
  const C = require('./core');
  return C.bookColorByCycle(cyc);
}
module.exports = { pickMood: pickMood, avatarFor: avatarFor, toast: toast, topPad: topPad, titleShift: titleShift, navTop: navTop, capsulePad: capsulePad, bookColorClass: bookColorClass };
