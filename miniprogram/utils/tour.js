const C = require('./core');

const TOUR_GROUPS = {
  "welcome": [
    {
      "target": ".empty .h5-btn.btn-full",
      "title": "先建一个学习计划",
      "text": "你好，我是阿拆。书架现在还是空的。点下面这个按钮，说说你想学什么，我把它拆成每天能做的小事。"
    }
  ],
  "wiz1": [
    {
      "target": ".goal-input",
      "title": "第一步 · 说说想学什么",
      "text": "写一句目标，比如「绘画入门」；也可以点下面的预设模板，我直接带入知识栈。写好后点「下一步 · 配置参数」。"
    }
  ],
  "wiz2": [
    {
      "target": ".card.group",
      "title": "第二步 · 把参数定下来",
      "text": "先定计划名称、起始日期和学习期限。"
    },
    {
      "target": "#minBlock",
      "title": "每日投入",
      "text": "拖滑块定每天投入多少分钟（30~160）。任务按分钟精确排满当日投入，不预留弹性时间。"
    },
    {
      "target": ".dchips",
      "title": "休息日",
      "text": "点一下哪几天休息：休息日不排任务，日历上会置灰。"
    },
    {
      "target": ".wrows",
      "title": "知识栈比重",
      "text": "拖动滑块调各栈的比重，合计恒为 100%；比重高的那栈会多排时间。改完点「下一步 · 确认拆解」。"
    }
  ],
  "wiz3": [
    {
      "target": ".cand",
      "title": "第三步 · 勾选拆解出来的知识点",
      "text": "这些是按比重拆出来的知识点。点前面的勾可以去掉不想要的，至少要留一个知识点。"
    },
    {
      "target": "#tourToPreview",
      "title": "确认拆解结果",
      "text": "没问题就点「生成预览」，看一眼按天排出来的日历。"
    }
  ],
  "wiz4": [
    {
      "target": ".cal2",
      "title": "第四步 · 日历预览",
      "text": "点日历上的某一天，就能看那天的任务；灰色的休息日可以直接拖到别的日子。"
    },
    {
      "target": "#tourEnable",
      "title": "启用计划",
      "text": "都排得下就点这里，计划正式开始并回到打卡页。"
    }
  ],
  "day1": [
    {
      "target": ".task .chk",
      "title": "第一天 · 打卡",
      "text": "做完点左边的圆圈勾掉。做不完就长按卡片进入多选，可以顺延到后面几天。"
    },
    {
      "target": ".topacts.tri",
      "title": "右上角两个图标",
      "text": "依次是：专注时钟、写今日手记。"
    },
    {
      "target": ".btn-settle",
      "title": "今日结算",
      "text": "任务做到一半就能点「结算」，剩下的会顺延到明天；结算后写一句手记，这一天就进手账了。"
    }
  ],
  "focus": [
    {
      "target": ".flist",
      "place": "top",
      "title": "专注 · 选这次做哪几项",
      "text": "默认全选今天没做完的任务，可以点掉不想做的；下面的休息时长（3 / 5 / 10 分钟）决定每完成一项休息多久。"
    },
    {
      "target": "#beginFocus",
      "place": "top",
      "title": "开始专注",
      "text": "按实际走过的时间计时，做完一项点「完成这项」会自动进休息；中途可以最小化，切后台也照常计时。"
    }
  ],
  "focusrun": [
    {
      "target": "#foDone",
      "title": "专注中",
      "text": "圆环里是这一项的正计时。做完了点「完成这项」→ 自动休息；休息时可以「跳过休息」；随时可以「最小化」。"
    }
  ],
  "task": [
    {
      "target": ".ta-row.four",
      "title": "任务详情 · 四个操作",
      "text": "专注、完成打卡、移至明日、删除，都在这一排。"
    },
    {
      "target": "#tourSplit",
      "title": "AI 再拆解",
      "text": "觉得某一项还是太大？点「再拆解」，让阿拆把它拆成更小的步骤。"
    }
  ],
  "progress": [
    {
      "target": ".seg",
      "title": "进度 · 切换范围",
      "text": "「周 / 月 / 总体」三种统计范围，点一下就能切换。"
    },
    {
      "target": ".kpi-hero",
      "title": "这个周期走了多远",
      "text": "完成率、活跃天数、日均完成都汇在这里。"
    },
    {
      "target": ".heat",
      "title": "打卡热力",
      "text": "每个格子是一天，点任一天能看到那天做了什么。"
    },
    {
      "target": ".jcard",
      "title": "手账",
      "text": "点这本小书，翻开这个周期的手账：封面、序、每天一页。"
    },
    {
      "target": ".badges",
      "title": "这个计划里攒下的章",
      "text": "收集章是打卡行为掉落的：早鸟、月亮知道、一干二净、心无旁骛、超额怪，达到条件自动点亮。"
    }
  ],
  "ledger": [
    {
      "target": ".bookcase .bk",
      "title": "点一本书 → 翻开手账",
      "text": "每本书就是一个计划的手账。点任意一本，就能翻开它的封面、序和每天一页。"
    },
    {
      "target": ".bookcase",
      "title": "书架",
      "text": "第一层是在读和待读的计划，第二层是已归档的；左右滑动可以翻找。"
    },
    {
      "target": ".trash-ic",
      "title": "回收站",
      "text": "已归档的手账删掉后会先放在这里，7 天内还能恢复。"
    },
    {
      "target": ".badges",
      "title": "徽章墙",
      "text": "三组：第一次（全局只亮一次）、计划内收集章、技能等级；点章面能看获得条件。"
    }
  ],
  "journal": [
    {
      "target": "#tourJcover",
      "title": "封面",
      "text": "轻触拍立得可轮替图片，每日表情贴纸可拖动。"
    },
    {
      "target": "#jrSlider",
      "title": "手账 · 翻页",
      "text": "左右滑动可以翻页，也可以点或拖底下的进度条。"
    },
    {
      "target": "#tourJnote",
      "title": "写一句手记",
      "text": "在每天那一页可以补一句手记，写进当天的记录里。"
    },
    {
      "target": ".jr-acts",
      "title": "暂停 / 终止",
      "text": "暂停：回到书架上层（待读），数据和进度原样保留，下次给个起始日接着来。终止：归档并出报告，之后只能续订。"
    }
  ]
};


