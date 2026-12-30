/* 拆个计划 PlanSplit · 网页版 Demo 配置
 * 部署后，把 PLANSPLIT_AI_GATE 改成 CloudBase 云函数 HTTP 访问服务给你的地址，
 * 例如：https://<环境ID>.<地域>.app.tcloudbase.com/GLM
 * 留空时 H5 仍可运行，但 AI 拆解/问答会自动回落到本地规则。
 */
window.PLANSPLIT_AI_GATE = ''; // 部署时填 CloudBase HTTP 访问服务地址
window.PLANSPLIT_DEMO = true;
try { document.title = '拆个计划 PlanSplit · 网页版 Demo'; } catch (e) {}
