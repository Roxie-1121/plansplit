// 从 h5-src 重新生成 web/demo.html（需 Node 18+）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'h5-src', '_build');
execFileSync(process.execPath, [path.join(srcDir, 'build.mjs')], { cwd: srcDir, stdio: 'inherit' });
const output = path.join(root, 'h5-src', '拆个计划-拆解实验-D.html');
let html = fs.readFileSync(output, 'utf8');
html = html.replace('<title>拆个计划 PlanSplit · 拆解实验 D</title>', '<title>拆个计划 PlanSplit · 网页版 Demo</title>');
html = html.replace('</head>', '  <link rel="stylesheet" href="./demo.css?v=20261229e">\n  <script src="./config.js?v=20261229e"></script>\n</head>');
const target = path.join(root, 'web', 'demo.html');
fs.writeFileSync(target, html);
console.log('built', target, (Buffer.byteLength(html) / 1024).toFixed(1) + 'KB');
