这是「拆个计划-手机端可交互整合原型-V3.2.html」的分模块源文件。
单文件成品已把所有内容内联，日常使用、发给别人看，直接用上一级那个 HTML 即可，不需要这个文件夹。
修改记录与最终效果存档：上一级的「手机端原型V3.2-修改记录与最终效果.txt」；
各模块的存档在 03-新建学习计划 / 04-每日任务 / 05-学习进度 / 06-周期台账 四个文件夹里。

当前成品：拆个计划-手机端可交互整合原型-V3.2.html（约 677KB，单文件、无外部依赖、双击可开）

────────────────────────────────────────
源文件清单（2026-12-16 更新）
────────────────────────────────────────
00. 数据与素材
  01-data.js        内容库：6 套预设模板（短视频剪辑 / 吉他弹唱 / 健身塑形 / 英语口语 / Python编程 / 甜点烘焙，各 5 个知识栈）的知识栈、知识点、画像梯子、动词表；
                    手账贴纸 STICKER_SET（18 个：☕ 🍀 🌙 ⭐ 🔥 ✏️ 🎯 📚 💪 🎵 😀 😌 😅 😢 🥳 😴 🤔 😎）+ 空白候选位 STICKER_SLOTS
  01b-covers.js     手账封面：10 张固定插画（内联 base64，600×450 JPEG；来自 01/03/04/05/06/07/08/09/10/11 组图）
  01c-avatars.js    阿拆表情：眯眼笑 / 闭眼犯困 / 平眯眼冥想（内联 base64，168px；原图在 avatar.b64）
  01d-badge-art.js  19 枚徽章图形章面：点亮态 SVG（暖橙渐变 + 白线图标）与未点亮态（同构灰米虚线 + 小锁），
                    badgeSvg(name, on) 用；渐变 defs（gMain / gL1 / gL3 / gL4）在 09-shell.html 里定义一次
  02-engine.js      引擎：分钟整形 shapeMinutes、贪心装填 pack、双向校准 planCycle、头像落档；
                    buildContent 给任务项 / 知识点 id 加每次唯一的 runTag（防止同名计划撞号共用打卡状态）
  02b-pep.js        阿拆语料：开篇 55 条 + 结算 35 条，条件含 通用 / 休息日 / 做了一半 / 积压过4小时 / 第 1 天 / 临近结束 / 久别重逢 /
                    含顺延 / 全部顺延 / 结算时完成 1 项 / 结算时完成 ≥2 项 / 结算时有移交 / 今日全处理完 / 今日无任务；
                    14 槽位，槽位为空或 0 不参选，同日期同进度抽到同一句
  03-store.js       状态（首次进入为空书架、无演示数据）：localStorage 持久化（plansplit.mobile.v3.2，STORE_REV=4）、seedState、
                    任务 / 休息日 / 顺延（含 deferFrom 来源记录）、暂停与继续、终止归档、续订、回收站（已归档手账 7 天 / 彻底删除）、
                    syncCycleStatus（未到起始日 = 待读、到起始日自动进行中）、deferWouldOverflow（顺延存量 ≥240 分钟不可再顺延）、
                    日期偏移（plansplit.dayOffset，配「推进下一日」测试条）
01. 外壳 / 引导
  04-ui.js          路由 Nav、toast、弹层（点遮罩或下拉关闭）、底栏、左侧 11 屏索引、深链、渲染错误兜底；
                    renderView（同页重渲染保留滚动、末尾扫徽章）、avatar(size, cls, mood) + pickMood（表情由文案 + 日期哈希决定，约一半平静）
  04b-tour.js       新手引导：无按钮（点屏幕继续 / 关闭）、整屏压暗只亮气泡与目标、自动滚进视野、气泡可置顶（place:'top'）、
                    当前页没有目标的步骤自动跳过；TOUR_GROUPS 12 组
  09-shell.html     页面骨架：侧栏（11 屏索引 + 模拟今天 / 推进下一日 / 回到今天 + 清空所有数据）、
                    .phone 内的 #stack / #toastBox / #layer / #coach / #badgeToast、隐藏 SVG 渐变 defs
