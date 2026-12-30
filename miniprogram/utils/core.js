/* ==========================================================================
   core.js —— 由 H5 原型 _build 自动移植（01-data + 02-engine + 02b-pep + 03-store）
   输入：03-新建学习计划/手机端静态稿/_build（V3.2 定稿源文件），改动只在本文件的「小程序适配」段，
   若 H5 再次改动，可重新拼接（移植规则见 README / 进展存档）。
   ========================================================================== */
/* 手账贴纸：4 批预设 emoji，按日期轮替；空白候选位（页面百分比，左上角） */
const STICKER_BATCHES = [
  ['☕', '🍀', '🌙', '⭐', '🔥', '✏️', '🎯', '📚', '💪', '🎵', '😀', '😌', '😅', '😢', '🥳', '😴', '🤔', '😎'],
  ['🌱', '🌿', '🍃', '🌸', '🌼', '🍂', '🍁', '🌊', '⛰️', '🌤️', '🌈', '❄️', '🍵', '🫖', '📖', '🕯️', '🪴', '🧘'],
  ['🎨', '🖌️', '📝', '📷', '🎧', '🚲', '🏃', '🥾', '⚽', '🏊', '🧗', '🚣', '🥗', '🍳', '🧁', '✂️', '🧶', '🛠️'],
  ['🐱', '🐶', '🦊', '🐼', '🐨', '🐰', '🐦', '🐟', '🦋', '🐝', '🍓', '🍋', '🍉', '🥑', '🍫', '🍩', '🙂', '🤗']
];
const STICKER_SET = STICKER_BATCHES[0];
function stickerBatchIndexForDate(dayKey) {
  let dayNum = Math.floor(Date.now() / 86400000);
  const p = String(dayKey || '').split('-').map(Number);
  if (p.length === 3 && p[0] && p[1] && p[2]) dayNum = Math.floor(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000);
  const n = STICKER_BATCHES.length;
  return ((dayNum % n) + n) % n;
}
function stickerSetForDate(dayKey) { return STICKER_BATCHES[stickerBatchIndexForDate(dayKey)]; }
const STICKER_SLOTS = [
  { x: 0.72, y: 0.03 }, { x: 0.02, y: 0.20 }, { x: 0.74, y: 0.42 },
  { x: 0.70, y: 0.76 }, { x: 0.02, y: 0.60 }, { x: 0.36, y: 0.015 }
];
/* ==========================================================================
   拆个计划 · 内容库（本地模板，充当 AI 语义层）
   每个模板：stacks[{name,weight,color,topics[{name,points[]}]}] + levels（领域画像梯子）
   points 按「由浅入深」排列，深度由位置决定（前 3 个 = 入门，中段 = 进阶，末尾 = 实战）
   ========================================================================== */
const STACK_COLORS = {
  blue:  '#4E7FB5',
  orange:'#E8965A',
  sage:  '#6E9B79',
  gold:  '#D8A23C',
  ink:   '#5A5F66',
  clay:  '#C0755A'
};
const COLOR_KEYS = ['blue','orange','sage','gold','ink','clay'];

const VERBS = [
  '把「%s」写成 3 行自己的话',
  '给「%s」找 2 个身边的例子',
  '照「%s」检查自己现在卡在哪',
  '用「%s」做一次 5 分钟小练习',
  '把「%s」拆成 3 个能照着做的步骤',
  '拿「%s」做一道小测，记下错的',
  '用 1 分钟把「%s」讲给朋友听',
  '圈出「%s」里最容易混的 2 处',
  '用「%s」整理一张自己的笔记卡',
  '找「%s」的一个反例，写下错在哪',
  '照「%s」动手做一遍，记下卡住的点',
  '回看「%s」，改掉昨天错的那一处'
];

const GENERIC_LEVELS = [
  { h: 20,  t: '认得门的样子', d: '知道基本概念，能照着教程走一遍' },
  { h: 60,  t: '能独立走完全程', d: '不看教程也能完成一次完整操作' },
  { h: 120, t: '有了自己的套路', d: '遇到常见变体能自己判断该怎么改' },
  { h: 300, t: '能带别人做', d: '讲得清原理，也能指出别人的错在哪' }
];

