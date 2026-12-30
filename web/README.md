# 拆个计划 · H5 作品展示 / CloudBase 部署说明

这个目录是给简历、面试和小范围体验用的网页版：

- `index.html`：作品落地页
- `demo.html`：从 H5 D 原型重新构建的交互 Demo，已改为读取 `config.js` 的 AI 地址
- `config.js`：部署后需要修改的唯一配置
- `demo.css`：隐藏原型侧栏/测试条，保留正式手机界面
- `v5/`：V5 介绍页使用的图片资源（保留这个目录层级）
- `assets/`：README 顶部的 H5 界面截图，只用于仓库展示，可不部署

H5 本身是纯静态文件，AI 密钥不在前端。AI 请求通过旁边的
`cloudfunctions/h5api` 云函数代理，密钥只放服务端。

## 一、部署 AI 代理（云函数 h5api）

### 1. 上传云函数
在微信开发者工具中打开项目根目录 `07-微信小程序`，确认当前云环境，然后：

- 左侧找到 `cloudfunctions/h5api`
- 右键 → **上传并部署：云端安装依赖**（这个函数没有外部依赖，但用这个入口最稳）

### 2. 配置 Key
到腾讯云 CloudBase 控制台 → 云函数 → `h5api` → 配置 → 环境变量：

- 名称：`GLM_KEY`
- 值：你的智谱 API Key（和 `cloudfunctions/api/_key.txt` 里的是同一个）

也可以把 `api/_key.txt` 复制到 `h5api/_key.txt` 一起上传，但**绝不要提交到 Git**。
环境变量方式更安全，推荐使用。

在 h5api 配置里确认超时时间为 **60 秒**。`config.json` 已写 60，部署后若控制台仍显示 3 秒，请手动修改。

### 3. 开启 HTTP 访问服务
CloudBase 控制台 → **HTTP 网关 / HTTP 访问服务** → 路由管理 → 新建：

- 域名：默认域名
- 路径：`/GLM`（注意大写）
- 关联类型：云函数
- 云函数：`h5api`

完成后会得到一个地址，格式类似：

```text
https://<环境ID>.<地域>.app.tcloudbase.com/GLM
```

以控制台实际显示的地址为准。先用浏览器打开这个地址，应返回：

```json
{"ok":true,"service":"plansplit-h5-ai","model":"glm-4-flash"}
```

### 4. 测试
把刚拿到的地址写进 `config.js`：

```js
window.PLANSPLIT_AI_GATE = 'https://你的环境ID.你的地域.app.tcloudbase.com/GLM';
```

如果不填，H5 仍可使用界面和本地模板拆解，但 AI 请求会自动按“未配置”处理。

## 二、部署网页（静态网站托管）

CloudBase 控制台 → 静态网站托管 → 开通/进入 → 上传文件：

把 `web` 目录下的内容上传到站点根目录：

```text
index.html
demo.html
config.js
demo.css
v5/
```

注意保留 `v5` 目录层级。`assets/` 只用于 README 展示，可以不上传。

上传后先用默认域名访问落地页：

- 能打开落地页
- 点「打开网页版 Demo」能进入 `demo.html`
- 打开 Demo 后能新建计划、打卡等
- 如果 AI 地址已经填写，新建计划时会走云函数代理

> CloudBase 默认域名只适合验证/内部演示；正式对外建议绑定已完成 ICP 备案的自有域名。
> 绑定自定义域名时按控制台要求准备 SSL 证书、DNS 解析、套餐与环境条件等。

## 三、h5api 的接口和安全边界

接口：

```
GET  /GLM            健康检查
POST /GLM            body: { system, user, temperature?, max_tokens? }
                     返回: { content } 或 { error: { message } }
```

服务端会：

- 固定调用 GLM 模型（默认 `glm-4-flash`，可由环境变量 `GLM_MODEL` 覆盖）
- 校验请求体，限制 system/user 长度与 max_tokens
- 按来源 IP 做简单限流：默认 30 次/分钟、200 次/天（可用 `H5_MAX_PER_MIN` / `H5_MAX_PER_DAY` 覆盖）
- 允许跨域（当前为 `*`），以便静态站点直接调用

这份限流是**单实例内存级**的，只适合作品展示和小范围体验。要公开发布，仍应补充：
登录/鉴权、持久化限流、IP/设备风控、内容安全、日志审计和正式 AI 服务合规。

## 四、GitHub 开源注意

不要提交：

- `cloudfunctions/api/_key.txt`
- `cloudfunctions/h5api/_key.txt`
- 任何真实 API Key、openid、用户计划/聊天数据
- `进展存档.txt`、内部测试截图等含私人内容的文件
- `project.private.config.json`、`node_modules/`

README 与落地页中的 GitHub 链接：https://github.com/Roxie-1121/plansplit。

## 五、本地预览

本项目不需要本地后端就能预览界面和本地模板拆解。用任意静态服务器指向 `web` 目录即可，例如：

```bash
npx serve web
```

如果要在本地连 h5api，可把 `config.js` 里的地址临时指向本地调试地址；不要提交本地地址或密钥。
