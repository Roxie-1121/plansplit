# H5 源文件

这里是网页版 Demo 的分模块源码，原本来自「拆解实验 D」交互原型。

`_build/` 内是各个 JS / CSS / HTML 模块；`概念图-全11屏-V3.1.html` 提供基础视觉样式。
AI 网关在 `_build/05d-ai.js`，已改为优先读取 `window.PLANSPLIT_AI_GATE`，本地开发不定义时仍回退到 `http://127.0.0.1:8787/glm`。

## 重新构建网页 Demo

在仓库根目录执行：

```bash
node scripts/build-web.mjs
```

脚本会先调用 `h5-src/_build/build.mjs` 生成单文件，再注入 `config.js` 和 `demo.css` 引用，输出到 `web/demo.html`。