const LIB = {
  'ai-pm': {
    label: 'AI 产品经理入门',
    goal: '三个月入门 AI 产品经理',
    levels: [
      { h: 20,  t: '说得清 AI 能干什么', d: '能把一个需求翻译成「模型能接的那部分」' },
      { h: 44,  t: '能独立写好一条提示词', d: '同一条提示词连跑三次，结果稳定可用' },
      { h: 80,  t: '能评估一个 AI 功能', d: '会设计评测表，说得清错误成本在哪' },
      { h: 140, t: '能主导一个小 AI 功能落地', d: '从需求到上线兜底，自己能把整条链路串起来' }
    ],
    stacks: [
      { name: 'AI 认知', weight: 55, color: 'blue', topics: [
        { name: '大模型的输入与输出', points: [
          '什么是 Prompt', 'Token 与上下文的边界', '温度参数对输出的影响',
          '上下文窗口不够时怎么办', '多轮对话里信息是怎么丢的', '幻觉是怎么冒出来的'
        ]},
        { name: '模型能力与边界', points: [
          '常见模型各自擅长什么', '哪些任务不该交给模型', '一次调用的成本怎么算',
          '响应速度受什么影响', '为什么要求结构化输出'
        ]},
        { name: 'AI 产品的评估口径', points: [
          '怎么定义「一次可用」', '人工评测表怎么设计', 'A/B 测试在 AI 产品里的局限',
          '错误成本该怎么估', '上线前的兜底清单'
        ]}
      ]},
      { name: '提示词工程', weight: 45, color: 'orange', topics: [
        { name: '提示词基本结构', points: [
          '角色设定该怎么写', '任务和约束怎么分开', '示例的数量与位置',
          '输出格式怎么约定', '负面指令的坑'
        ]},
        { name: '角色与少样本示例', points: [
          '角色设定过重的副作用', '少样本示例怎么挑', '示例顺序带来的偏差',
          '多个示例怎么保持表述一致', '用示例把格式钉死'
        ]},
        { name: '迭代与调试', points: [
          '同一提示词连跑三次看稳定性', '把失败样本存成回归集', '逐句拆开定位是哪句在坏事',
          '什么时候该改提示词、什么时候该改代码', '提示词版本号怎么管'
        ]}
      ]}
    ]
  },


  'py-data': {
    label: 'Python 数据分析',
    goal: '两个月上手 Python 数据分析',
    levels: [
      { h: 15,  t: '能跑通别人的脚本', d: '知道变量、列表、循环在干什么' },
      { h: 45,  t: '能自己清洗一张表', d: '拿到脏数据能独立整理成可用格式' },
      { h: 90,  t: '能做出可交付的分析', d: '从问题到图表到结论能走完整条路' },
      { h: 180, t: '能搭一套分析流程', d: '换一份数据也能复用同一套脚本' }
    ],
    stacks: [
      { name: 'Python 基础', weight: 50, color: 'blue', topics: [
        { name: '数据类型与容器', points: [
          '列表和元组的取舍', '字典的键值思维', '切片与索引的边界',
          '可变对象被改动的坑', '字符串常用处理'
        ]},
        { name: '函数与流程控制', points: [
          '什么时候该抽成函数', '参数默认值的陷阱', '列表推导式的可读边界',
          '异常处理放在哪一层', '文件读写与编码'
        ]},
        { name: '够用的面向对象', points: [
          '类和实例的区别', 'self 到底指什么', '__init__ 什么时候被调用',
          '继承什么时候是坏主意', '把脚本改成类'
        ]}
      ]},
      { name: '数据分析实战', weight: 50, color: 'orange', topics: [
        { name: 'pandas 读取与清洗', points: [
          '读 CSV 时编码报错怎么办', '缺失值的三种处理', '重复行与异常值',
          '类型转换踩过的坑', '列名规范化的好处'
        ]},
        { name: '分组聚合', points: [
          'groupby 的心智模型', '多级索引怎么拍平', 'agg 与 apply 的区别',
          '透视表的三个参数', '按时间窗口聚合'
        ]},
        { name: '可视化与结论', points: [
          '什么图适合什么数据', '坐标轴截断的误导', '一张图只讲一件事',
          '把结论写成一句话', '复现别人的图表'
        ]}
      ]}
    ]
  },

  'ielts': {
    label: '雅思 6.5',
    goal: '三个月考到雅思 6.5',
    levels: [
      { h: 20,  t: '摸清了题型', d: '知道四个部分分别考什么' },
      { h: 60,  t: '能稳住 5.5', d: '常规题型正确率过半' },
      { h: 120, t: '冲 6.5', d: '写作结构完整，口语能连说两分钟' },
      { h: 200, t: '分数稳定', d: '模考连续两次达到目标分' }
    ],
    stacks: [
      { name: '听力与阅读', weight: 50, color: 'sage', topics: [
        { name: '听力场景词', points: [
          '租房与校园场景高频词', '数字与日期的速记', '同义替换的听感训练',
          '多选题的排除策略', '地图题的方位词'
        ]},
        { name: '阅读同义替换', points: [
          '题干与原文的改写对应', '段落信息匹配怎么做', '判断题的三种边界',
          '略读抓主旨信号词', '最后一篇的时间分配'
        ]},
        { name: '长难句', points: [
          '先抓主谓宾', '插入语怎么跳过', '并列结构的分割',
          '定语从句的还原', '把长句拆成三句'
        ]}
      ]},
      { name: '写作与口语', weight: 50, color: 'gold', topics: [
        { name: '小作文结构', points: [
          '图表题的概述句', '数据对比的排序', '趋势描述的动词替换',
          '流程图的关键动词', '字数与时间的分配'
        ]},
        { name: '大作文论证', points: [
          '立场句怎么写才不空', '主体段的三段式', '举例要具体到场景',
          '让步段的用法', '常见跑题类型'
        ]},
        { name: '口语 Part 2 故事线', points: [
          '一分钟准备怎么列提纲', '故事线的三段结构', '卡壳时的过渡句',
          '把抽象题落到具体经历', '常见话题的素材复用'
        ]}
      ]}
    ]
  },

  'video': {
    label: '短视频剪辑',
    goal: '三个月学会短视频剪辑',
    levels: [
      { h: 15,  t: '能剪出一条成片', d: '会导入、剪切、导出' },
      { h: 45,  t: '懂节奏了', d: '知道哪里该留、哪里该切' },
      { h: 90,  t: '能做出有钩子的视频', d: '开头三秒留得住人' },
      { h: 150, t: '有自己的风格', d: '看一眼就知道是你剪的' }
    ],
    stacks: [
      { name: '时间线与剪辑点', weight: 25, color: 'clay', topics: [
        { name: '时间线与素材箱', points: ['时间线与素材箱的关系', '多轨排列的顺序', '素材命名与分类', '嵌套序列的用法', '工程文件的整理'] },
        { name: '剪辑点判断', points: ['什么是剪辑点', 'J-cut 与 L-cut', '动作剪辑点放在哪', '跳切什么时候能用', '空镜衔接的时机'] }
      ]},
      { name: '转场与节奏', weight: 25, color: 'orange', topics: [
        { name: '转场的使用', points: ['硬切为什么最常用', '转场不要超过三种', '叠化的时长', '转场和音乐的关系', '转场过度的坑'] },
        { name: '卡点与留白', points: ['卡点与节拍的关系', '留白也是一种节奏', '同一段素材的三种剪法', '快慢镜头的取舍', '镜头时长与注意力'] }
      ]},
      { name: '声音与字幕', weight: 25, color: 'sage', topics: [
        { name: '声音处理', points: ['人声降噪的基本操作', '背景音乐的压限', '音效的使用时机', '声音先于画面对齐', '响度标准与监听'] },
        { name: '字幕规范', points: ['字幕的断句规则', '字幕与语速的匹配', '花字不要抢画面', '关键词加粗的时机', '错别字检查'] }
      ]},
      { name: '内容表达与复盘', weight: 25, color: 'blue', topics: [
        { name: '开场与脚本', points: ['把结论放到第一句', '视觉钩子的三种做法', '删掉自我介绍', '开场与标题的呼应', '一条视频只讲一件事', '把内容拆成三段'] },
        { name: '发布与复盘', points: ['封面和三秒的关系', '标题只讲一个卖点', '完播率说明了什么', '评论区能看出什么', '同一条内容换个开头重发'] }
      ]}
    ]
  },

  'guitar': {
    label: '吉他弹唱',
    goal: '三个月能完整弹唱几首歌',
    levels: [
      { h: 20,  t: '能按住基础和弦', d: 'C、G、Am、F 换把不卡' },
      { h: 40,  t: '能完整弹唱一首', d: '边弹边唱不散架' },
      { h: 80,  t: '能弹唱十首', d: '常见调式的歌都能上手' },
      { h: 150, t: '能自己改编', d: '会加前奏、换个节奏型唱' }
    ],
    stacks: [
      { name: '和弦与换把', weight: 25, color: 'gold', topics: [
        { name: '和弦按法', points: ['左手按弦不起茧的姿势', 'C 与 Am 的共用指型', 'F 和弦的三种按法', '大横按按不实怎么办', '手腕放松与拇指位置'] },
        { name: '和弦转换', points: ['和弦转换的一天练法', '先慢后快的节拍器用法', '每次转换只动必要的手指', '换把前的预备动作', '常见和弦进行的练习'] }
      ]},
      { name: '右手节奏型', weight: 25, color: 'orange', topics: [
        { name: '拨弦与扫弦', points: ['53231323 的由来', '扫弦的手腕发力', '切音的位置', '分解和弦的手指分工', '拨片角度的控制'] },
        { name: '节拍与律动', points: ['四四拍与八六拍的区别', '同一首歌唱两种节奏', '节拍器从 60 开始', '抢拍怎么改', '加花不破坏拍子'] }
      ]},
      { name: '变调夹与调式', weight: 25, color: 'sage', topics: [
        { name: '变调夹', points: ['变调夹夹几品怎么算', 'C 调与 G 调的转换', '换调时和弦怎么跟着换', '为什么原调唱不上去', '给歌曲定一个舒服的调'] },
        { name: '调式基础', points: ['大调与小调的色彩', '常用调的开放和弦', '移调的两种方法', '伴奏与旋律的关系', '听音辨调的练习'] }
      ]},
      { name: '分段练习与完整弹唱', weight: 25, color: 'blue', topics: [
        { name: '分段与慢练', points: ['把歌切成四个乐句', '先练最难的那一句', '一句练二十遍的意义', '从慢速到原速的过渡', '录下来听自己的问题'] },
        { name: '弹唱与表达', points: ['弹唱分离再合并', '整首过一遍不回头', '跟唱时的呼吸', '跟原唱对拍', '录一条完整的视频', '前奏怎么加'] }
      ]}
    ]
  },

  'civil': {
    label: '公考行测',
    goal: '四个月备战国考行测',
    levels: [
      { h: 20,  t: '摸清题型与分值', d: '知道每个模块考什么' },
      { h: 60,  t: '各模块能过 60%', d: '常规题不再靠猜' },
      { h: 120, t: '能上 70 分', d: '资料分析稳定，数量取舍清楚' },
      { h: 200, t: '冲 75', d: '整套卷子时间控制住了' }
    ],
    stacks: [
      { name: '言语与判断', weight: 50, color: 'blue', topics: [
        { name: '逻辑填空', points: [
          '词义辨析的四种关系', '语境的提示词在哪里', '搭配习惯的积累',
          '程度副词的陷阱', '两空题先定哪一空'
        ]},
        { name: '图形推理', points: [
          '位置类与样式类的区分', '数量类的四个观察点', '对称性的常见考法',
          '立体图形的展开', '一分钟没思路就跳'
        ]},
        { name: '定义判断', points: [
          '拆定义的三个要件', '择优比较的方法', '主体与对象不匹配',
          '特殊限定的识别', '别用常识替代定义'
        ]}
      ]},
      { name: '数量与资料', weight: 50, color: 'sage', topics: [
        { name: '资料分析速算', points: [
          '增长率的两种算法', '首数法与截位', '比重变化的口诀',
          '基期现期的换算', '一篇材料的时间控制'
        ]},
        { name: '常考数量模型', points: [
          '工程问题的设特值', '行程问题的相遇追击', '排列组合的捆绑插空',
          '概率问题的对立面', '哪些题该直接放弃'
        ]},
        { name: '整卷时间分配', points: [
          '按模块排做题顺序', '每块留多少分钟', '涂卡的时间点',
          '模考后怎么复盘', '错题的二次利用'
        ]}
      ]}
    ]
  },

  'design': {
    label: '产品设计入门',
    goal: '两个月建立产品设计手感',
    levels: [
      { h: 15,  t: '能看懂一个界面', d: '说得出哪个元素在抢注意力' },
      { h: 45,  t: '能画一个像样的稿', d: '层级清楚，间距统一' },
      { h: 90,  t: '能讲清设计理由', d: '每个改动都能说出为什么' },
      { h: 150, t: '能做完整交互方案', d: '从流程到状态都考虑到了' }
    ],
    stacks: [
      { name: '设计基础', weight: 50, color: 'orange', topics: [
        { name: '排版与层级', points: [
          '字号梯度的四个档', '对比怎么建立', '一屏只有一个主角',
          '间距用倍数而不是随手填', '对齐的隐形网格'
        ]},
        { name: '色彩与对比', points: [
          '主色只用在关键动作上', '灰阶的三种角色', '对比度的最低要求',
          '同色系的层次', '深色模式的取色'
        ]},
        { name: '组件规范', points: [
          '按钮的四种状态', '卡片与分隔线怎么选', '图标风格要统一',
          '组件的复用边界', '把稿子整理成规范'
        ]}
      ]},
      { name: '交互与原型', weight: 50, color: 'blue', topics: [
        { name: '用户路径', points: [
          '画一条主路径', '找出多余的一步', '空状态也是路径',
          '错误提示放在哪', '回退路径是否可走'
        ]},
        { name: '交互稿', points: [
          '把点击写成连接线', '状态变化要画出来', '手势的可见性',
          '加载与失败态', '动效的时长与曲线'
        ]},
        { name: '可用性测试', points: [
          '找三个人做同一任务', '只观察不解释', '记录卡住的那一秒',
          '把问题排优先级', '改完再测一次'
        ]}
      ]}
    ]
  },

  'fitness': {
    label: '健身塑形',
    goal: '三个月练出基础线条',
    levels: [
      { h: 15,  t: '动作做对了', d: '知道每个动作练哪里' },
      { h: 45,  t: '有固定训练日', d: '一周三练能坚持下来' },
      { h: 90,  t: '看到线条变化', d: '重量或次数每周都有进步' },
      { h: 180, t: '有了自己的计划', d: '能按目标自己排训练' }
    ],
    stacks: [
      { name: '动作模式', weight: 25, color: 'clay', topics: [
        { name: '核心动作', points: ['蹲、推、拉、铰链', '深蹲的膝盖方向', '卧推的肩胛稳住', '硬拉先学会屈髋', '自重动作的替代'] },
        { name: '动作细节', points: ['核心收紧的感觉', '呼吸与发力', '关节活动度', '动作幅度与重量', '拍视频自查动作'] }
      ]},
      { name: '训练安排', weight: 25, color: 'blue', topics: [
        { name: '组次与计划', points: ['一组做几次怎么定', '组间歇多久', '练几组才够', '一周三练怎么排', '推拉腿的划分', '每次只改一个变量'] },
        { name: '渐进超负荷', points: ['重量和次数只能动一个', '双进阶法', '动作质量优先', '平台期怎么破', '疲劳周的意义'] }
      ]},
      { name: '饮食与营养', weight: 25, color: 'gold', topics: [
        { name: '热量与蛋白质', points: ['每天该吃多少蛋白质', '热量缺口怎么定', '蛋白粉需不需要', '外食怎么估算', '训练日与休息日吃一样吗'] },
        { name: '日常搭配', points: ['三餐的拆分', '碳水放在训练前后', '蔬菜与膳食纤维', '饮料里的隐形热量', '在外吃饭怎么点'] }
      ]},
      { name: '恢复与周期复盘', weight: 25, color: 'orange', topics: [
        { name: '睡眠与恢复', points: ['睡几小时才算够', '练后多久补蛋白', '拉伸与放松', '酸和痛怎么区分', '该休息的信号'] },
        { name: '周期复盘', points: ['两周拍一次照', '量围度而不是只看体重', '记录训练日志', '训练日没去成怎么办', '长期保持的策略'] }
      ]}
    ]
  },

  'english': {
    label: '英语口语',
    goal: '三个月开口说英语',
    levels: [
      { h: 15,  t: '敢开口了', d: '能把一句话说完整' },
      { h: 45,  t: '能聊日常', d: '自我介绍、点餐、问路不卡壳' },
      { h: 90,  t: '能表达观点', d: '讨论话题时能给理由' },
      { h: 150, t: '能连讲三分钟', d: '不事先写稿也能说完整一段' }
    ],
    stacks: [
      { name: '音标纠音', weight: 25, color: 'blue', topics: [
        { name: '元音与辅音', points: ['容易混的三组辅音', '长短元音的区别', '词尾辅音不要吞', '中国人口音的两个高频错', '跟着音频影子跟读'] },
        { name: '跟读练习', points: ['一句一句跟读', '录音对比自己的变化', '慢速到原速', '每天三分钟口部操', '找出自己最难的两个音'] }
      ]},
      { name: '连读与语调', weight: 25, color: 'orange', topics: [
        { name: '连读与弱读', points: ['辅音加元音的连读', '功能词的弱读形式', '爆破音的省略', '语流里的重音位置', '把一句话说顺的节奏'] },
        { name: '语调模式', points: ['升调表示疑问', '降调的肯定感', '重音落在哪个词', '一句话里的停顿', '把话说慢一点'] }
      ]},
      { name: '场景表达', weight: 30, color: 'sage', topics: [
        { name: '自我介绍', points: ['三十秒版本', '一分钟版本', '把经历讲成故事', '常见追问的准备', '避免背稿感'] },
        { name: '观点表达', points: ['先给观点的句式', '举例的连接词', '让步再转折', '没听懂时的追问', '用例子撑住观点'] }
      ]},
      { name: '输出与复盘', weight: 20, color: 'gold', topics: [
        { name: '输出练习', points: ['每天录一条一分钟语音', '复述一段新闻', '找人真聊一次', '同一个话题说三遍'] },
        { name: '语气与修正', points: ['情绪与音量', '录音听自己的口头禅', '把错句记下来改', '换三个场景各说一遍'] }
      ]}
    ]
  },

  'python': {
    label: 'Python编程',
    goal: '两个月入门 Python 编程',
    levels: [
      { h: 15,  t: '能跑通小脚本', d: '知道变量、循环、函数在干什么' },
      { h: 45,  t: '能写自己的小工具', d: '能用脚本处理文件和批量任务' },
      { h: 90,  t: '能读懂开源项目', d: '知道模块怎么拆、报错怎么查' },
      { h: 180, t: '能独立做完一个小项目', d: '从需求到交付自己走得通' }
    ],
    stacks: [
      { name: '语法与数据类型', weight: 25, color: 'blue', topics: [
        { name: '变量与类型', points: ['变量与字符串', '列表、元组与集合', '字典的键值思维', '类型转换与报错', '数字与格式化输出'] },
        { name: '流程控制', points: ['if 与分支', 'for 与 while 循环', '推导式的可读边界', 'break 与 continue', '用缩进组织代码'] }
      ]},
      { name: '函数与对象', weight: 25, color: 'orange', topics: [
        { name: '函数与模块', points: ['函数定义与参数默认值', '返回值与多返回值', '作用域的理解', 'import 与 pip 安装第三方包', '读写文件与路径'] },
        { name: '类与错误处理', points: ['类和实例的区别', 'self 到底指什么', '__init__ 什么时候被调用', '继承与组合的取舍', '异常捕获放在哪一层', '常见报错怎么读'] }
      ]},
      { name: '数据与自动化', weight: 25, color: 'gold', topics: [
        { name: '数据处理', points: ['读 CSV 与 Excel', '缺失值怎么处理', '分组统计', '字符串清理', '批量处理文件夹'] },
        { name: '网络与接口', points: ['请求网页的基础', 'JSON 的解析', '调用公开 API', '接口限流与重试', '把结果保存到本地'] }
      ]},
      { name: '小项目与复盘', weight: 25, color: 'clay', topics: [
        { name: '小项目', points: ['做一个批量重命名工具', '写一个记账小脚本', '抓取一个页面的表格', '把脚本分享给朋友用', '给小项目写 README'] },
        { name: '复盘与进阶', points: ['把项目拆成小任务', '用 git 记录版本', '读别人的代码', '遇到报错先看哪三处', '整理自己的代码片段库'] }
      ]}
    ]
  },

  'dessert': {
    label: '甜点烘焙',
    goal: '一个月学会做家常甜点',
    levels: [
      { h: 10,  t: '能做出一样成品', d: '照着配方能做出一炉能吃的小点心' },
      { h: 30,  t: '知道失败原因', d: '烤塌、开裂、不熟能说出原因' },
      { h: 60,  t: '能换配方做', d: '按手头材料能调整配方' },
      { h: 120, t: '能独立设计一款', d: '从口味到造型自己定' }
    ],
    stacks: [
      { name: '材料与称量', weight: 20, color: 'gold', topics: [
        { name: '粉与糖油', points: [
          '低筋、中筋与高筋', '黄油与植物油的差别', '糖在配方里的作用',
          '鸡蛋的温度', '打发奶油的选择'
        ]},
        { name: '称量与工具', points: [
          '电子秤与克数', '常用工具清单', '烤箱温度计',
          '模具与尺寸', '材料替换的基本比例'
        ]}
      ]},
      { name: '面糊与打发', weight: 20, color: 'orange', topics: [
        { name: '打发', points: [
          '蛋白打发的三个阶段', '打发过度与不够的差别', '全蛋打发的温度',
          '淡奶油打发', '打蛋器的速度选择'
        ]},
        { name: '混合', points: [
          '翻拌手法', '消泡是怎么回事', '干湿材料交替加入',
          '静置与松弛', '面糊的稠度判断'
        ]}
      ]},
      { name: '烘烤与温度', weight: 20, color: 'sage', topics: [
        { name: '烤箱', points: [
          '预热与温度稳定', '上下火与热风', '烤盘的位置',
          '插牙签判断熟没熟', '上色后盖锡纸'
        ]},
        { name: '失败排查', points: [
          '塌陷的原因', '开裂的原因', '夹生的原因',
          '表面焦了里面没熟', '记录每次烘烤的参数'
        ]}
      ]},
      { name: '常见品类', weight: 20, color: 'blue', topics: [
        { name: '蛋糕与曲奇', points: [
          '戚风蛋糕的配方', '海绵蛋糕的差别', '黄油曲奇的面团',
          '挤花的力度', '曲奇为什么摊开'
        ]},
        { name: '面包与挞派', points: [
          '面包的揉面与发酵', '一发与二发', '挞皮的冷藏',
          '派馅的凝固', '发酵的温度与湿度'
        ]}
      ]},
      { name: '装饰与保存', weight: 20, color: 'clay', topics: [
        { name: '装饰', points: [
          '抹面与裱花', '水果与奶油的搭配', '巧克力装饰',
          '糖霜的调制', '摆盘的色彩'
        ]},
        { name: '保存与包装', points: [
          '冷藏还是常温', '保质期怎么算', '包装与送人',
          '切块与保存', '复热口感恢复'
        ]}
      ]}
    ]
  },
  'interview': {
    label: '面试技巧',
    goal: '三个月提升面试表现',
    levels: [
      { h: 12, t: '能顺完一遍自我介绍', d: '一分钟自我介绍不掉链子' },
      { h: 30, t: '能把经历讲成故事', d: '用 STAR 说清背景、行动和结果' },
      { h: 60, t: '常见问题有准备', d: '动机、优缺点、冲突、失败都有答案' },
      { h: 110, t: '面试状态稳定', d: '模拟面试能稳定发挥，有来有回' }
    ],
    stacks: [
      { name: '自我介绍与定位', weight: 35, color: 'blue', topics: [
        { name: '一分钟自我介绍', points: ['一分钟里要出现的信息', '现在做什么与想做什么', '用一件具体事证明自己', '结尾怎么把话递给面试官'] },
        { name: '经历与优势梳理', points: ['把经历写成三行', '挑跟岗位最相关的两段', '优势要有例子撑着', '少说形容词，多说做法'] }
      ]},
      { name: '行为面试与案例', weight: 35, color: 'orange', topics: [
        { name: 'STAR 讲故事', points: ['情境和任务各一句', '行动要写自己做了什么', '结果最好有数字', '失败经历也能用 STAR'] },
        { name: '常见问题库', points: ['为什么离开上一段', '优点和缺点怎么答', '和同事意见不合怎么办', '你还有什么问题想问'] }
      ]},
      { name: '表达与临场', weight: 30, color: 'sage', topics: [
        { name: '结构化作答', points: ['先给结论再展开', '分三点说', '被打断后怎么接回来', '不会的问题怎么处理'] },
        { name: '临场状态', points: ['语速和停顿', '眼神与坐姿', '紧张时的呼吸', '面试后的复盘记录'] }
      ]}
    ]
  },
  'drawing': {
    label: '绘画入门',
    goal: '两个月绘画入门',
    levels: [
      { h: 10, t: '能画准基本形状', d: '直线、圆、方和简单透视不再歪' },
      { h: 25, t: '能画出一组静物', d: '会抓轮廓、比例和明暗关系' },
      { h: 50, t: '能临摹一张完整作品', d: '从起稿到上色能按步骤走完' },
      { h: 90, t: '能画出自己的小画', d: '不靠临摹也能完成一张小创作' }
    ],
    stacks: [
      { name: '观察与线条', weight: 30, color: 'blue', topics: [
        { name: '基本形状与比例', points: ['用直线和圆概括轮廓', '先定大比例再抠细节', '用水平线和垂直线检查', '画错时先别急着擦'] },
        { name: '线条与控制', points: ['长线条用手臂带动', '轻重变化怎么练', '排线方向和间距', '每天画一页线条小练习'] }
      ]},
      { name: '明暗与形体', weight: 35, color: 'clay', topics: [
        { name: '光影与体积', points: ['光源方向先确定', '亮面灰面暗面的区分', '投影和明暗交界线', '用排线表现层次'] },
        { name: '静物写生', points: ['用几何形概括物体', '比较相邻物体的比例', '从整体到局部', '找一个简单物体画一小时'] }
      ]},
      { name: '临摹与创作', weight: 35, color: 'orange', topics: [
        { name: '从临摹到独立画', points: ['临摹时先看结构不看细节', '拆出原画的三个阶段', '把临摹对象换成自己的物品', '完成一张小尺幅作品'] },
        { name: '复盘与作品记录', points: ['拍照对比前后作品', '记下今天卡住的一步', '给自己留一张完整作品', '下一天只改一个最大的问题'] }
      ]}
    ]
  }
};