function compOf(page) { return page && page.selectComponent ? page.selectComponent('#tourGuide') : null; }
function mark(page, group, n) {
  const S = C.getS(); if (!S) return;
  S.tour = S.tour && typeof S.tour === 'object' ? S.tour : {};
  if ((S.tour[group] || 0) < n) { S.tour[group] = n; C.saveState(); }
}
function waitReady(fn) {
  const app = getApp();
  if (app && app.ready && app.ready.then) app.ready.then(fn).catch(fn);
  else fn();
}
function finish(page) {
  const comp = compOf(page); if (comp) comp.hide();
  if (page) page._tour = null;
}
function locate(page, selector, cb) {
  let tries = 0;
  function query() {
    const q = wx.createSelectorQuery();
    q.select(selector).boundingClientRect();
    q.exec(function (res) {
      const rect = res && res[0];
      if (!rect || !rect.width) {
        if (++tries < 14) { setTimeout(query, 160); return; }
        cb(null); return;
      }
      const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
      const wh = info.windowHeight || info.screenHeight || 667;
      if (rect.top >= 10 && rect.bottom <= wh - 12) { cb(rect); return; }
      /* 不在可视区：滚动页面把目标带进来 */
      const sq = wx.createSelectorQuery();
      sq.selectViewport().scrollOffset();
      sq.exec(function (sres) {
        const cur = sres && sres[0] ? (sres[0].scrollTop || 0) : 0;
        const top = Math.max(0, cur + rect.top - Math.min(180, wh * 0.28));
        try { wx.pageScrollTo({ scrollTop: top, duration: 180 }); } catch (e) {}
        setTimeout(function () {
          const q2 = wx.createSelectorQuery();
          q2.select(selector).boundingClientRect();
          q2.exec(function (r2) {
            const rr = r2 && r2[0];
            if (!rr || !rr.width) { cb(null); return; }
            const hv = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
            const hh = hv.windowHeight || hv.screenHeight || 667;
            if (rr.top >= -8 && rr.top <= hh - 24) cb(rr);
            else if (++tries < 5) { setTimeout(query, 180); }
            else cb(null);
          });
        }, 300);
      });
    });
  }
  query();
}
function showStep(page, idx) {
  const t = page && page._tour; if (!t) return;
  if (idx >= t.steps.length) { finish(page); return; }
  t.idx = idx;
  const step = t.steps[idx];
  locate(page, step.target, function (rect) {
    if (!page._tour || page._tour.group !== t.group || page._tour.idx !== idx) return;
    if (!rect) {
      mark(page, t.group, idx + 1);
      showStep(page, idx + 1);
      return;
    }
    const comp = compOf(page); if (!comp) return;
    const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
    const wh = info.windowHeight || info.screenHeight || 667;
    const pad = 6;
    const bubbleTop = step.place === 'top' ? true : (step.place === 'bottom' ? false : rect.top > wh * 0.55);
    comp.show({
      title: step.title, text: step.text,
      hint: idx + 1 < t.steps.length ? '点屏幕继续' : '点屏幕关闭',
      ring: { left: Math.round(rect.left - pad), top: Math.round(rect.top - pad), width: Math.round(rect.width + pad * 2), height: Math.round(rect.height + pad * 2) },
      bubbleTop: bubbleTop
    });
  });
}
function begin(page, group) {
  if (!page || !group || !TOUR_GROUPS[group]) return;
  const comp = compOf(page); if (!comp) return;
  if (comp.data && comp.data.visible) return;
  if (page._tour) return;
  const S = C.getS(); if (!S) return;
  const done = (S.tour && S.tour[group]) || 0;
  const steps = TOUR_GROUPS[group];
  if (done >= steps.length) return;
  page._tour = { group: group, idx: done, steps: steps };
  showStep(page, done);
}
function next(page) {
  const t = page && page._tour; if (!t) return;
  mark(page, t.group, t.idx + 1);
  showStep(page, t.idx + 1);
}
function skip(page) {
  const t = page && page._tour; if (!t) return;
  mark(page, t.group, t.steps.length);
  finish(page);
}
function groupFor(name, page) {
  const S = C.getS(); if (!S) return null;
  if (name === 'checkin') {
    if (!(S.cycles || []).length) return 'welcome';
    const cyc = C.activeCycle();
    if (cyc && C.dayStats(cyc, C.D.todayKey()).total > 0) return 'day1';
    return null;
  }
  if (name === 'progress') return C.activeCycle() ? 'progress' : null;
  if (name === 'ledger') return (S.cycles || []).length ? 'ledger' : null;
  if (name === 'journal') return 'journal';
  if (name === 'task') return 'task';
  if (name === 'focus') {
    const st = page && page.data && page.data.stage;
    if (st === 'config') return 'focus';
    if (st === 'running') return 'focusrun';
    return null;
  }
  return null;
}
function checkOnShow(page, name) {
  waitReady(function () {
    setTimeout(function () {
      const g = groupFor(name, page);
      if (g) begin(page, g);
    }, 520);
  });
}
function wizard(page, n) {
  waitReady(function () {
    setTimeout(function () {
      if (n === 3 && ((page._wiz && (page._wiz.loading || page._wiz.aiFailed)) || (page.data && (page.data.loading || page.data.aiFailed)))) return;
      begin(page, 'wiz' + n);
    }, 520);
  });
}
function focus(page) {
  waitReady(function () { setTimeout(function () { const g = groupFor('focus', page); if (g) begin(page, g); }, 420); });
}
module.exports = { TOUR_GROUPS: TOUR_GROUPS, begin: begin, next: next, skip: skip, checkOnShow: checkOnShow, wizard: wizard, focus: focus };
