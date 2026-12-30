import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(dir, '..', '拆个计划-拆解实验-D.html');
const concept = path.resolve(dir, '..', '概念图-全11屏-V3.1.html');

const src = fs.readFileSync(concept, 'utf8');
const baseCss = src.slice(src.indexOf('<style>') + 7, src.indexOf('</style>'));
const appCss = fs.readFileSync(path.join(dir, '08-app.css'), 'utf8');
const parityCss = fs.readFileSync(path.join(dir, '09-parity.css'), 'utf8');
const shellHtml = fs.readFileSync(path.join(dir, '09-shell.html'), 'utf8');
const avatar = fs.readFileSync(path.join(dir, 'avatar.b64'), 'utf8').trim();

/* 小程序端（第一百零九/一百一十一批）把全站字体/间距放大了 10%；
   H5 保持与当前小程序同一套视觉：对共享样式做同样的属性放大，
   手账/目标地图/电池卡按小程序规则不走这轮放大。
   parity CSS 最后追加，用于承载需要精确值的页面补丁（比如顶栏、投入曲线）。 */
function scaleForParity(css) {
  const skipTokens = ['.jp-', '.jr-', '.tm-', '.kpi-hero', '.batt', '.kh', '.side', '.phone', '.testbar', '.homebar', '.statusbar', '.sidx', '.ai-probe', '.tb-btns', 'html', 'body'];
  const props = /^(?:font-size|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|gap|grid-gap|row-gap|column-gap|line-height)$/;
  const scaleValue = (prop, value) => {
    if (prop === 'line-height' && !/\d(?:px)/.test(value)) return value;
    return value.replace(/(-?\d*\.?\d+)px/g, (m, n) => {
      const v = Math.round(Number(n) * 1.1 * 100) / 100;
      return (v === 0 ? 0 : v) + 'px';
    });
  };
  return css.replace(/([^{}]+)\{([^{}]*)\}/g, (whole, selector, body) => {
    const sel = selector.trim();
    if (!sel || sel.startsWith('@')) return whole;
    if (/^(from|to|\d+(?:\.\d+)?%)$/.test(sel)) return whole;
    if (skipTokens.some(t => sel.includes(t))) return whole;
    const pieces = body.split(';').map(piece => {
      const idx = piece.indexOf(':');
      if (idx < 0) return piece;
      const prop = piece.slice(0, idx).trim();
      if (!props.test(prop)) return piece;
      return piece.slice(0, idx + 1) + scaleValue(prop, piece.slice(idx + 1));
    });
    return selector + '{' + pieces.join(';') + '}';
  });
}

const jsFiles = ['01-data.js', '01b-covers.js', '01c-avatars.js', '01d-badge-art.js', '02-engine.js', '02b-pep.js', '03-store.js', '04-ui.js', '04b-tour.js', '05-screens1.js', '05b-focus.js', '05c-slot.js', '05d-ai.js', '06-screens2.js', '07-screens3.js'];
let js = jsFiles.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n\n');
js = js.replace('%%AVATAR%%', avatar);

const html = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8">\n' +
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">\n' +
  '<title>拆个计划 PlanSplit · 拆解实验 D</title>\n<style>\n' +
  scaleForParity(baseCss) + '\n' + scaleForParity(appCss) + '\n' + parityCss + '\n</style>\n</head>\n' +
  shellHtml + '<script>\n' + js + '\n</scr' + 'ipt>\n</body>\n</html>\n';

fs.writeFileSync(out, html, 'utf8');
fs.writeFileSync(path.join(dir, 'bundle.check.js'), js, 'utf8');
console.log('built', out, (html.length / 1024).toFixed(1) + 'KB');