/* 预设模板（向导第 1 步 8 个大众向，一行放不下就换行，不做横滑） */
const TEMPLATES = [
  { key: 'video',   label: '短视频剪辑' },
  { key: 'guitar',  label: '吉他弹唱' },
  { key: 'fitness', label: '健身塑形' },
  { key: 'english', label: '英语口语' },
  { key: 'drawing', label: '绘画入门' },
  { key: 'python',  label: 'Python编程' },
  { key: 'dessert', label: '甜点烘焙' },
  { key: 'interview', label: '面试技巧' }
];

/* 目标关键词 → 模板 */
const GOAL_HINTS = [
  { re: /剪|视频|拍摄|vlog|短片/i, key: 'video' },
  { re: /吉他|尤克里里|弹唱|乐器/i, key: 'guitar' },
  { re: /健身|减脂|增肌|塑形|跑步/i, key: 'fitness' },
  { re: /英语|口语|发音/i, key: 'english' },
  { re: /python|编程|写代码|代码|爬虫/i, key: 'python' },
  { re: /烘焙|甜点|蛋糕|面包|西点|曲奇|挞/i, key: 'dessert' },
  { re: /面试|求职|简历|校招|秋招|春招|自我介绍/i, key: 'interview' },
  { re: /绘画|画画|素描|水彩|速写|彩铅|油画/i, key: 'drawing' }
];


/* ==========================================================================
   引擎层：日期工具 / 内容生成 / 分钟整形 / 贪心装填 / 双向校准
   口径依据《新建学习计划模块-流程拆解与引擎规则说明》V1.6 第五、六章
   ========================================================================== */
let DAY_OFFSET = 0;   /* 测试用：把"今天"往后推几天 */
const D = {
  pad(n) { return n < 10 ? '0' + n : '' + n; },
  key(d) { return d.getFullYear() + '-' + D.pad(d.getMonth() + 1) + '-' + D.pad(d.getDate()); },
  date(k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); },
  addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; },
  sod(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); },
  today() {
    const now = new Date();
    if (DAY_OFFSET) now.setDate(now.getDate() + DAY_OFFSET);
    return D.sod(now);
  },
  todayKey() { return D.key(D.today()); },
  md(k) { const d = D.date(k); return (d.getMonth() + 1) + '.' + d.getDate(); },
  mdCN(k) { const d = D.date(k); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; },
  weekCN(k) { return ['周日','周一','周二','周三','周四','周五','周六'][D.date(k).getDay()]; },
  daysBetween(a, b) { return Math.round((D.date(b) - D.date(a)) / 86400000); }
};

