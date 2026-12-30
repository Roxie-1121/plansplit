# 拆个计划 PlanSplit

> 把遥不可及的目标，拆成每天可以完成的小事。

**拆个计划**是一个学习计划 App：输入一个学习目标，AI 把它拆成知识栈、知识点和每天可完成的任务；再用打卡、顺延、专注、手账、进度、目标地图和徽章，把「我学过」变成看得见的轨迹。

项目从 H5 交互原型出发，逐步做成可直接在浏览器打开的 H5 作品，AI 通过 CloudBase 云函数代理接入；小程序端源码也保留在仓库中，当前公开演示以 H5 为主。

<p align="center">
  <img src="web/assets/screen-checkin.jpg" width="24%" alt="今日打卡">
  <img src="web/assets/screen-progress.jpg" width="24%" alt="学习进度">
  <img src="web/assets/screen-wizard.jpg" width="24%" alt="新建计划">
  <img src="web/assets/screen-chat.jpg" width="24%" alt="问问阿拆">
</p>

## 在线 Demo

- 网页版 Demo：`https://victorious-mastodon-d7bq9a4c5f9e-1564813109.tcloudbaseapp.com/demo.html`
- 介绍页：`https://victorious-mastodon-d7bq9a4c5f9e-1564813109.tcloudbaseapp.com/`
- GitHub：`https://github.com/Roxie-1121/plansplit`

部署方式见 [web/README.md](web/README.md)。H5 是单文件交互原型，**不需要安装**；数据保存在浏览器本地，AI 通过 CloudBase 函数代理。

## 功能

- **AI 拆解**：目标 → 3–5 个知识栈候选 → 配置期限 / 每日投入 / 休息日 / 权重 → 知识点与每日任务
- **本地兜底**：AI 失败或未配置时，仍可使用模板/本地引擎继续
- **今日打卡**：完成任务、结算、顺延、多选批量处理、今日手记
- **专注计时**：绑定具体任务，按实际经过时间正计时，支持休息与小结
- **进度与统计**：完成率、知识栈占比、时长累计、打卡热力、目标地图
- **手账与书架**：16K 单页手账、封面、贴纸、手记、归档/续订/回收站
- **徽章**：第一次、计划内、技能等级三组徽章，弹窗通知
- **问问阿拆**：带产品知识库和当前学习数据的对话助手
- **云端同步（小程序端源码参考）**：小程序端使用 CloudBase + PostgreSQL/pgdoc，带版本号和条件更新（CAS）与三方合并

## 技术架构

```text
H5 作品（单文件静态页 + config.js）
   └── POST /GLM
         ▼
   CloudBase 云函数 h5api（HTTP 访问网关）
         └── 智谱 GLM

小程序端源码（保留参考）
   微信小程序（WXML / WXSS / JS）
      │  wx.cloud.callFunction('api')
      ▼
   CloudBase 云函数 api
      ├── users / states（pgdoc）
      ├── CAS 更新、状态合并、AI 配额
      └── 智谱 GLM（AI 拆解 / 问答 / 起名）
```

**技术栈**：原生 HTML/CSS/JS、CloudBase 云函数、Node.js、智谱 GLM-4-Flash；仓库同时保留小程序端（WXML/WXSS/JS、PostgreSQL/pgdoc、CAS 条件更新）源码。

## 一些实现细节

- H5 的 AI 代理支持 CORS、请求体/长度校验、按 IP 限流，密钥只放服务端。
- H5 原型单文件内联资源，可直接静态部署。
- 小程序端源码：pgdoc 事务不保证 read-then-write 冲突检测，状态保存和配额使用**条件更新（CAS）**；本地状态与云端状态用**三方合并**，并保留冲突备份和启动恢复提示。
- 小程序端源码：AI 调用有服务端 JSON 结构校验、配额预留、失败释放；计划配额为每天 5 次，进行中计划同时最多 2 个。

## 目录结构

```text
.
├─ miniprogram/             小程序端源码（保留参考）
├─ cloudfunctions/
│  ├─ api/                  小程序端统一后端（保留）
│  └─ h5api/                H5 的 AI HTTP 代理
├─ tests/                   小程序端状态 / 存档 / 图表测试
├─ h5-src/                  H5 源文件（分模块）
├─ scripts/build-web.mjs    重新生成 web/demo.html
├─ web/                     作品落地页 + H5 Demo + 部署说明
├─ project.config.json      微信开发者工具工程配置（需填自己的 AppID）
└─ LICENSE
```

## 本地运行

### H5

```bash
npx serve web
```

不配置 AI 时，界面和本地模板拆解可直接用。启用 AI 见 [web/README.md](web/README.md)。

### 重新构建 H5

```bash
node scripts/build-web.mjs
```

### 小程序端源码（参考）

1. 用微信开发者工具导入仓库根目录（先填 `project.config.json` 的 AppID）；
2. 在 `miniprogram/config.js` 填自己的 CloudBase 环境 ID；
3. 开通 CloudBase（如为免费体验环境，函数超时锁 3 秒，需升级套餐并手动把 api 超时改为 60 秒）；
4. 部署 `cloudfunctions/api` 和 `cloudfunctions/h5api`，并按需配置 `GLM_KEY`。

> H5 / 小程序使用的 API Key 请放服务端环境变量或 `_key.txt`，不要提交到 Git。

### 测试

```bash
node --test cloudfunctions/h5api/test/http.test.cjs
node cloudfunctions/api/test/api.test.cjs
node tests/merge.test.cjs
node tests/sync.test.cjs
node tests/schema.test.cjs
node tests/chart.test.cjs
```

## 已知限制

- 当前公开演示以 H5 为主；小程序端源码保留在仓库中，未作为公开小程序发布。
- H5 是作品展示版：数据只保存在当前浏览器，没有账号体系和跨设备同步；小程序端源码有云端状态同步。
- H5 AI 代理为单实例内存限流，只适合小范围体验；公开发布前要补充鉴权、持久化限流、风控、内容安全与合规。
- 小程序端源码中的部分重度交互（拖拽、触摸）如需使用，仍建议在真机上验收。

AI 生成内容仅供学习规划参考。

## License

[MIT](LICENSE)