02. 页面
  05-screens1.js    打卡 / 结算 / 顺延 / 多选 / 进度 / 书架 / 问问阿拆 / 单日明细 / 周期报告 / 徽章墙 / 徽章详情 / 徽章通知条 /
                    收集章 badgeListNow（按 周期 + 日期 + 章名 记，可重复章每天再拿到也弹）/ 时间参照阶梯 / 单位统计
  05b-focus.js      专注时钟：配置、歌词式运行层、休息、小结、专注统计（专注时长另算）
  05c-slot.js       并行时段：占用计算、最近空档日、冲突弹层、起始日选择器
  05d-ai.js         AI 网关：aiAsk（本地 proxy /glm，7 天缓存、90s 超时、失败返回 null）+ 三个接入点：aiFillStacks（目标→知识栈）/ aiFillSplit（知识栈+预算→任务项）/ aiStepsFor（再拆解）；
  06-screens2.js    新建计划四步向导（目标 / 选栈与比重 / 参数 / 日历预览）；模板原名、计划名最多 7 字、同名拦截、
                    休息日最多 6 天、至少 1 个活跃日、预览页拖拽、冲突改期或存为待读
  07-screens3.js    任务详情（AI 再拆解 / 移至明日 / 删除）/ 手账（16K 单页书：封面图轮换、贴纸拖拽、手记、每日页、今天的章、进度条实时翻页）/
                    启动 / 老存档迁移（ensureStateShape + dedupeIdsAcrossCycles）/ 测试条绑定 / 清空数据绑定
  08-app.css        在概念图 V3.1 视觉之上追加的外壳与组件样式
   avatar.b64        阿拆原图头像（内联进成品，保证单文件可移植）
   build.mjs         拼接构建脚本（jsFiles 列表：01 / 01b / 01c / 01d / 02 / 02b / 03 / 04 / 04b / 05 / 05b / 05c / 06 / 07）
   bundle.check.js   （node --check 用的临时副本，可删）

改完任何一个文件后，在本目录执行（需要 Node）：
    node build.mjs
就会重新生成上一级目录里的单文件成品。建议顺手 node --check bundle.check.js 过一遍语法。

────────────────────────────────────────
改动历史（最近）
────────────────────────────────────────
· 详见上一级「手机端原型V3.2-修改记录与最终效果.txt」的 六·补 1 ~ 六·补 33（2026-12-15 ~ 12-16）；
  各模块存档已同步追加「补充（2026-12-16）」章节。
· 本地存档：localStorage 键 plansplit.mobile.v3.2（旧版本存档会被 STORE_REV 校验丢弃 / 或由 ensureStateShape 迁移撞号 id）；
  模拟日期偏移存 plansplit.dayOffset。

[交付目录] 手机端静态稿\拆解动画方案\ 放 3 版拆解 loading 树形动画 demo（方案 1 生长树已接进第 3 步，2/3 留档）；方案 1 与当前 loading 页结构对应：splitTreeInit()/splitTreeProgress()/updateSplitLoading() 在 06-screens2.js。

[输入上限] 学习目标 60 字 / 计划名称 7 字 / 今日手记 80 字 / 结算手记 80 字 / 聊天消息 120 字 / 任务再拆解 60 字；其余表单（起始日、7~90 天、15~240 分钟、权重 0~100）为原生或 JS 有界。

[问问阿拆 AI 对话] 05d-ai.js 里 PLANSPLIT_KB（产品知识库）+ chatUserData()（当前用户数据）+ aiChatAsk(text,hist)；05-screens1.js 里 chatQuotaLeft/chatQuotaUse/chatLocalIntent 与 send 流程；每日 10 次 AI 额度存 S.chatQuota={date,used}；输入上限 toast 用 04-ui.js limitToast(max)。