let _seq = 0;
function uid(p) { _seq += 1; return (p || 'id') + '_' + Date.now().toString(36) + '_' + _seq.toString(36); }
function rnd(seed) { // 确定性伪随机，保证同参数下次打开内容一致
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
function hashStr(str) { let h = 0; for (let i = 0; i < str.length; i++) { h = (h * 31 + str.charCodeAt(i)) | 0; } return Math.abs(h) + 7; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ---------- 模板解析 ---------- */
function resolveTemplate(goal, fallbackKey) {
  if (fallbackKey && LIB[fallbackKey]) return fallbackKey;
  for (const g of GOAL_HINTS) { if (g.re.test(goal || '')) return g.key; }
  return null;
}
function goalNoun(goal) {
  let g = (goal || '').replace(/[，。！？,.!?]/g, '').trim();
  g = g.replace(/^(我想|我要|想|要|准备|打算|计划|学会|学好|入门|搞定|了解一下)/, '');
  g = g.replace(/^(三个月|两个月|一个月|四个月|半年|一年|两个月内|三个月内)/, '');
  g = g.replace(/(三个月|两个月|一个月|四个月|半年|一年)内?$/, '');
  g = g.replace(/^(入门|基础|学习|学好)/, '');
  return (g || '新的技能').slice(0, 10);
}
/* 未命中模板时，构造一个通用能力模型 */
function genericLibrary(goal) {
  const n = goalNoun(goal);
  const T = [
    { name: '基本概念与定义', points: [n + '的基本概念', n + '的常用术语', n + '的标准流程', n + '的评价标准', n + '的常见误区'] },
    { name: '常用工具与材料', points: ['做' + n + '要用的工具', '工具怎么选', '材料清单', '预算怎么定', '工具怎么保养'] },
    { name: '分步做法', points: [n + '的第一个最小动作', n + '的基本功练习', n + '的分步做法', n + '的节奏控制', n + '的常见错误修正'] },
    { name: '练习与纠错', points: ['每天十分钟的练习', '把练错的记下来', '自己出三道检查题', '找一个人给反馈', '重复练最容易错的那一步'] },
    { name: '复盘与自测', points: ['完整做一次' + n, '把' + n + '做给内行看', '复盘记录一次' + n, n + '的自我检查清单', '给自己做一次' + n + '考核'] }
  ];
  return {
    label: n, goal: goal, levels: GENERIC_LEVELS,
    stacks: [
      { name: '概念与术语', weight: 20, color: 'blue', topics: [
        { name: '基本概念', points: [T[0].points[0], T[0].points[1], T[0].points[4]] },
        { name: '流程与标准', points: [T[0].points[2], T[0].points[3], '把这套标准用自己的话写下来'] }
      ]},
      { name: '工具与材料', weight: 20, color: 'orange', topics: [
        { name: '常用工具', points: [T[1].points[0], T[1].points[1], '试一次不同工具的效果'] },
        { name: '材料与预算', points: [T[1].points[2], T[1].points[3], T[1].points[4]] }
      ]},
      { name: '方法与流程', weight: 20, color: 'sage', topics: [
        { name: '分步做法', points: [T[2].points[0], T[2].points[1], T[2].points[2]] },
        { name: '节奏与纠错', points: [T[2].points[3], T[2].points[4], '把最容易错的一步单独练五遍'] }
      ]},
      { name: '练习与纠错', weight: 20, color: 'gold', topics: [
        { name: '每日练习', points: [T[3].points[0], T[3].points[2], T[3].points[4]] },
        { name: '反馈与修正', points: [T[3].points[1], T[3].points[3], '把最近一次错误改成对的做法'] }
      ]},
      { name: '复盘与自测', weight: 20, color: 'clay', topics: [
        { name: '自我检查', points: [T[4].points[3], T[4].points[4], '列出三条自查问题'] },
        { name: '复盘记录', points: [T[4].points[0], T[4].points[1], T[4].points[2]] }
      ]}
    ]
  };
}
function libFor(templateKey, goal) { return LIB[templateKey] || genericLibrary(goal); }

/* 候选知识栈（第 1 步）：模板 → 若干栈级候选 */
function candidateStacks(templateKey, goal) {
  const lib = libFor(templateKey, goal);
  return lib.stacks.map((s, i) => ({
    id: 'cand_' + i,
    name: s.name,
    weight: s.weight,
    color: s.color,
    stackIndex: i,
    templateKey: templateKey || '__generic__',
    topics: s.topics.map(t => t.name)
  }));
}

/* ---------- 任务项值域 ---------- */
function taskCap(dailyMinutes) {
  // n<=45 → 5~n±3；n>45 → 5~45±3
  const base = dailyMinutes <= 45 ? dailyMinutes : 45;
  return clamp(base + 3, 8, 48);
}
function depthOfPoint(index) { return index < 3 ? 0 : (index < 5 ? 1 : 2); }

/* ---------- 内容生成（AI 语义层的本地替身） ---------- */
function buildContent(cfg) {
  // cfg: { selected:[{name,weight,templateKey,stackIndex}], goal, dailyMinutes, target, depth }
  const capMax = taskCap(cfg.dailyMinutes);
  const depthLimit = clamp(cfg.depth == null ? 2 : cfg.depth, 0, 2);
  const rand = rnd(hashStr(cfg.goal + '_' + cfg.target + '_' + cfg.selected.map(s => s.name).join('')));
  const out = [];
  let order = 0;
  const runTag = (typeof uid === 'function') ? uid('x') : ('x' + Date.now().toString(36)); /* 每次拆解唯一，避免两个计划撞 id 共用打卡状态 */

  cfg.selected.forEach((sel, si) => {
    const lib = libFor(sel.templateKey === '__generic__' ? null : sel.templateKey, cfg.goal);
    const stack = lib.stacks[sel.stackIndex] || lib.stacks[0];
    const stackMinutes = Math.max(10, Math.round(cfg.target * sel.weight / 100));
    const maxN = Math.max(1, Math.floor(stackMinutes / 5));
    const avgTask = clamp(cfg.dailyMinutes / 6, 8, capMax * 0.75);
    let n = Math.round(stackMinutes / avgTask);
    n = clamp(n, 1, maxN);
    const arr = shapeMinutes(stackMinutes, n, 5, capMax, rand);

    // 逐知识点分配任务数（按知识点池子大小占比）
    const pools = stack.topics.map(t => {
      const pts = t.points.filter((p, pi) => depthOfPoint(pi) <= depthLimit);
      return { t, pts };
    });
    const poolTotal = pools.reduce((a, p) => a + Math.max(1, p.pts.length) * VERBS.length, 0) || 1;
    let cursor = 0;
    const perTopic = pools.map(p => Math.max(1, Math.round(n * (Math.max(1, p.pts.length) * VERBS.length) / poolTotal)));
    // 校正总数
    let sum = perTopic.reduce((a, b) => a + b, 0);
    let k = 0;
    while (sum > n && k < 500) { const i = k % perTopic.length; if (perTopic[i] > 1) { perTopic[i]--; sum--; } k++; }
    while (sum < n && k < 500) { perTopic[k % perTopic.length]++; sum++; k++; }

    stack.topics.forEach((topic, ti) => {
      const count = perTopic[ti];
      const pts = pools[ti].pts.length ? pools[ti].pts : ['核心概念'];
      const topicId = 'tp_' + runTag + '_' + si + '_' + ti;
      for (let j = 0; j < count; j++) {
        const pi = j % pts.length;
        const vi = Math.floor(j / pts.length) % VERBS.length;
        const title = VERBS[vi].replace('%s', pts[pi]);
        const minutes = arr[cursor] || clamp(Math.round(stackMinutes / n), 5, capMax);
        cursor++;
        out.push({
          id: 'it_' + runTag + '_' + si + '_' + ti + '_' + j,
          order: order++,
          stack: sel.name,
          stackIndex: si,
          color: sel.color,
          topicId: topicId,
          topic: topic.name,
          stackTopicOrder: ti,
          seq: j + 1,
          title: title,
          minutes: minutes
        });
      }
    });
  });
  return out;
}

/* 分钟整形：把 stackMinutes 精确分给 n 个任务，每项落在 [minM, maxM] */
function shapeMinutes(total, n, minM, maxM, rand) {
  const arr = new Array(n).fill(minM);
  let rest = total - minM * n;
  if (rest < 0) return arr;
  let guard = 0;
  while (rest > 0 && guard++ < 400) {
    const caps = arr.map(v => maxM - v);
    const sumCap = caps.reduce((a, b) => a + b, 0);
    if (sumCap <= 0) break;
    const add = Math.min(rest, sumCap);
    const weights = caps.map(c => Math.max(0.0001, c * (0.55 + rand() * 0.9)));
    const wsum = weights.reduce((a, b) => a + b, 0);
    let given = 0;
    for (let i = 0; i < n; i++) {
      let v = Math.floor(add * weights[i] / wsum);
      v = Math.min(v, caps[i]);
      arr[i] += v; given += v;
    }
    rest -= given;
    if (given === 0) {
      for (let i = 0; i < n && rest > 0; i++) { if (arr[i] < maxM) { arr[i] += 1; rest -= 1; } }
    }
  }
  return arr;
}

/* ---------- 排程层 ---------- */
function buildDays(cfg) {
  const out = [];
  let d = D.date(cfg.start);
  for (let i = 0; i < cfg.days; i++) {
    const key = D.key(d);
    out.push({ key: key, dow: d.getDay(), rest: cfg.restDays.indexOf(d.getDay()) >= 0, items: [], used: 0 });
    d = D.addDays(d, 1);
  }
  return out;
}

function pack(cfg, items) {
  const days = buildDays(cfg);
  const queues = {}, ptr = {}, usedMin = {};
  cfg.selected.forEach(s => { queues[s.name] = items.filter(i => i.stack === s.name).sort((a, b) => a.order - b.order); ptr[s.name] = 0; usedMin[s.name] = 0; });
  const weights = {}; cfg.selected.forEach(s => weights[s.name] = Math.max(1, s.weight));
  const active = days.filter(d => !d.rest);

  active.forEach(day => {
    let locked = null;
    if (cfg.rhythm === 'alternate') {
      let best = null, bestScore = Infinity;
      cfg.selected.forEach(s => {
        if (ptr[s.name] >= queues[s.name].length) return;
        const score = usedMin[s.name] / weights[s.name];
        if (score < bestScore) { bestScore = score; best = s.name; }
      });
      locked = best;
    }
    let guard = 0;
    while (guard++ < 400) {
      let stack = null;
      if (locked) {
        stack = ptr[locked] < queues[locked].length ? locked : null;
      } else {
        for (const s of cfg.selected) { if (ptr[s.name] < queues[s.name].length) { stack = s.name; break; } }
      }
      if (!stack) break;
      const it = queues[stack][ptr[stack]];
      if (day.items.length > 0 && day.used + it.minutes > cfg.minutes) break;
      ptr[stack] += 1;
      day.items.push(it);
      day.used += it.minutes;
      usedMin[stack] += it.minutes;
    }
  });

  const placed = new Set();
  days.forEach(d => d.items.forEach(i => placed.add(i.id)));
  const leftover = items.filter(i => !placed.has(i.id));
  let tailEmpty = 0;
  for (let i = active.length - 1; i >= 0; i--) { if (active[i].items.length === 0) tailEmpty++; else break; }
  const packedMinutes = days.reduce((a, d) => a + d.used, 0);
  const totalMinutes = items.reduce((a, i) => a + i.minutes, 0);
  const overDays = active.filter(d => d.used > cfg.minutes * 1.2).length;
  return {
    days: days, items: items, leftover: leftover, tailEmpty: tailEmpty,
    packedMinutes: packedMinutes, totalMinutes: totalMinutes, overDays: overDays,
    leftMinutes: leftover.reduce((a, i) => a + i.minutes, 0),
    activeDays: active.length
  };
}

/* D 版学习单元装填：一个活跃学习日只放一个单元（unitId 相同的一组任务），按权重轮转 */
function packUnits(cfg, items) {
  const days = buildDays(cfg);
  const active = days.filter(d => !d.rest);
  const byUnit = {}, units = [];
  (items || []).forEach(it => {
    if (!it.unitId) return;
    if (!byUnit[it.unitId]) {
      byUnit[it.unitId] = { id: it.unitId, stack: it.stack, items: [], minutes: 0, order: it.order };
      units.push(byUnit[it.unitId]);
    }
    byUnit[it.unitId].items.push(it);
    byUnit[it.unitId].minutes += it.minutes || 0;
  });
  const queues = {}, ptr = {}, usedMin = {};
  cfg.selected.forEach(s => {
    queues[s.name] = units.filter(u => u.stack === s.name).sort((a, b) => a.order - b.order);
    ptr[s.name] = 0; usedMin[s.name] = 0;
  });
  active.forEach(day => {
    let best = null, bestScore = Infinity;
    cfg.selected.forEach(s => {
      if (ptr[s.name] >= queues[s.name].length) return;
      const score = usedMin[s.name] / Math.max(1, s.weight || 1);
      if (score < bestScore) { bestScore = score; best = s.name; }
    });
    if (!best) return;
    const u = queues[best][ptr[best]++];
    u.items.forEach(it => { day.items.push(it); day.used += it.minutes || 0; });
    usedMin[best] += u.minutes;
  });
  const placed = new Set();
  days.forEach(d => d.items.forEach(i => placed.add(i.id)));
  const leftover = items.filter(i => !placed.has(i.id));
  let tailEmpty = 0;
  for (let i = active.length - 1; i >= 0; i--) { if (active[i].items.length === 0) tailEmpty++; else break; }
  return {
    days: days, items: items, leftover: leftover, tailEmpty: tailEmpty,
    packedMinutes: days.reduce((a, d) => a + d.used, 0), totalMinutes: items.reduce((a, i) => a + i.minutes, 0),
    overDays: active.filter(d => d.used > cfg.minutes * 1.2).length,
    leftMinutes: leftover.reduce((a, i) => a + i.minutes, 0), activeDays: active.length, units: units.length
  };
}

/* 双向装填校准：装不下回缩、装不满放大，每轮择优，上限 4 轮 */
function planCycle(cfg) {
  let actN = 0;
  for (let i = 0; i < cfg.days; i++) { if (cfg.restDays.indexOf(D.addDays(D.date(cfg.start), i).getDay()) < 0) actN++; }
  const capacity = actN * cfg.minutes;
  let target = cfg.target || capacity;
  let best = null;
  const log = [];
  for (let round = 0; round < 4; round++) {
    const items = buildContent({ selected: cfg.selected, goal: cfg.goal, dailyMinutes: cfg.minutes, target: target, depth: cfg.depth });
    const res = pack({ selected: cfg.selected, start: cfg.start, days: cfg.days, restDays: cfg.restDays, minutes: cfg.minutes, rhythm: cfg.rhythm }, items);
    const score = res.leftMinutes * 3 + res.tailEmpty * cfg.minutes * 0.62 + res.overDays * 4;
    log.push({ round: round, target: Math.round(target), left: res.leftMinutes, tail: res.tailEmpty, items: items.length });
    if (!best || score < best.score) best = { items: items, res: res, round: round + 1, target: Math.round(target), score: score };
    if (res.leftMinutes === 0 && res.tailEmpty <= 1) break;
    if (res.leftMinutes > 0) {
      const ratio = res.totalMinutes ? res.packedMinutes / res.totalMinutes : 1;
      target = Math.max(60, target * Math.max(0.55, ratio) * 0.97);
    } else if (res.tailEmpty >= 2) {
      target = Math.min(capacity * 1.35, target * 1.09);
    }
  }
  best.log = log;
  return best;
}

/* ---------- 画像梯子 ---------- */
function levelFor(hours, levels) {
  const arr = (levels && levels.length ? levels : GENERIC_LEVELS).slice().sort((a, b) => a.h - b.h);
  let hit = null;
  for (const l of arr) { if (hours >= l.h) hit = l; }
  return { hit: hit, first: arr[0], all: arr };
}
function forecastText(activeDaysN, dailyMinutes, levels) {
  const hours = +(activeDaysN * dailyMinutes / 60).toFixed(1);
  const lv = levelFor(hours, levels);
  if (!lv.hit) {
    return { hours: hours, text: '按这个安排（' + activeDaysN + ' 个活跃日 × ' + dailyMinutes + ' 分钟 ≈ ' + hours + ' 小时），还没够到第一档「' + lv.first.t + '」（约需 ' + lv.first.h + ' 小时）。' };
  }
  return { hours: hours, text: '按这个安排（' + activeDaysN + ' 个活跃日 × ' + dailyMinutes + ' 分钟 ≈ ' + hours + ' 小时），预计能达到「' + lv.hit.t + '」——' + lv.hit.d + '。' };
}

/* ---------- 统计 ---------- */
function cycleItemMap(cycle) {
  const map = {};
  cycle.schedule && Object.keys(cycle.schedule).forEach(k => (cycle.schedule[k] || []).forEach(id => map[id] = k));
  return map;
}
function cycleStats(cycle, ts) {
  const total = cycle.items.length;
  let done = 0, doneMin = 0, totalMin = 0, deferred = 0;
  cycle.items.forEach(i => {
    totalMin += i.minutes;
    const st = ts[i.id];
    if (st && st.status === 'done') { done++; doneMin += i.minutes; }
    if (st && st.status === 'deferred') deferred++;
  });
  return { total, done, doneMin, totalMin, deferred, pct: total ? Math.round(done / total * 100) : 0 };
}
function cycleActiveDays(cycle) {
  const out = [];
  let d = D.date(cycle.start);
  for (let i = 0; i < cycle.days; i++) {
    if (cycle.restDays.indexOf(d.getDay()) < 0) out.push(D.key(d));
    d = D.addDays(d, 1);
  }
  return out;
}


/* ==========================================================================
   阿拆语料库（依据 04-每日任务/每日打卡模块-整体设计方案_V1.1.txt §4.4）
   4.4.2 进度快照 14 槽位 · 4.4.3 只输出一句拟人叙事（禁 KPI 盘点行）
   4.4.4 开篇 15 条 + 结算 15 条，按「日期+进度」确定性取词，槽位为空/0 该条不参选
   4.4.5 不催促、不施压、不 KPI 腔
   ========================================================================== */
function progressSnapshot(cyc, key) {
  const st = dayStats(cyc, key);
  const full = cycleDoneStats(cyc);
  const doneItems = st.list.filter(i => taskOf(i.id).status === 'done');
  const pendingToday = st.list.filter(i => taskOf(i.id).status !== 'done');
  const pendingAll = cyc.items.filter(i => taskOf(i.id).status !== 'done');
  const byStack = {};
  (pendingAll.length ? pendingAll : cyc.items).forEach(i => { byStack[i.stack] = (byStack[i.stack] || 0) + i.minutes; });
  const stack = Object.keys(byStack).sort((a, b) => byStack[b] - byStack[a])[0] || '';
  const deferN = st.list.filter(i => taskOf(i.id).status === 'deferred').length;
  const restDay = (typeof isRest === 'function') ? isRest(cyc, key) : false;
  const backlogMin = (cyc.items || []).filter(i => taskOf(i.id).status === 'deferred').reduce((a, i) => a + i.minutes, 0);
  let lastDoneKey = null;
  (cyc.items || []).forEach(it => {
    const t = taskOf(it.id);
    if (t.status === 'done' && t.doneAt) {
      const k = D.key(new Date(t.doneAt));
      if (k < key && (!lastDoneKey || k > lastDoneKey)) lastDoneKey = k;
    }
  });
  const gap = lastDoneKey ? D.daysBetween(lastDoneKey, key) : 0;
  /* 连续打卡天数（今天有完成就从今天起算，否则从昨天起算） */
  let streak = 0;
  {
    let cur = st.done > 0 ? key : D.key(D.addDays(D.date(key), -1));
    for (let n = 0; n < 400; n++) {
      const s2 = dayStats(cyc, cur);
      if (s2.done > 0) { streak++; cur = D.key(D.addDays(D.date(cur), -1)); } else break;
    }
  }
  const nextItem = pendingToday.filter(i => taskOf(i.id).status === 'deferred')[0] || pendingToday[0] || pendingAll[0];
  const total = cyc.items.length;
  const done = full.done;
  const halfLeft = Math.ceil(total / 2) - done;
  return {
    day: clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days),
    days: cyc.days,
    done: done, total: total, rate: total ? Math.round(done / total * 100) : 0,
    left: Math.max(0, total - done),
    half: halfLeft > 0 ? halfLeft : 0,
    stack: stack,
    next: nextItem ? nextItem.topic : '',
    nextMin: nextItem ? nextItem.minutes : 0,
    d1: doneItems.length ? doneItems[0].topic : '',
    dn: doneItems.length > 1 ? doneItems[doneItems.length - 1].topic : '',
    mins: st.doneMin,
    doneN: st.done,
    todayTotal: st.total,
    todayLeft: st.total - st.done,
    moved: st.total - st.done,
    deferN: deferN,
    todayMin: st.min,
    streak: streak,
    pace: (function () {
      const dayN = clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days);
      const dayPct = cyc.days ? dayN / cyc.days : 0;
      const donePct = total ? done / total : 0;
      if (donePct >= dayPct + 0.08) return 'ahead';
      if (dayN >= 3 && donePct <= dayPct - 0.10) return 'behind';
      return 'on';
    })(),
    rest: restDay,
    backlogMin: backlogMin,
    gap: gap,
    daysLeft: Math.max(0, cyc.days - clamp(D.daysBetween(cyc.start, key) + 1, 1, cyc.days))
  };
}

