/* ==========================================================================
   新手引导：阿拆头像 + 气泡（按页面分组、逐步提示）
   ========================================================================== */
const TOUR_GROUPS = {
  welcome: [
    { target: '[data-go="wizard"]', title: '先建一个学习计划', text: '你好，我是阿拆。书架现在还是空的。点下面这个按钮，说说你想学什么，我把它拆成每天能做的小事。' }
  ],
  wiz1: [
    { target: '.goal-input', title: '第一步 · 说说想学什么', text: '写一句目标，比如「绘画入门」；也可以点下面的预设模板，我直接带入知识栈。写好后点「下一步 · 配置参数」。' }
  ],
  wiz2: [
    { target: '.card.group', title: '第二步 · 把参数定下来', text: '先定计划名称、起始日期和学习期限。' },
    { target: '#minBlock', title: '每日投入', text: '拖滑块定每天投入多少分钟（30~160）。任务按分钟精确排满当日投入，不预留弹性时间。' },
    { target: '.dchips', title: '休息日', text: '点一下哪几天休息：休息日不排任务，日历上会置灰。' },
    { target: '.wrows', title: '知识栈比重', text: '拖动滑块调各栈的比重，合计恒为 100%；比重高的那栈会多排时间。改完点「下一步 · 确认拆解」。' }
  ],
  wiz3: [
    { target: '.cand', title: '第三步 · 勾选拆解出来的任务项', text: '这些是按比重拆出来的知识点和任务项。点前面的勾可以去掉不想要的，至少要留一个知识点。' },
    { target: '[data-act="toPreview"]', title: '确认拆解结果', text: '没问题就点「生成预览」，看一眼按天排出来的日历。' }
  ],
  wiz4: [
    { target: '.cal2', title: '第四步 · 日历预览', text: '点日历上的某一天，就能看那天的任务；灰色的休息日可以直接拖到别的日子。' },
    { target: '[data-act="enable"]', title: '启用计划', text: '都排得下就点这里，计划正式开始并回到打卡页。' }
  ],
  day1: [
    { target: '[data-act="chk"]', title: '第一天 · 打卡', text: '做完点左边的圆圈勾掉。做不完就长按卡片进入多选，可以顺延到后面几天。' },
    { target: '.topacts.tri', title: '右上角两个图标', text: '依次是：专注时钟、写今日手记。' },
    { target: '.btn-settle', title: '今日结算', text: '任务做到一半就能点「结算」，剩下的会顺延到明天；结算后写一句手记，这一天就进手账了。' }
  ],
  focus: [
    { target: '.flist', place: 'top', title: '专注 · 选这次做哪几项', text: '默认全选今天没做完的任务，可以点掉不想做的；下面的休息时长（3 / 5 / 10 分钟）决定每完成一项休息多久。' },
    { target: '#beginFocus', place: 'top', title: '开始专注', text: '按实际走过的时间计时，做完一项点「完成这项」会自动进休息；中途可以最小化，切后台也照常计时。' }
  ],
  focusrun: [
    { target: '[data-act="foDone"]', title: '专注中', text: '圆环里是这一项的正计时。做完了点「完成这项」→ 自动休息；休息时可以「跳过休息」；随时可以「最小化」。' }
  ],
  task: [
    { target: '.ta-row.four', title: '任务详情 · 四个操作', text: '专注、完成打卡、移至明日、删除，都在这一排。' },
    { target: '[data-act="split"]', title: 'AI 再拆解', text: '觉得某一项还是太大？点「再拆解」，让阿拆把它拆成更小的步骤。' }
  ],
  progress: [
    { target: '.seg', title: '进度 · 切换范围', text: '「周 / 月 / 总体」三种统计范围，点一下就能切换。' },
    { target: '.kpi-hero', title: '这个周期走了多远', text: '完成率、活跃天数、日均完成都汇在这里。' },
    { target: '.heat', title: '打卡热力', text: '每个格子是一天，点任一天能看到那天做了什么。' },
    { target: '.jcard', title: '手账', text: '点这本小书，翻开这个周期的手账：封面、序、每天一页。', scrollBottom: true },
    { target: '.badges', title: '这个计划里攒下的章', text: '收集章是打卡行为掉落的：早鸟、月亮知道、一干二净、心无旁骛、超额怪，达到条件自动点亮。', scrollBottom: true }
  ],
  ledger: [
    { target: '.bk', title: '点一本书 → 翻开手账', text: '每本书就是一个计划的手账。点任意一本，就能翻开它的封面、序和每天一页。' },
    { target: '.bookcase', title: '书架', text: '第一层是在读和待读的计划，第二层是已归档的；左右滑动可以翻找。' },
    { target: '.trash-pill', title: '回收站', text: '已归档的手账删掉后会先放在这里，7 天内还能恢复。' },
    { target: '.badges', title: '徽章墙', text: '三组：第一次（全局只亮一次）、计划内收集章、技能等级；点章面能看获得条件。', scrollBottom: true }
  ],
  journal: [
    { target: '[data-jcover]', title: '封面', text: '轻触拍立得可轮替图片，每日表情贴纸可拖动。' },
    { target: '#jrSlider', title: '手账 · 翻页', text: '左右滑动可以翻页，也可以点或拖底下的进度条，悬停会显示页码。' },
    { target: '[data-jnote]', title: '写一句手记', text: '在每天那一页可以补一句手记，写进当天的记录里。' },
    { target: '.jr-acts', title: '暂停 / 终止', text: '暂停：回到书架上层（待读），数据和进度原样保留，下次给个起始日接着来。终止：归档并出报告，之后只能续订。' }
  ]
};

let COACH = null;   /* { group, idx, step } */

