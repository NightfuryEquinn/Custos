/**
 * Simplified Chinese copy for the public site. `text` fills the `data-i18n` keys in the English
 * pages and may hold inline HTML; `structured` covers search-engine data that never appears on the
 * page, keyed by its English sentence. scripts/build-website.ts fails when anything is missing.
 */
const LICENSE = "https://github.com/NightfuryEquinn/Hushkeibo/blob/develop/LICENSE";

export const ZH: { text: Record<string, string>; structured: Record<string, string> } = {
  text: {
    // Every page
    open: "打开 Hushkeibo",
    skip: "跳到主要内容",
    language: "语言",
    "theme.dark": "切换到深色模式",
    "theme.light": "切换到浅色模式",
    "music.label": "背景音乐",
    "music.play": "开启音乐",
    "music.pause": "暂停音乐",
    "music.volume": "音乐音量",
    "scene.play": "开启动画",
    "scene.pause": "暂停动画",
    menu: "菜单",
    "menu.title": "了解 Hushkeibo",
    "menu.close": "关闭",
    "menu.home": "首页",
    "menu.money": "财务",
    "menu.time": "时间",
    "menu.savings": "储蓄",
    "menu.tools": "日常工具",
    "menu.health": "健康",
    "menu.privacy": "隐私",
    "menu.questions": "常见问题",
    "menu.more": "更多",
    "menu.offers": "支持 Hushkeibo",
    "menu.services": "商业服务与自托管",
    "menu.source": "源代码与许可",
    "menu.terms": "条款与条件",
    "menu.policy": "隐私政策",
    "footer.label": "页脚",
    "footer.legal": `&copy; 2026 Yip Zi Xian。Hushkeibo v11.7.0 在官方托管站点免费使用。源代码依据 <a href="${LICENSE}">Hushkeibo Proprietary License</a> 公开，以示透明。授权咨询：<a href="mailto:xianzyip8@gmail.com">xianzyip8@gmail.com</a>。`,
    "footer.disclaimer":
      "本网站免费向公众开放。背景音乐使用 Suno 制作，仅供非商业欣赏，不出售、不授权，也不属于任何付费服务。",
    "og.alt": "静水之上的水墨山景，旁边写着：少一点纷扰，多一点生活。",
    sample: "图中为示例数据。",

    // Homepage
    "home.title": "Hushkeibo：私密的记账、预算与习惯打卡应用",
    "home.description":
      "在一个私密的应用里管理收支、预算、账单、待办事项和习惯。记录会在你的设备上加密。免费使用，支持离线，无需邮箱或密码。",
    "home.social":
      "把收支、日程和习惯放在一个安静的地方。提供英文和简体中文，在官方托管站点免费使用。",
    "hero.heading":
      '<span data-animate="fade-up" data-animate-on="load">少一点纷扰，</span><span data-animate="fade-up" data-animate-on="load">多一点生活。</span>',
    "hero.lead": "一本私人手账，记下你的收支、日程和习惯。",
    "philosophy.heading": "给生活留一点空间，也给在意的事留一点余地。",
    "philosophy.text":
      "Hushkeibo 把收支、日程和习惯放在同一个安静的地方。打开时先看今天，其余的等你需要时再看。",
    "philosophy.free": "在官方托管站点，所有功能都免费。打赏完全自愿，也不会解锁任何功能。",
    "money.heading": "看清每一笔钱花在哪里。",
    "money.text": "记下每一笔支出和收入，看看这个月还剩多少可用。",
    "money.alt.home":
      "Hushkeibo 首页，使用示例数据：本月还剩 RM 5,063.71，并显示等级和最近的收支记录。",
    "money.alt.budgets":
      "预算页面，使用示例数据：先列出总预算、支出、存入和预留金额，再列出各分类。",
    "money.wallets": "记账钱包",
    "money.wallets.text": "分开管理多个记账钱包，每个都有自己的货币。Hushkeibo 支持 29 种货币。",
    "money.budgets": "预算",
    "money.budgets.text": "为分类设定上限，随时看到已支出、已预留和还可用的金额。",
    "money.insights": "财务分析",
    "money.insights.text": "比较每个月的收支，找出花费最多的习惯。",
    "time.heading": "把时间留给重要的事。",
    "time.text": "账单、预约和计划都放在同一个日历里。账单到期前先预留预算，付款时再关联那笔支出。",
    "time.alt.schedule":
      "日程页面，使用示例数据：月历上有预约、已预留预算的电费，以及一个外出的周末。",
    "time.alt.daily": "定期打卡页面，使用示例数据：今天的两项习惯已完成一项。",
    "time.tasks": "待办事项",
    "time.tasks.text": "本周一张清单，买菜一张清单，需要多少就建多少。",
    "time.routines": "习惯",
    "time.routines.text": "为每天、每周和每月的习惯打卡，看看连续打卡天数，也能回顾过去几周。",
    "time.reminders": "提醒",
    "time.reminders.text": "日程提醒可以用邮件或推送发送，定期打卡和习惯提醒可以用推送发送。",
    "savings.heading": "一点点积累，离目标更近。",
    "savings.text": "设定储蓄目标，有余力时就存入一点，看看进度是否跟得上。",
    "savings.plans":
      "准备旅行、买车或婚礼时，把每项费用列进计划，Hushkeibo 会算出每个月需要存多少。",
    "savings.alt.goal": "储蓄页面，使用示例数据：目标 RM 12,000.00，已存 RM 3,500.00。",
    "savings.alt.plan":
      "大额支出页面，使用示例数据：一趟预算 RM 9,500.00 的旅行，每月需存入 RM 1,290.00。",
    "tools.heading": "日常实用工具。",
    "tools.vehicles": "车辆记录",
    "tools.vehicles.text": "记录加油或充电，看看每辆车的使用成本。",
    "tools.calculator": "预算计算器",
    "tools.calculator.text":
      "估算雇员公积金（EPF）、社会保险（SOCSO）、就业保险（EIS）和每月预扣税（PCB）等扣款，再把剩余金额分配到各项预算。",
    "tools.search": "搜索",
    "tools.search.text":
      "找回几个月前的一笔付款、一项待办或一条备注。搜索只在你的设备上进行；离线时，可搜索已下载的记录。",
    "tools.alt.vehicle": "车辆管理页面，使用示例数据：一辆车的全年费用和油耗。",
    "tools.alt.calculator":
      "预算计算器页面，使用示例数据：税前金额 RM 6,800，以及马来西亚常见扣款。",
    "health.heading": "好好吃饭，好好活动。",
    "health.text":
      "记录饮食，查看当天的热量和营养素。对照每日目标记录饮水量，需要时还可开启提醒。把喜欢的一天存为饮食计划，看看是否符合你身体需要多一些或少一些的营养。",
    "health.exercise":
      "记录一次健身、跑步或拉伸，并估算消耗的热量。填写速度、配速或坡度，估算会更准确。“进展”会显示饮食、训练和体重在任意日期范围内的变化。进行力量训练的人可以改看腰高比、体脂率和肌肉指数，代替 BMI。",
    "health.note":
      "此功能由你自愿启用，启用前保持关闭，仅供年满 18 岁的成年人使用。所有数字均为估算，仅供日常健康参考，不构成医疗建议。",
    "health.alt.meals":
      "饮食记录页面，使用示例数据：今天的营养素，以及 4 周内每天摄入热量的图表，旁边的按钮可更改日期。",
    "health.alt.exercise":
      "运动记录页面，使用示例数据：今天估计消耗 235.45 千卡，距离 2.50 公里，并以图表显示 4 周，旁边的按钮可更改日期。",
    "privacy.heading": "你的生活，由你掌握。",
    "privacy.text": "你用自己保管的密钥登录。Hushkeibo 没有密钥副本，也无法重设。",
    "privacy.encrypted": "哪些内容会加密",
    "privacy.encrypted.text":
      "你的设备会先加密收支金额和备注、记账钱包名称、待办事项、饮食、饮水、训练和身体资料，再发送出去。加密功能推出前的旧记录可能仍有可读字段。",
    "privacy.visible": "Hushkeibo 能看到什么",
    "privacy.visible.text":
      "你的登录地址，以及你填写的通知邮箱；记录日期、收支类型，以及日程何时重复。如果你启用“饮食记录”和“运动记录”，还包括这些记录的数量、大小和日期。数据库托管在新加坡。你可以随时在应用中删除账户及其中所有内容。超过 90 天未使用的账户及其数据可能会被删除。",
    "privacy.reminders": "提醒会提供哪些内容",
    "privacy.reminders.text":
      "提醒需要可读文字才能送达，例如日程标题，习惯提醒的标题、目标和说明，或“自省”中人生目标的文字。关闭提醒后，这份副本会被删除。定期打卡的提醒不会提及任何内容，但服务器可读取其日期和时间，以及是否已完成。预算提醒邮件会包含分类名称和总额。",
    "privacy.offline": "离线时能做什么",
    "privacy.offline.text":
      "记录下载完成后，可以继续添加收支、待办事项和日程。重新联网并打开 Hushkeibo 后，更改会自动同步。提醒、记账钱包管理和编辑整组周期记录需要联网。",
    "privacy.more": "应用内的“数据与隐私”页面列出了每一个存储字段。",
    "faq.heading": "常见问题",
    "faq.start": "怎样开始使用？",
    "faq.start.text":
      "打开 Hushkeibo，创建新身份或用助记词恢复。请妥善保管助记词，为这台设备设定加密口令，然后设置记账钱包。登录不需要邮箱地址。",
    "faq.offline": "离线时可以使用哪些功能？",
    "faq.offline.text":
      "应用和记录下载完成后，可以离线记录日常支出、待办事项和日程，编辑预算，以及使用支持离线的储蓄和车辆功能。断网前，请确认显示“可离线使用”。未下载的历史记录和依赖服务器的操作需要联网。",
    "faq.free": "是免费的吗？",
    "faq.free.text":
      "在官方托管站点，所有功能都免费。打赏完全自愿，不会限制任何功能。源代码依据 Hushkeibo Proprietary License 公开，以示透明；自托管或更换品牌需要签订书面商业协议。",
    "faq.key": "你们能找回我的密钥吗？",
    "faq.key.text":
      "不能。要在另一台设备上恢复身份，只能使用助记词，Hushkeibo 无法重设。请把助记词和加密备份存放在安全的地方。",
    "closing.heading": "给重要的事多留一点空间。",

    // Support
    "offers.title": "打赏支持 Hushkeibo | Hushkeibo",
    "offers.description":
      "通过 Ko-fi 或 GitHub Sponsors 一次性或每月打赏，支持免费又私密的记账与习惯打卡应用 Hushkeibo。打赏不会解锁任何功能。",
    "offers.heading": "支持 Hushkeibo",
    "offers.lead":
      "在官方托管站点，所有功能都免费。打赏完全自愿，不会解锁任何功能，只用来支付托管费用。",
    "offers.tips": "打赏支持",
    "offers.tips.text": "一次性或定期打赏都可以，随你心意。",
    "offers.kofi": "Ko-fi",
    "offers.kofi.text": "可一次性或每月打赏，无需注册账户。",
    "offers.kofi.link": "在 Ko-fi 打赏",
    "offers.github": "GitHub Sponsors",
    "offers.github.text": "直接在 GitHub 上赞助这个项目。",
    "offers.github.link": "在 GitHub 赞助",
    "offers.services":
      '需要付费的自托管、私有部署或定制隐私服务？请看<a href="services.html">商业服务与自托管</a>。',

    // Commercial & self-hosting
    "services.title": "自托管与私有部署 | Hushkeibo",
    "services.description":
      "为团队提供 Hushkeibo 付费服务：自托管设置、私有部署、端到端加密工作坊和定制隐私服务，并列明起步价格。",
    "services.heading": "商业服务与自托管",
    "services.lead":
      "在官方托管站点，所有功能都免费。自托管、更换品牌和提供竞争服务，都需要签订书面商业协议。以下价格为起步费用，不是按小时计费；开始工作前，会先通过邮件确认范围和价格。",
    "services.discuss": "洽谈你的项目",
    "services.list": "服务项目",
    "services.setup": "自托管设置",
    "services.setup.text":
      "协助你搭建自己的 Hushkeibo：使用 Vercel 或自行管理的主机、MongoDB Atlas、通知与提醒的定时任务、环境变量，并向你的团队交付可用的部署清单。",
    "services.setup.price": "$800 起",
    "services.private": "私有部署",
    "services.private.text":
      "在你自己的域名和基础设施上独立部署，加密方式不变。运营方同样看不到明文账本数据。",
    "services.private.price": "$2,500 起",
    "services.workshop": "端到端加密与钱包登录工作坊",
    "services.workshop.text":
      "用半天时间讲解客户端加密方式、钱包签名登录，以及哪些内容为定时任务和查询保留明文。适合正在开发类似产品、想先权衡取舍的团队。",
    "services.workshop.price": "$1,200 起",
    "services.custom": "定制隐私服务",
    "services.custom.text":
      "针对特定的合规或产品需求，调整加密边界、数据模型或保留规则。简短沟通范围后报价。",
    "services.custom.price": "另行报价",
    "services.contact": "聊聊你的需求",
    "services.contact.text": "欢迎来信咨询自托管、私有部署或定制项目。",
  },
  structured: {
    "Hushkeibo brings spending, budgets, savings, schedules, tasks and routines together. Search across wallets and saved history, with financial content encrypted on your device.":
      "Hushkeibo 把收支、预算、储蓄、日程、待办事项和习惯放在一起。可搜索所有记账钱包和已保存的历史记录，财务内容在你的设备上加密。",
    "Personal budgeting and expense tracking": "个人预算与记账",
    "Web browser, Android, iOS": "网页浏览器、Android、iOS",
    "Requires a modern browser with WebCrypto support": "需要支持 WebCrypto 的现代浏览器",
    "End-to-end encrypted ledger with AES-256-GCM in the browser, ciphertext on the server":
      "端到端加密账本：在浏览器中使用 AES-256-GCM 加密，服务器只保存密文",
    "Web3 wallet sign-in with no email address or password": "使用 Web3 钱包登录，无需邮箱或密码",
    "Multiple wallets across 29 currencies": "支持 29 种货币的多个记账钱包",
    "Budget calculator with subcategory allocations and custom categories":
      "支持子分类分配和自定义分类的预算计算器",
    "Routines from daily to monthly, with streaks and expandable activity history":
      "定期打卡，从每天到每月，附连续打卡和可展开的打卡记录",
    "Nudges with habit blooms, daily totals and optional push reminders":
      "习惯提醒，附习惯之花、每日合计和可选的推送提醒",
    "Reflections: personal quests with morning and night push reminders, and a life level built from daily activity":
      "自省：写下自己的人生目标，早晨和夜晚推送提醒，并根据日常活动累积等级",
    "Meal and water log with calories, macros, micronutrients, BMI and reusable meal plans":
      "饮食和饮水记录，包括热量、三大营养素、微量营养素、BMI 和可重复使用的饮食计划",
    "Waist to height, body fat and muscle estimates in place of BMI for people who lift weights":
      "为力量训练者提供腰高比、体脂率和肌肉指数估算，代替 BMI",
    "Exercise log for strength, dynamic and aerobic sessions with pace, incline, distance and estimated calories burned":
      "运动记录，支持力量、动态和有氧训练，可填写配速和坡度，并计算距离和估算消耗的热量",
    "Progress page comparing meals, exercise and weight over any dates you choose":
      "进展页面，比较任意日期范围内的饮食、运动和体重",
    "On-device global search across wallets, records, pages and settings":
      "在设备上搜索所有记账钱包、记录、页面和设置",
    "Recurring transactions and recurring scheduled events": "周期收支和重复日程",
    "Calendar and agenda views with budget holds for upcoming bills":
      "日历和日程列表，可为即将到期的账单预留预算",
    "Email and Web Push reminders with per-event lead times":
      "邮件和网页推送提醒，可为每项日程设定提前时间",
    "Savings goals and plans for big expenses": "储蓄目标和大额支出计划",
    "Spending, saving, transaction, and fuel insights": "支出、储蓄、收支和油耗分析",
    "Vehicles with fuel and charging cost tracking": "车辆管理，记录加油和充电费用",
    "Budget alerts and multiple named to-do lists": "预算提醒和多张待办清单",
    "Encrypted backup, CSV export and import": "加密备份，以及 CSV 导出和导入",
    "Installable PWA with an offline write queue": "可安装的 PWA，离线更改会排队等待同步",
    "Light and dark themes, keyboard navigation and reduced-motion support":
      "浅色与深色主题、键盘操作，并支持减少动态效果",
    "English and Simplified Chinese": "英文和简体中文",
  },
};