const PEP_OPEN = [
  { c: '通用', t: '你现在在第 {day} 天，攒下 {done} 项了。路还长，但方向是对的。', need: ['day', 'done'] },
  { c: '通用', t: '下一个要碰的是「{next}」，大概 {nextMin} 分钟，不大不小。', need: ['next', 'nextMin'] },
  { c: '通用', t: '今天主攻「{stack}」，它在待办里占的分钟最多。', need: ['stack'] },
  { c: '通用', t: '离半程还差 {half} 项，走到那儿我给你盖个章。', need: ['half'] },
  { c: '通用', t: '离终点还剩 {left} 项，按你现在的速度，不算远。', need: ['left'] },
  { c: '含顺延', t: '顺延来的 {deferN} 项还在今天，先顾它们，别的都不急。', need: ['deferN'] },
  { c: '含顺延', t: '顺延来的 {deferN} 项排在最前，先挑顺手的那项开始。', need: ['deferN'] },
  { c: '含顺延', t: '挪过来的 {deferN} 项还在最前头，先动一项试试水。', need: ['deferN'] },
  { c: '含顺延', t: '手上多了 {deferN} 项昨天的，做完一项就少一项。', need: ['deferN'] },
  { c: '今日全处理完', t: '今天 {todayTotal} 项都清了，这一天你走完了。', need: ['todayTotal'] },
  { c: '今日全处理完', t: '从「{d1}」到「{dn}」，今天这段路你走完整了。', need: ['d1', 'dn'] },
  { c: '今日全处理完', t: '{mins} 分钟全花在正事上，收得漂亮。', need: ['mins'] },
  { c: '今日全处理完', t: '今天没留尾巴，{mins} 分钟收得干净。', need: ['mins'] },
  { c: '今日全处理完', t: '全清了，这一天是你自己走完的。', need: [] },
  { c: '休息日', t: '今天是休息日，好好休息，书我先替你合上。', need: [] },
  { c: '休息日', t: '休息日就该休息，出去走走，回来接着学。', need: [] },
  { c: '休息日', t: '今天不用学，计划在这儿等你。', need: [] },
  { c: '休息日', t: '休息也是计划的一部分，今天放心玩。', need: [] },
  { c: '做了一半', t: '今天先动了几项，剩下的明天接着来。', need: [] },
  { c: '做了一半', t: '开了个头，今天的进度已经动起来了。', need: [] },
  { c: '做了一半', t: '已经往前挪了一截，慢慢来。', need: ['doneN'] },
  { c: '积压过200分钟', t: '积压过 200 分钟了，先挑最短的那条做。', need: [] },
  { c: '积压过200分钟', t: '今天有点重，能清一条是一条。', need: [] },
  { c: '积压过200分钟', t: '积压多点也别急，先顾最前面那项。', need: [] },
  { c: '第 1 天', t: '第 1 天，从今天起它就是你的第 1 页。', need: [] },
  { c: '第 1 天', t: '开篇第一天，先把第一项做掉。', need: [] },
  { c: '临近结束', t: '离结束只剩 {daysLeft} 天，收个尾。', need: ['daysLeft'] },
  { c: '临近结束', t: '最后几天了，把最想弄懂的那几项拿下。', need: [] },
  { c: '久别重逢', t: '好几天没见，今天回来就算重启成功。', need: [] },
  { c: '久别重逢', t: '中间空了多少天没关系，今天接着走。', need: [] },
  { c: '今日无任务', t: '今天是我给你留的白，什么都不用做。', need: [] },
  { c: '今日无任务', t: '没排任务的一天也是计划的一部分，去干点别的。', need: [] },
  { c: '通用', t: '第 {day} 天，你手上这摊事越来越顺手了。', need: ['day'] },
  { c: '通用', t: '今天已经往里投了 {mins} 分钟，够意思了。', need: ['mins'] },
  { c: '通用', t: '慢慢来比较快，我在旁边记着你的进度。', need: [] },
  /* —— 2026-12-18 扩充：按时间 / 进度 / 连击变化 —— */
  { c: '进度靠前', t: '比日历快了半拍，照这个手感，{left} 项会提前收尾。', need: ['left'] },
  { c: '进度靠前', t: '进度走在时间前面了，今天挑个顺手的继续。', need: [] },
  { c: '进度靠前', t: '照现在的节奏，这一套会比计划早几天走完。', need: [] },
  { c: '进度慢一点', t: '进度比日历慢了一点，不急，今天做完最小那项就追回一点。', need: [] },
  { c: '进度慢一点', t: '慢几天没关系，今天打开这一步就算接上了。', need: [] },
  { c: '进度慢一点', t: '不用追进度，把眼前这项做完就好。', need: [] },
  { c: '连续打卡', t: '连着 {streak} 天都动了手，这个手感很难得。', need: ['streak'] },
  { c: '连续打卡', t: '已经连上 {streak} 天了，今天续上就成一条线。', need: ['streak'] },
  { c: '最后一天', t: '今天就是最后一天，把这一页写完。', need: [] },
  { c: '最后一天', t: '最后一天了，把最想弄懂的那几项收好。', need: [] },
  { c: '快收尾', t: '今天只剩 {todayLeft} 项，收个尾就齐了。', need: ['todayLeft'] },
  { c: '快收尾', t: '就差 {todayLeft} 项，挑最短的那条先收。', need: ['todayLeft'] },
  { c: '今天活多', t: '今天排了 {todayMin} 分钟，挑要紧的先做，剩下的我会替你顺延。', need: ['todayMin'] },
  { c: '今天活多', t: '今天份量足，{todayMin} 分钟，做多少都算数。', need: ['todayMin'] },
  { c: '今天活少', t: '今天只有 {todayMin} 分钟，几分钟就开个好头。', need: ['todayMin'] },
  { c: '今天活少', t: '今天轻松，{todayMin} 分钟，做完还能剩大把时间。', need: ['todayMin'] },
  { c: '做了一半', t: '今天已经有 {doneN} 项落袋，剩下的慢慢来。', need: ['doneN'] },
  { c: '第 1 天', t: '第一天，先把最想学的那项打开。', need: [] },
  { c: '第 1 天', t: '新的开始，先把第一项勾上。', need: [] },
  { c: '临近结束', t: '只剩最后 {daysLeft} 天，把还想学的几项排进来。', need: ['daysLeft'] }
];