function tourIndex(group) { return (S.tour && S.tour[group]) || 0; }
function tourMark(group, idx) {
  S.tour = S.tour || {};
  S.tour[group] = idx + 1;
  saveState();
}

/* 把高亮框重新对准目标（页面进场动画/滚动之后位置会变） */
function coachReposition() {
  if (!COACH) return;
  const host = document.getElementById('coach');
  if (!host) return;
  const ring = host.querySelector('.cring');
  const bub = host.querySelector('.cbub');
  const step = COACH.step;
  const target = step.target ? document.querySelector(step.target) : null;
  if (!ring || !target) return;
  const r = target.getBoundingClientRect();
  const hr = host.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const pad = 6;
  ring.style.left = Math.round(r.left - hr.left - pad) + 'px';
  ring.style.top = Math.round(r.top - hr.top - pad) + 'px';
  ring.style.width = Math.round(r.width + pad * 2) + 'px';
  ring.style.height = Math.round(r.height + pad * 2) + 'px';
  if (bub) bub.classList.toggle('top', step.place === 'top' ? true : (step.place === 'bottom' ? false : ((r.top - hr.top) > hr.height * 0.55)));
}

/* 目标在滚动区外时，先把它滚到完整可见 */
function ensureTargetVisible(target) {
  const sc = target.closest && target.closest('.scroll');
  if (!sc) return;
  const sr = sc.getBoundingClientRect();
  const tr = target.getBoundingClientRect();
  if (tr.top >= sr.top + 10 && tr.bottom <= sr.bottom - 10) return;
  const pad = 12;
  if (tr.height > sr.height - pad * 2) {
    sc.scrollTop += (tr.top - sr.top) - pad;
  } else {
    sc.scrollTop += (tr.top - sr.top) - (sr.height - tr.height) / 2;
  }
  if (sc.scrollTop < 0) sc.scrollTop = 0;
}

function showTourStep(group) {
  const steps = TOUR_GROUPS[group] || [];
  let idx = tourIndex(group);
  let step = steps[idx];
  /* 当前页面没有这个目标的步骤直接跳过，不弹一个没有高亮的空框 */
  let hops = 0;
  while (step && step.target && !document.querySelector(step.target) && hops++ <= steps.length) {
    S.tour = S.tour || {};
    S.tour[group] = idx + 1;
    saveState();
    idx = tourIndex(group);
    step = steps[idx];
  }
  if (!step) {
    COACH = null;
    const h0 = document.getElementById('coach');
    if (h0) { h0.innerHTML = ''; h0.style.pointerEvents = ''; h0.onclick = null; }
    return;
  }
  const host = document.getElementById('coach');
  if (!host) return;
  const target = step.target ? document.querySelector(step.target) : null;
  COACH = { group: group, idx: idx, step: step };
  const ring = target
    ? '<i class="cring" style="left:0;top:0;width:0;height:0"></i>'
    : '<i class="cdim"></i>';
  const placeTop = step.place === 'top' || (!step.place && target && ((target.getBoundingClientRect().top - host.getBoundingClientRect().top) > host.getBoundingClientRect().height * 0.55));
  host.innerHTML = ring +
    '<div class="cbub' + (placeTop ? ' top' : '') + '">' +
      '<span class="cava"><img src="' + AVA + '" alt="阿拆"></span>' +
      '<div class="cmain"><b>' + step.title + '</b><p>' + step.text + '</p>' +
      '<span class="chint">' + (idx + 1 < steps.length ? '点屏幕继续' : '点屏幕关闭') + '</span>' +
      '</div>' +
    '</div>';
  host.style.pointerEvents = 'auto';
  COACH = { group: group, idx: idx, step: step };
  if (target) {
    if (step.scrollBottom) {
      const sc = target.closest && target.closest('.scroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
      else ensureTargetVisible(target);
    } else ensureTargetVisible(target);
  }
  coachReposition();
  /* 进场动画 16px 位移 + 布局稳定后再对一次 */
  requestAnimationFrame(coachReposition);
  setTimeout(coachReposition, 300);
  const dismiss = () => {
    if (!COACH) return;
    host.innerHTML = '';
    host.style.pointerEvents = '';
    host.onclick = null;
    COACH = null;
    tourMark(group, idx);
    if (tourIndex(group) < steps.length) showTourStep(group);
  };
  host.onclick = dismiss;
}

function tourShowGroup(group) {
  if (!TOUR_GROUPS[group]) return;
  if (tourIndex(group) >= TOUR_GROUPS[group].length) return;
  if (document.querySelector('#coach .cbub')) return;   /* 已经有一条在显示 */
  showTourStep(group);
}

function tourTick() {
  const host = document.getElementById('coach');
  if (host) { host.innerHTML = ''; host.style.pointerEvents = ''; host.onclick = null; }
  COACH = null;
  const cur = Nav.cur();
  if (!cur) return;
  const name = cur.name;
  let group = null;
  if (name === 'wizard') group = WIZ.loading ? null : ('wiz' + (WIZ.step || 1));
  else if (name === 'checkin') {
    if (!S.cycles.length) group = 'welcome';
    else {
      const c = activeCycle();
      if (c && dayStats(c, D.todayKey()).total > 0) group = 'day1';
    }
  }
  else if (name === 'progress') { if (activeCycle()) group = 'progress'; }
  else if (name === 'ledger') { if (S.cycles.length) group = 'ledger'; }
  else if (name === 'journal') group = 'journal';
  else if (name === 'task') group = 'task';
  if (group) tourShowGroup(group);
}

window.addEventListener('resize', coachReposition);
document.addEventListener('scroll', () => { if (COACH) coachReposition(); }, true);