const PEP_SETTLE = [
  { c: '通用', t: '今天 {doneN} 项、{mins} 分钟，都花在你自己身上了。', need: ['doneN', 'mins'] },
  { c: '结算时完成≥2项', t: '从「{d1}」到「{dn}」，今天这段是实打实的。', need: ['d1', 'dn'] },
  { c: '结算时完成≥2项', t: '「{dn}」也拿下了，今天不虚。', need: ['dn'] },
  { c: '结算时完成≥2项', t: '{doneN} 项落袋，这一天没白过。', need: ['doneN'] },
  { c: '结算时完成≥2项', t: '今天这 {doneN} 项，是一点一点啃下来的。', need: ['doneN'] },
  { c: '结算时有移交', t: '{moved} 项排到明天了，位置我先替你留好。', need: ['moved'] },
  { c: '通用', t: '今天这页翻过去了，明天接着写。', need: [] },
  { c: '通用', t: '周期第 {day} 天收工，还剩 {left} 项，不急。', need: ['day', 'left'] },
  { c: '通用', t: '写一句手记吧，过两个月你会想回来看今天。', need: [] },
  { c: '通用', t: '今天的 {mins} 分钟，是你给自己留的。', need: ['mins'] },
  { c: '通用', t: '手账这一页我替你收好了。', need: [] },
  { c: '今日全处理完', t: '全清的一天，值得在日历上标个点。', need: [] },
  { c: '通用', t: '明天见，我先把今天存起来。', need: [] },
  { c: '通用', t: '你今天走到第 {day} 天了，节奏还在。', need: ['day'] },
  { c: '通用', t: '「{next}」留给明天，不着急。', need: ['next'] },
  { c: '全部顺延', t: '今天先放一放，明天从最前面那项开始。', need: [] },
  { c: '全部顺延', t: '今天到这儿，明天开头接着做。', need: [] },
  { c: '结算时完成1项', t: '清了一项，也是稳稳往前一步。', need: [] },
  { c: '结算时完成1项', t: '今天这一项，算是把门推开了一点。', need: [] },
  { c: '通用', t: '今天这样就很好了，不用再给自己加码。', need: [] },
  /* —— 2026-12-18 扩充 —— */
  { c: '进度靠前', t: '今天这页收得漂亮，进度比日历还快半拍。', need: [] },
  { c: '进度靠前', t: '按这个节奏，这一套会提前走完。', need: [] },
  { c: '进度慢一点', t: '慢一点也没关系，今天写下的都算数。', need: [] },
  { c: '进度慢一点', t: '今天往前挪了一点，日历会记得。', need: [] },
  { c: '连续打卡', t: '连着 {streak} 天有收成，今天又加了一天。', need: ['streak'] },
  { c: '连续打卡', t: '{streak} 天了，你把这个习惯养起来了。', need: ['streak'] },
  { c: '最后一天', t: '最后一天收工，这本手账写完了，点右上角看看报告。', need: [] },
  { c: '最后一天', t: '周期最后一天，这一程先到这儿。', need: [] },
  { c: '今日全处理完', t: '今天 {doneN} 项全清了，明天可以轻装上阵。', need: ['doneN'] },
  { c: '今日全处理完', t: '全清的一天，手账这一页特别干净。', need: [] },
  { c: '结算时完成≥2项', t: '今天 {doneN} 项都走完了，步子很稳。', need: ['doneN'] },
  { c: '结算时完成≥2项', t: '「{d1}」到「{dn}」都打了勾，这一天有分量。', need: ['d1', 'dn'] },
  { c: '结算时完成1项', t: '今天认真做完一项，也是把自己往前推了一格。', need: [] },
  { c: '全部顺延', t: '今天把这页留白，明天从最前那项开始。', need: [] },
  { c: '结算时有移交', t: '{moved} 项排好了，明天开头见。', need: ['moved'] }
];

function pepSlotOk(ctx, need) {
  const n = need || [];
  if (n.indexOf('d1') >= 0 && n.indexOf('dn') >= 0 && ctx.d1 === ctx.dn) return false;
  return n.every(k => {
    const v = ctx[k];
    return !(v === undefined || v === null || v === '' || v === 0);
  });
}
function fillTpl(tpl, ctx) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => {
    const v = ctx[k];
    return (v === undefined || v === null || v === 0) ? '' : String(v);
  }).replace(/「」/g, '').replace(/（\s*）/g, '').replace(/\s{2,}/g, ' ').trim();
}
function pepConds(ctx, settle) {
  const c = ['通用'];
  if (ctx.pace === 'ahead') c.push('进度靠前');
  if (ctx.pace === 'behind') c.push('进度慢一点');
  if (ctx.streak >= 3) c.push('连续打卡');
  if (ctx.daysLeft === 0) c.push('最后一天');
  if (!settle) {
    if (ctx.rest) c.push('休息日');   /* 休息日一律优先用休息日语料（哪怕有顺延来的任务） */
    else if (ctx.todayTotal === 0) c.push('今日无任务');
    else if (ctx.todayLeft === 0) c.push('今日全处理完');
    else {
      if (ctx.doneN > 0) c.push('做了一半');
      if (ctx.backlogMin > 200) c.push('积压过200分钟');
    }
    if (ctx.day === 1) c.push('第 1 天');
    if (ctx.day > 1 && (ctx.days - ctx.day) <= 2) c.push('临近结束');
    if (ctx.doneN > 0 && ctx.todayLeft > 0 && ctx.todayLeft <= 2) c.push('快收尾');
    if (ctx.todayMin >= 120) c.push('今天活多');
    else if (ctx.todayMin > 0 && ctx.todayMin <= 30) c.push('今天活少');
    if (ctx.gap >= 3) c.push('久别重逢');
    if (ctx.deferN > 0) c.push('含顺延');
  } else {
    if (ctx.moved > 0 && ctx.doneN === 0) c.push('全部顺延');
    else if (ctx.doneN === 1) c.push('结算时完成1项');
    if (ctx.doneN >= 2) c.push('结算时完成≥2项');
    if (ctx.moved > 0) c.push('结算时有移交');
    if (ctx.todayTotal > 0 && ctx.todayLeft === 0 && !(ctx.moved > 0)) c.push('今日全处理完');
  }
  return c;
}
/* 同一日期 + 同一进度 → 同一句（不抖动）；打卡一变进度就换句
   取词顺序：先满足条件的专属条目，没有才退通用条目（保证语气贴当前状态） */
function pickPep(cyc, key, settle, extra) {
  const ctx = progressSnapshot(cyc, key);
  if (extra) Object.keys(extra).forEach(k => { ctx[k] = extra[k]; });
  const conds = pepConds(ctx, settle);
  const all = (settle ? PEP_SETTLE : PEP_OPEN).filter(e => conds.indexOf(e.c) >= 0 && pepSlotOk(ctx, e.need));
  if (!all.length) return '';
  /* 休息日：只用休息日语料（不再和 久别重逢/含顺延 等混抽） */
  if (!settle && conds.indexOf('休息日') >= 0) {
    const restPool = PEP_OPEN.filter(e => e.c === '休息日');
    if (restPool.length) {
      const seed0 = hashStr(D.todayKey() + '|' + key + '|o|rest');
      return fillTpl(restPool[seed0 % restPool.length].t, ctx);
    }
  }
  const special = all.filter(e => e.c !== '通用');
  const pool = special.length ? special : all;
  const seed = hashStr(D.todayKey() + '|' + key + '|' + (settle ? 's' : 'o'));
  const idx = (seed + ctx.doneN * 7 + ctx.todayTotal * 3 + ctx.deferN * 11) % pool.length;
  return fillTpl(pool[idx].t, ctx);
}


/* ==========================================================================
   状态层：localStorage 持久化 / 种子数据 / 查询与变更
   ========================================================================== */
const STORE_KEY = 'plansplit.mobile.v3.2';
const STATE_VERSION = 1;
const STORE_REV = 4;   // 存档结构版本：不一致就丢弃旧数据，回到初始演示状态
const STORAGE_OK = (function () {
  try { wx.setStorageSync('__ps_probe__', '1'); wx.removeStorageSync('__ps_probe__'); return true; }
  catch (e) { return false; }
})();
let __onSave = null;
let S = null;
const UI = {
  date: null,          // 打卡页当前查看日
  progDim: 'month',    // week | month | all
  heatMonth: null,     // 'YYYY-MM'
  pvDay: null,         // 预览页选中的日期
  pickMonth: null,     // 起始日选择器当前月
  multi: [],           // 多选中的 taskId
  dragging: null
};

function nowISO() { return new Date().toISOString(); }

/* ---------------- 种子数据 ---------------- */
function seedState() {
  /* 首次进入：空书架、空记录，一切从新建计划开始 */
  return {
    schemaVersion: STATE_VERSION,
    activeId: null,
    cycles: [],
    ts: {},
    notes: {},
    focus: [],
    trash: [],
    seenBadges: {},
    tour: {},
    createdAt: nowISO()
  };
}

function buildTopicList(items) {
  const map = {}, out = [];
  items.forEach(i => {
    if (!map[i.topicId]) {
      map[i.topicId] = { id: i.topicId, name: i.topic, stack: i.stack, color: i.color, order: i.stackTopicOrder, count: 0 };
      out.push(map[i.topicId]);
    }
    map[i.topicId].count++;
  });
  return out;
}

/* ---------------- 读写 ---------------- */
function loadState() {
  if (!STORAGE_OK) return seedState();
  try {
    const raw = wx.getStorageSync(STORE_KEY);
    if (raw && typeof raw === 'string') {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.rev === STORE_REV && Array.isArray(parsed.cycles)) return parsed;
    } else if (raw && typeof raw === 'object' && Array.isArray(raw.cycles)) {
      return raw;
    }
  } catch (e) { console.warn('读取失败', e); }
  return seedState();
}
function saveStateLocalOnly() {
  S.rev = STORE_REV;
  if (STORAGE_OK) {
    try { wx.setStorageSync(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 写入失败不打断操作 */ }
  }
}
function saveState() {
  saveStateLocalOnly();
  if (__onSave) { try { __onSave(S); } catch (e) { console.warn('[saveState] onSave', e); } }
}
function resetDemo() {
  DAY_OFFSET = 0; saveDayOffset();
  S = seedState(); UI.date = D.todayKey();
  UI.multi = []; UI.progDim = 'month'; UI.heatMonth = null; UI.pvDay = null; UI.pickMonth = null;
  saveState();
}

/* ---------------- 查询 ---------------- */
function getCycle(id) { return S.cycles.find(c => c.id === id); }
function activeCycles() {
  const today = D.todayKey();
  return S.cycles.filter(c => c.status === 'active' && c.start <= today);
}
function activeCycle() {
  const today = D.todayKey();
  const cur = getCycle(S.activeId);
  if (cur && cur.status === 'active' && cur.start <= today) return cur;
  return activeCycles()[0] || null;
}
function itemById(cycle, id) { return cycle.items.find(i => i.id === id); }
function taskOf(id) { S.ts = S.ts || {}; return S.ts[id] || (S.ts[id] = { status: 'todo' }); }
function itemDay(cycle, id) {
  const sch = cycle.schedule;
  for (const k in sch) { if (sch[k] && sch[k].indexOf(id) >= 0) return k; }
  return null;
}
function dayItems(cycle, key) {
  const list = (cycle.schedule[key] || []).map(id => itemById(cycle, id)).filter(Boolean);
  /* 排序：未完成在前（顺延来的靠前），已完成的整组沉到最底；同组按原顺序号，撤销后自然回到原位 */
  const order = (a, b) => {
    const sa = taskOf(a.id), sb = taskOf(b.id);
    const da = sa.status === 'done' ? 1 : 0, db = sb.status === 'done' ? 1 : 0;
    if (da !== db) return da - db;
    const pa = (sa.status === 'deferred') ? 0 : 1, pb = (sb.status === 'deferred') ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return (a.order || 0) - (b.order || 0);
  };
  return list.sort(order);
}
function dayStats(cycle, key) {
  if (!cycle || !cycle.schedule) return { total: 0, done: 0, min: 0, doneMin: 0, list: [] };
  const list = dayItems(cycle, key);
  let done = 0, min = 0, doneMin = 0;
  list.forEach(i => {
    min += i.minutes;
    const st = taskOf(i.id);
    if (st.status === 'done') { done++; doneMin += i.minutes; }
  });
  return { list: list, total: list.length, done: done, min: min, doneMin: doneMin };
}
function todayKeyFor(cycle) { return D.todayKey(); }
function isRest(cycle, key) {
  if (!cycle) return false;
  if (cycle.restOverride && Object.prototype.hasOwnProperty.call(cycle.restOverride, key)) return !!cycle.restOverride[key];
  return (cycle.restDays || []).indexOf(D.date(key).getDay()) >= 0;
}
function setRest(cycle, key, v) {
  cycle.restOverride = cycle.restOverride || {};
  cycle.restOverride[key] = !!v;
}
function cycleEndKey(cycle) {
  if (!cycle) return ''; return D.key(D.addDays(D.date(cycle.start), (cycle.days || 1) - 1)); }
/* 日状态：rest（休息日/无任务）| empty（活跃却空，理论上会被归一）| pending | done */
function dayState(cycle, key) {
  const st = dayStats(cycle, key);
  if (st.total === 0) return isRest(cycle, key) ? 'rest' : 'empty';
  return st.done === st.total ? 'done' : 'pending';
}
/* 无任务日归一：活跃却一天都没任务 → 转休息 */
function normalizeDay(cycle, key) {
  if (!key) return false;
  if (key < cycle.start || key > cycleEndKey(cycle)) return false;
  if ((cycle.schedule[key] || []).length) return false;
  if (isRest(cycle, key)) return false;
  setRest(cycle, key, true);
  delete cycle.schedule[key];
  return true;
}
/* 到期收尾：生成报告 + 归档 + 释放并行名额 */
function finishCycle(cycle, auto) {
  const st = cycleDoneStats(cycle);
  if (!S.firstArchiveAt) S.firstArchiveAt = D.todayKey();
  cycle.status = 'archived';
  cycle.report = { pct: st.pct, done: st.done, total: st.total, at: D.todayKey(), auto: !!auto };
  if (S.activeId === cycle.id) {
    const next = S.cycles.find(c => c.status === 'active' && c.id !== cycle.id);
    S.activeId = next ? next.id : null;
  }
  saveState();
  return cycle.report;
}
function cycleDoneStats(cycle) {
  let done = 0, total = cycle.items.length, doneMin = 0, totalMin = 0;
  cycle.items.forEach(i => {
    totalMin += i.minutes;
    if (taskOf(i.id).status === 'done') { done++; doneMin += i.minutes; }
  });
  return { done: done, total: total, doneMin: doneMin, totalMin: totalMin, pct: total ? Math.round(done / total * 100) : 0 };
}
function streakDays(cycle) {
  let n = 0;
  let d = D.date(D.todayKey());
  for (let i = 0; i < cycle.days; i++) {
    const k = D.key(d);
    if (isRest(cycle, k)) { d = D.addDays(d, -1); continue; }
    const st = dayStats(cycle, k);
    if (st.total > 0 && st.done === st.total) { n++; d = D.addDays(d, -1); }
    else break;
  }
  return n;
}

/* ---------------- 变更 ---------------- */
function completeItem(cycle, id) {
  const st = taskOf(id);
  /* 记住完成前是不是「顺延来的」：撤销时要回到顺延状态，否则积压/标签会丢 */
  st.wasDeferred = (st.status === 'deferred');
  st.status = 'done'; st.doneAt = nowISO(); st.deferDays = st.deferDays || 0;
  saveState();
}
function undoItem(cycle, id) {
  const st = taskOf(id);
  st.status = st.wasDeferred ? 'deferred' : 'todo';
  delete st.wasDeferred; delete st.doneAt;
  if (cycle) {
    const k = itemDay(cycle, id);
    const book = S.notes && S.notes[cycle.id];
    if (k && book && book[k]) delete book[k].settled;
  }
  saveState();
}

function nextActiveDay(cycle, fromKey) {
  let d = D.addDays(D.date(fromKey), 1);
  for (let i = 0; i < cycle.days + 7; i++) {
    const k = D.key(d);
    if (!isRest(cycle, k)) return k;
    d = D.addDays(d, 1);
  }
  return D.key(d);
}
/* 顺延落点：明天起第一个「已排 + 本项 ≤ 每日投入」的活跃日，都满则退到最近活跃日，且不越过周期末 */
function pickDeferDay(cycle, minutes) {
  const end = cycleEndKey(cycle);
  let d = D.addDays(D.date(D.todayKey()), 1);
  let fallback = null;
  for (let i = 0; i < (cycle.days || 30) + 7; i++) {
    const k = D.key(d);
    if (k > end) break;
    if (!isRest(cycle, k)) {
      if (!fallback) fallback = k;
      const used = (cycle.schedule[k] || []).reduce((a, id2) => a + ((itemById(cycle, id2) || {}).minutes || 0), 0);
      if (used + minutes <= cycle.minutes) return { key: k, over: false };
    }
    d = D.addDays(d, 1);
  }
  return { key: fallback || end, over: true };
}
function deferItem(cycle, id, fromKey) {
  const it = itemById(cycle, id);
  const target = pickDeferDay(cycle, it ? it.minutes : 0);
  const from = fromKey || itemDay(cycle, id);
  moveItemRaw(cycle, id, target.key);
  const st = taskOf(id);
  st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
  if (!S.firstDeferAt) S.firstDeferAt = D.todayKey();
  if (from && from !== target.key) {
    cycle.deferFrom = cycle.deferFrom || {};
    cycle.deferFrom[from] = (cycle.deferFrom[from] || 0) + 1;
    normalizeDay(cycle, from);
  }
  saveState();
  return target;
}
function moveItemRaw(cycle, id, toKey) {
  for (const k in cycle.schedule) {
    const i = cycle.schedule[k].indexOf(id);
    if (i >= 0) cycle.schedule[k].splice(i, 1);
  }
  if (!cycle.schedule[toKey]) cycle.schedule[toKey] = [];
  cycle.schedule[toKey].push(id);
  setRest(cycle, toKey, false);
}
function deleteItem(cycle, id) {
  const it = itemById(cycle, id);
  const dayKey = itemDay(cycle, id);
  for (const k in cycle.schedule) {
    const i = cycle.schedule[k].indexOf(id);
    if (i >= 0) cycle.schedule[k].splice(i, 1);
  }
  cycle.items = cycle.items.filter(x => x.id !== id);
  delete S.ts[id];
  normalizeDay(cycle, dayKey);
  saveState();
  return dayKey;
}
/* ---------- 回收站：只存被删掉的已归档手账，7 天内可恢复 ---------- */
function deleteCycleToTrash(id) {
  const c = getCycle(id);
  if (!c) return { ok: false, msg: '没找到这本书' };
  if (c.status !== 'archived') return { ok: false, msg: '只有已归档的手账才能删除' };
  S.cycles = S.cycles.filter(x => x.id !== id);
  S.trash = (S.trash || []).filter(t => t && t.cycle);
  S.trash.unshift({ id: uid('tr'), name: c.name, cycle: c, archivedAt: (c.report && c.report.at) || c.endDate || D.todayKey(), deletedAt: nowISO() });
  if (S.activeId === id) S.activeId = null;
  saveState();
  return { ok: true };
}
function restoreTrashBook(trId) {
  const idx = S.trash.findIndex(t => t.id === trId && t.cycle);
  if (idx < 0) return;
  const t = S.trash[idx];
  S.trash.splice(idx, 1);
  S.cycles.push(t.cycle);
  saveState();
}
function purgeTrashBook(trId) {
  S.trash = (S.trash || []).filter(t => t.id !== trId);
  saveState();
}
function trashDaysLeft(t) {
  const ms = Date.now() - new Date(t.deletedAt || nowISO()).getTime();
  return Math.max(0, 7 - Math.floor(ms / 86400000));
}
function purgeExpiredTrash() {
  const before = (S.trash || []).length;
  S.trash = (S.trash || []).filter(t => t && t.cycle && trashDaysLeft(t) > 0);
  return before !== S.trash.length;
}


/* 合法拖拽区间（用于拖起时高亮）*/
function allowedDropRange(cycle, id) {
  const it = itemById(cycle, id);
  if (!it) return null;
  const same = cycle.items.filter(x => x.stack === it.stack).sort((a, b) => a.order - b.order);
  const idx = same.findIndex(x => x.id === id);
  const prev = same[idx - 1], next = same[idx + 1];
  return {
    min: prev ? itemDay(cycle, prev.id) : cycle.start,
    maxEx: next ? itemDay(cycle, next.id) : D.key(D.addDays(D.date(cycleEndKey(cycle)), 1))
  };
}

/* 任务项拖拽：序号边界校验 + 无任务日归一 + 超载提醒 */
function canMoveItem(cycle, id, toKey) {
  const it = itemById(cycle, id);
  if (!it) return { ok: false, msg: '任务不见了' };
  const same = cycle.items.filter(x => x.stack === it.stack).sort((a, b) => a.order - b.order);
  const idx = same.findIndex(x => x.id === id);
  const prev = same[idx - 1], next = same[idx + 1];
  const prevDay = prev ? itemDay(cycle, prev.id) : null;
  const nextDay = next ? itemDay(cycle, next.id) : null;
  const t = toKey;
  if (prevDay && t < prevDay) return { ok: false, msg: '任务先后顺序不能乱：只能拖在前置任务之后、后置任务之前哦' };
  if (nextDay && t >= nextDay) return { ok: false, msg: '任务先后顺序不能乱：只能拖在前置任务之后、后置任务之前哦' };
  if (prevDay && t === prevDay) return { ok: true, afterPrev: prev.id };
  return { ok: true };
}
function moveItemTo(cycle, id, toKey, afterId) {
  const fromKey = itemDay(cycle, id);
  if (!fromKey || fromKey === toKey) return { ok: false };
  const check = canMoveItem(cycle, id, toKey);
  if (!check.ok) return check;
  const wasRest = isRest(cycle, toKey);
  moveItemRaw(cycle, id, toKey);
  if (afterId) {
    const arr = cycle.schedule[toKey];
    const i = arr.indexOf(id);
    if (i >= 0) { arr.splice(i, 1); const j = arr.indexOf(afterId); arr.splice(j >= 0 ? j + 1 : arr.length, 0, id); }
  }
  const over = dayStats(cycle, toKey).min > cycle.minutes * 1.2;
  let emptied = false;
  if ((cycle.schedule[fromKey] || []).length === 0) { setRest(cycle, fromKey, true); delete cycle.schedule[fromKey]; emptied = true; }
  saveState();
  return { ok: true, wasRest: wasRest, over: over, emptied: emptied, from: fromKey };
}

/* 休息日拖拽：中间任务块按顺序轮转顺移 */
function moveRestDay(cycle, fromKey, toKey) {
  const endKey = cycleEndKey(cycle);
  if (fromKey < cycle.start || toKey < cycle.start || fromKey > endKey || toKey > endKey) {
    return { ok: false, msg: '只在计划周期内的日期里挪休息日' };
  }
  if (fromKey === toKey) return { ok: false, msg: '原地不用动哦' };
  if (isRest(cycle, toKey)) return { ok: false, msg: '目标日期也是休息日，不用调哦' };
  const a = fromKey < toKey ? fromKey : toKey;
  const b = fromKey < toKey ? toKey : fromKey;
  const keys = [];
  let d = D.date(a);
  while (D.key(d) <= b) { keys.push(D.key(d)); d = D.addDays(d, 1); }
  const activeKeys = keys.filter(k => !isRest(cycle, k));
  const blocks = activeKeys.map(k => (cycle.schedule[k] || []).slice());
  setRest(cycle, fromKey, false);
  setRest(cycle, toKey, true);
  const newActive = keys.filter(k => !isRest(cycle, k));
  keys.forEach(k => { if (isRest(cycle, k)) delete cycle.schedule[k]; });
  newActive.forEach((k, i) => {
    const block = blocks[i] || [];
    if (block.length) cycle.schedule[k] = block; else delete cycle.schedule[k];
  });
  // 无任务日归一
  let norm = 0;
  newActive.forEach(k => { if ((cycle.schedule[k] || []).length === 0) { setRest(cycle, k, true); norm++; } });
  saveState();
  return { ok: true, norm: norm };
}

/* 过期未处理 → 自动顺延到最近活跃日 */

/* ===== 顺延积压冻结：>200 触发；冻结期间不出现下一日计划；≤100 解除 ===== */
function _ovItem(cycle, id) {
  if (typeof itemById === 'function') { const it = itemById(cycle, id); if (it) return it; }
  return (cycle.items || []).find(function (x) { return x.id === id; });
}
function _ovDayMin(cycle, key) {
  let m = 0;
  (cycle.schedule && cycle.schedule[key] ? cycle.schedule[key] : []).forEach(function (id) {
    const t = taskOf(id); const it = _ovItem(cycle, id);
    if (t && t.status !== 'done' && it) m += it.minutes;
  });
  return m;
}
function _ovShiftFuture(cycle, fromKey) {
  const sch = {};
  Object.keys(cycle.schedule || {}).forEach(function (k) {
    const nk = k >= fromKey ? D.key(D.addDays(D.date(k), 1)) : k;
    (cycle.schedule[k] || []).forEach(function (id) { (sch[nk] = sch[nk] || []).push(id); });
  });
  cycle.schedule = sch;
  if (cycle.restOverride) {
    const ro = {};
    Object.keys(cycle.restOverride).forEach(function (k) {
      const nk = k >= fromKey ? D.key(D.addDays(D.date(k), 1)) : k;
      ro[nk] = cycle.restOverride[k];
    });
    cycle.restOverride = ro;
  }
  /* 冻结整体后移：天数的分母不变，把计划起点也往后挪一天，保证 第 x / xx 天 的 x 和 xx 都不变 */
  if (cycle.start) cycle.start = D.key(D.addDays(D.date(cycle.start), 1));
}
function normalizeOverdue(cycle) {
  const today = D.todayKey();
  const overdue = [];
  Object.keys(cycle.schedule || {}).forEach(function (k) {
    if (k >= today) return;
    (cycle.schedule[k] || []).forEach(function (id) {
      const st = taskOf(id);
      if (st && st.status !== 'done') overdue.push({ id: id, k: k });
    });
  });
  const hold = (cycle.hold && cycle.hold.on) ? cycle.hold : null;
  if (hold && (!hold.since || today > hold.since)) {
    let overdueMin = 0;
    overdue.forEach(function (o) { const it = _ovItem(cycle, o.id); if (it) overdueMin += it.minutes; });
    if (overdueMin > 100) {
      /* 还在 100 以上：整体后移一天；不加入今天原计划，当前任务池强制落到今天（休息日也保留） */
      _ovShiftFuture(cycle, today);
      overdue.forEach(function (o) {
        moveItemRaw(cycle, o.id, today);
        const st = taskOf(o.id);
        st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
        if (o.k && o.k !== today) {
          cycle.deferFrom = cycle.deferFrom || {};
          cycle.deferFrom[o.k] = (cycle.deferFrom[o.k] || 0) + 1;
        }
      });
      if (typeof setRest === 'function') setRest(cycle, today, false);
      hold.since = today; cycle.hold = hold;
      saveState(); return overdue.length;
    }
    cycle.hold = null;
  }
  if (overdue.length) {
    let target = today;
    if (isRest(cycle, target)) target = nextActiveDay(cycle, D.key(D.addDays(D.date(target), -1)));
    overdue.forEach(function (o) {
      moveItemRaw(cycle, o.id, target);
      const st = taskOf(o.id);
      st.status = 'deferred'; st.deferDays = (st.deferDays || 0) + 1;
      if (o.k && o.k !== target) {
        cycle.deferFrom = cycle.deferFrom || {};
        cycle.deferFrom[o.k] = (cycle.deferFrom[o.k] || 0) + 1;
      }
    });
  }
  if (!(cycle.hold && cycle.hold.on)) {
    if (_ovDayMin(cycle, today) > 200) cycle.hold = { on: true, since: today };
  }
  saveState();
  return overdue.length;
}


/* ---------- 暂停计划 / 继续计划 ---------- */
function pauseCycle(c) {
  if (!c || c.status !== 'active') return;
  c.status = 'waiting';
  c.paused = true;
  c.pausedAt = D.todayKey();
  c.pausedStart = c.start;
  if (S.activeId === c.id) {
    const next = S.cycles.find(x => x.status === 'active' && x.id !== c.id);
    S.activeId = next ? next.id : null;
  }
  saveState();
}
/* 继续：已完成的留在历史页，未完成的按新起始日重排；期限/每日投入/栈都不变 */
function resumePlan(c, startKey) {
  const remaining = (c.items || []).filter(i => (taskOf(i.id) || {}).status !== 'done');
  const templateKey = (c.stacks[0] || {}).templateKey || resolveTemplate(c.goal);
  const selected = c.stacks.map((s, i) => ({ name: s.name, weight: s.weight, color: s.color, templateKey: templateKey || '__generic__', stackIndex: i }));
  const cfg = { selected: selected, start: startKey, days: c.days, restDays: c.restDays, minutes: c.minutes, rhythm: c.rhythm };
  const res = pack(cfg, remaining);
  const keep = {};
  Object.keys(c.schedule || {}).forEach(k => {
    const ids = (c.schedule[k] || []).filter(id => (taskOf(id) || {}).status === 'done');
    const nt = (S.notes[c.id] || {})[k];
    if (ids.length || (nt && nt.note)) keep[k] = ids;
  });
  const merged = Object.assign({}, keep);
  res.days.forEach(d => { if (d.items.length) merged[d.key] = d.items.map(i => i.id); });
  c.schedule = merged;
  c.start = startKey;
  c.status = 'active';
  c.paused = false;
  c.resumedAt = D.todayKey();
  if (S.activeId == null) S.activeId = c.id;
  saveState();
  return res;
}

/* ---------- 周期状态同步：没到起始日的一律当作待读 ---------- */
function syncCycleStatus() {
  const today = D.todayKey();
  let changed = false;
  (S.cycles || []).forEach(c => {
    if (!c || c.status === 'archived') return;
    if (c.status === 'active' && c.start > today) {
      c.status = 'waiting'; c.autoWait = true; changed = true;
    } else if (c.status === 'waiting' && c.autoWait && c.start <= today && today <= cycleEndKey(c) && activeCycles().length < 2) {
      c.status = 'active'; c.autoWait = false; changed = true;
    }
  });
  if (activeCycles().length >= 2 && !S.firstParallelAt) { S.firstParallelAt = today; changed = true; }
  if ((S.cycles || []).some(c => c && c.status === 'waiting') && !S.firstWaitingAt) { S.firstWaitingAt = today; changed = true; }
  if (changed) {
    const cur = getCycle(S.activeId);
    if (!cur || cur.status !== 'active') {
      const next = (S.cycles || []).find(c => c.status === 'active' && c.start <= today);
      S.activeId = next ? next.id : null;
    }
    saveState();
  }
  return changed;
}
const DAY_KEY = 'plansplit.dayOffset';
function loadDayOffset() {
  try { if (STORAGE_OK) DAY_OFFSET = parseInt(wx.getStorageSync(DAY_KEY) || '0', 10) || 0; } catch (e) {}
}
function saveDayOffset() {
  try { if (STORAGE_OK) wx.setStorageSync(DAY_KEY, String(DAY_OFFSET)); } catch (e) {}
}

/* 积压冻结：当日未完成 >200 触发；冻结期间禁止继续顺延；≤100 解除 */
function deferWouldOverflow(cycle, ids) {
  if (cycle && cycle.hold && cycle.hold.on) {
    if (_ovDayMin(cycle, D.todayKey()) > 100) return true;
  }
  const set = ids || [];
  let pending = 0;
  (cycle.items || []).forEach(function (it) {
    if (set.indexOf(it.id) >= 0) return;
    const t = taskOf(it.id);
    if (t.status === 'deferred') pending += it.minutes;
  });
  set.forEach(function (id) {
    const it = _ovItem(cycle, id);
    if (!it) return;
    const t = taskOf(id);
    if (t.status === 'done' || t.status === 'deferred') return;
    pending += it.minutes;
  });
  return pending > 200;
}


/* ==========================================================================
   小程序适配：当前状态访问 / 云端回调 / 形状体检 / 导出
   ========================================================================== */
function getS() { return S; }
function bindOnSave(fn) { __onSave = typeof fn === 'function' ? fn : null; }
const BOOK_LOOK_COLORS = ['c-cream', 'c-blue', 'c-ink', 'c-sage', 'c-orange', 'c-plum', 'c-teal', 'c-rose'];
/* 每本书的颜色和大小在建立时固定并写回 cycle，归档后也不变 */
function ensureBookLook(st) {
  if (!st || !Array.isArray(st.cycles)) return;
  const used = {};
  st.cycles.forEach(c => { if (c && c.bookColor) used[c.bookColor] = 1; });
  st.cycles.forEach(c => {
    if (!c) return;
    if (!c.bookColor) {
      let pick = '';
      for (let i = 0; i < BOOK_LOOK_COLORS.length; i++) { if (!used[BOOK_LOOK_COLORS[i]]) { pick = BOOK_LOOK_COLORS[i]; break; } }
      if (!pick) pick = BOOK_LOOK_COLORS[st.cycles.indexOf(c) % BOOK_LOOK_COLORS.length];
      c.bookColor = pick; used[pick] = 1;
    }
    const name = String(c.name || '');
    if (!c.bookW) c.bookW = 64 + (name.length % 4) * 10;
    if (!c.bookH) c.bookH = 236 + ((Number(c.days) || 0) % 5) * 16;
  });
}
function bookColorByCycle(c) {
  if (c && c.bookColor) return c.bookColor;
  const key = String((c && (c.id || c.createdAt || c.name)) || '');
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return BOOK_LOOK_COLORS[h % BOOK_LOOK_COLORS.length];
}
function migrateState(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return st;
  const v = Number(st.schemaVersion);
  if (!Number.isFinite(v) || v < STATE_VERSION) st.schemaVersion = STATE_VERSION;
  return st;
}
function healthCheck(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return false;
  if (!Array.isArray(st.cycles)) return false;
  st.ts = st.ts && typeof st.ts === 'object' && !Array.isArray(st.ts) ? st.ts : {};
  st.notes = st.notes && typeof st.notes === 'object' && !Array.isArray(st.notes) ? st.notes : {};
  st.focus = Array.isArray(st.focus) ? st.focus : [];
  st.trash = Array.isArray(st.trash) ? st.trash : [];
  st.seenBadges = st.seenBadges && typeof st.seenBadges === 'object' && !Array.isArray(st.seenBadges) ? st.seenBadges : {};
  st.tour = st.tour && typeof st.tour === 'object' && !Array.isArray(st.tour) ? st.tour : {};
  st.cycles = st.cycles.filter(function (c) { return c && c.id && Array.isArray(c.items); });
  st.cycles.forEach(function (c) {
    c.schedule = c.schedule && typeof c.schedule === 'object' ? c.schedule : {};
    c.restDays = Array.isArray(c.restDays) ? c.restDays : [];
    c.stacks = Array.isArray(c.stacks) ? c.stacks : [];
  });
  ensureBookLook(st);
  st.rev = STORE_REV;
  st.createdAt = st.createdAt || nowISO();
  migrateState(st);
  return true;
}
function setS(next) {
  if (!next || !healthCheck(next)) return null;
  S = next;
  UI.date = D.todayKey();
  UI.multi = []; UI.heatMonth = null; UI.pvDay = null; UI.pickMonth = null;
  return S;
}
function isEmptyState(st) { return !st || !Array.isArray(st.cycles) || st.cycles.length === 0; }
function setDayOffset(n) { DAY_OFFSET = Number(n) || 0; }
function getDayOffset() { return DAY_OFFSET; }

S = loadState();
healthCheck(S);

module.exports = { STICKER_SET, STICKER_BATCHES, stickerBatchIndexForDate, stickerSetForDate, STICKER_SLOTS, STACK_COLORS, COLOR_KEYS, VERBS, GENERIC_LEVELS, LIB, TEMPLATES, GOAL_HINTS, D, resolveTemplate, goalNoun, genericLibrary, buildContent, shapeMinutes, buildDays, pack, planCycle, packUnits, cycleStats, cycleActiveDays, levelFor, forecastText, taskCap, depthOfPoint, cycleItemMap, uid, rnd, hashStr, clamp, progressSnapshot, PEP_OPEN, PEP_SETTLE, pepConds, fillTpl, pickPep, STORE_KEY, STORE_REV, UI, seedState, buildTopicList, loadState, saveState, resetDemo, nowISO, getCycle, activeCycles, activeCycle, itemById, taskOf, itemDay, dayItems, dayStats, isRest, setRest, cycleEndKey, dayState, normalizeDay, finishCycle, cycleDoneStats, streakDays, completeItem, undoItem, nextActiveDay, pickDeferDay, deferItem, moveItemRaw, moveItemTo, deleteItem, deleteCycleToTrash, restoreTrashBook, purgeTrashBook, trashDaysLeft, purgeExpiredTrash, allowedDropRange, canMoveItem, moveRestDay, normalizeOverdue, pauseCycle, resumePlan, syncCycleStatus, deferWouldOverflow, loadDayOffset, saveDayOffset, DAY_KEY };
module.exports.saveStateLocalOnly = saveStateLocalOnly;
module.exports.getS = getS;
module.exports.bindOnSave = bindOnSave;
module.exports.healthCheck = healthCheck;
module.exports.ensureBookLook = ensureBookLook;
module.exports.bookColorByCycle = bookColorByCycle;
module.exports.setS = setS;
module.exports.isEmptyState = isEmptyState;
module.exports.STATE_VERSION = STATE_VERSION;
module.exports.migrateState = migrateState;
module.exports.setDayOffset = setDayOffset;
module.exports.getDayOffset = getDayOffset;
module.exports.candidateStacks = candidateStacks;
/* 并行时段（移植自 05c-slot.js）：同一时间最多 2 个进行中计划 */
function cycleActiveOn(c, key) { return c.status === 'active' && key >= c.start && key <= cycleEndKey(c); }
function busyOn(key, excludeId) {
  let n = 0;
  (S.cycles || []).forEach(function (c) { if (c.id !== excludeId && cycleActiveOn(c, key)) n++; });
  return n;
}
function startFits(days, startKey, excludeId) {
  const d0 = D.date(startKey);
  for (let i = 0; i < days; i++) {
    const k = D.key(D.addDays(d0, i));
    if (busyOn(k, excludeId) >= 2) return false;
  }
  return true;
}
function findFreeStart(days, fromKey, excludeId) {
  let d = D.date(fromKey || D.todayKey());
  for (let i = 0; i < 365; i++) {
    const k = D.key(d);
    if (startFits(days, k, excludeId)) return k;
    d = D.addDays(d, 1);
  }
  return null;
}
function overlapList(fromKey, toKey, excludeId) {
  const out = [];
  (S.cycles || []).forEach(function (c) {
    if (c.id === excludeId || c.status !== 'active') return;
    const end = cycleEndKey(c);
    if (end >= fromKey && c.start <= toKey) out.push(c);
  });
  return out;
}
module.exports.cycleActiveOn = cycleActiveOn;
module.exports.busyOn = busyOn;
module.exports.startFits = startFits;
module.exports.findFreeStart = findFreeStart;
module.exports.overlapList = overlapList;
