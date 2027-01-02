import { ACCOUNT_STALE_DAYS } from "@/lib/account-retention";

/**
 * Simplified Chinese for the technical reference on the Transparency page, keyed by
 * its English text. Field names, types and sample values stay as they are stored.
 */
export const TRANSPARENCY_ZH: Record<string, string> = {
  // Field names and values written as words
  "Reminder schedule": "提醒安排",
  "Local time and recurrence": "本地时间和重复规则",
  "schedule metadata": "日程时间资料",
  "recurrence exceptions / end date": "重复日程的例外日期／结束日期",
  "reminder settings (plaintext for cron)": "提醒设置（未加密，供定时任务使用）",
  "sign-in message": "登录消息",
  "random string": "随机字符串",
  "hashed cookie token (expiry slides; the cookie value stays)":
    "Cookie 令牌的哈希值（有效期会顺延，Cookie 值不变）",
  "client metadata": "浏览器信息",
  "delivery record": "发送记录",
  "device cookie id": "设备 Cookie ID",
  "local date / counter": "本地日期／计数",
  "multi-day span bounds": "跨日日程的起止",
  "opaque account and Nudge IDs": "账户和习惯提醒的随机 ID",
  "title, hold, comments": "标题、预留金额、评论",
  "address you confirmed with a code; email goes out only while it matches":
    "你用验证码确认过的邮箱；只有与上面的邮箱一致时才会发送邮件",
  "hash of the code we emailed you; removed once used": "发给你的验证码的哈希值；使用后删除",
  // Collections
  "Wallet identity and notification preferences": "钱包身份和通知偏好",
  "Per-user UI state (selected month, guided-tour onboarding, navigation)":
    "每位用户的界面状态（所选月份、使用导览、页面导航）",
  "Wallets — income, starting balance, and budgets": "记账钱包：收入、期初余额和预算",
  "Expense / income category tree per user": "每位用户的收支分类",
  "Transactions (expense or income)": "收支记录（支出或收入）",
  "Calendar events and reminders": "日程和提醒",
  "Named task lists": "待办清单",
  "Recurring checklist routines for the Routine page, and the quests in Reflections":
    "习惯打卡页面的习惯，以及“自省”中的人生目标",
  "One row per routine and period, so a checkbox can be set again without creating a second row; points and streaks are worked out on your device from these rows":
    "每个习惯在每个周期只有一行，重复勾选不会产生第二行；积分和连续打卡由你的设备根据这些记录计算",
  "Repeating push reminders with a daily goal; the schedule and the notification text sit in the clear so the server can send one while Hushkeibo is closed":
    "带有每日目标的重复推送提醒；时间安排和通知文字未加密，这样 Hushkeibo 关闭时服务器仍能发送提醒",
  "Permanent Nudge check-in journal; removed with the Nudge or account":
    "永久保留的习惯提醒打卡记录；删除习惯提醒或账户时一并删除",
  "Future-expense planners (marriage, trips, loans, custom) with total budget, monthly save, and a pot of savings assigned via linked transactions; paying line items draws down that pot":
    "大额支出计划（婚礼、旅行、贷款、自定义），包括总预算、每月存入金额，以及通过关联记录分配的储蓄；支付项目时会从中扣除",
  "Tracked vehicles — car, EV, bike, or van": "车辆：汽车、电动车、摩托车或面包车",
  "Fuel fills or charging sessions for a vehicle": "车辆的加油或充电记录",
  "Foods, meal plans, workout templates, meals, water, workouts, weights, body measurements and the body profile; the type is encrypted, though a reminder shows that a record is a meal plan":
    "食物、饮食计划、训练模板、饮食、饮水、训练、体重、身体围度和身体资料；类型已加密，但开启提醒的记录会显示属于饮食计划",
  "Your choices about analytics and health data": "你对使用统计和健康数据的选择",
  "visit and speed statistics; nothing is sent until you turn them on":
    "访问和速度统计；在你开启之前不会发送任何数据",
  "One-time SIWE / sign-in challenges": "一次性 SIWE 登录验证",
  "Authenticated browser sessions": "已登录的浏览器会话",
  "Web Push endpoints — one row per browser; the row is the opt-in":
    "Web Push 端点：每个浏览器一行，有这一行即表示已同意",
  "Dedupes sent event reminders per occurrence and channel (email and push)":
    "避免同一次日程在同一渠道（邮件和推送）重复提醒",
  "Deduplicates budget alert emails (the browser decides when to send an alert)":
    "避免重复发送预算提醒邮件（由浏览器决定何时发送）",
  "Shared API rate-limit buckets across serverless instances":
    "各服务器实例共用的 API 请求次数限制",

  // Notes
  "SIWE login address only (unique); prefer a ledger-only key":
    "仅为 SIWE 登录地址（唯一）；建议使用记账专用的钱包",
  "Set only by the grant script; drives a cosmetic chip and gates nothing":
    "只由授予脚本设置；仅用于显示标记，不影响任何功能",
  [`Accounts inactive for over ${ACCOUNT_STALE_DAYS} days may be deleted`]: `超过 ${ACCOUNT_STALE_DAYS} 天未使用的账户可能会被删除`,
  "users._id hex (opaque)": "users._id 十六进制（不透明编号）",
  "pending | guided | explore": "pending（待选择）| guided（导览）| explore（自行探索）",
  "tour ids already shown": "已显示过的导览编号",
  "Terms version accepted; undefined means never accepted":
    "已接受的条款版本；undefined 表示从未接受",
  "Free accent color pick; undefined means default (indigo)":
    "自选的强调色；undefined 表示使用默认颜色",
  "Favorite pages (top of the Menu), in order; undefined means never customized":
    "常用页面（菜单顶部）的顺序；undefined 表示从未自定义",
  "Page order within each Menu group; undefined means never customized":
    "菜单各组内的页面顺序；undefined 表示从未自定义",
  "Page Hushkeibo opens on; undefined means first favorite on phones, Home elsewhere":
    "Hushkeibo 打开时显示的页面；undefined 表示手机上打开第一个常用页面，其他设备打开首页",
  "E2EE version": "端到端加密版本",
  "name, income, startingBalance, budgets, subcategoryBudgets":
    "名称、收入、期初余额、预算、子分类预算",
  "categories[] tree, incl. piggy target/deadline": "分类树，包括储蓄目标金额和目标日期",
  "random ObjectId (no timestamp)": "随机 ObjectId（不含时间）",
  "sub, amount, note": "子分类、金额、备注",
  "recurring series id, keyed to your account — not reproducible from the note/subcategory alone":
    "周期收支系列编号，与你的账户绑定；无法仅凭备注或子分类推算",
  "optional link to a schedule event (plaintext)": "可选的日程关联（明文）",
  "optional link to a Capitals plan when savings is assigned (plaintext)":
    "分配储蓄时可选的大额支出计划关联（明文）",
  "soft-delete for recurring cron": "供周期收支定时任务使用的软删除标记",
  "cron scan cursor for posting recurring rows — oldest/never-scanned first":
    "定时任务记录周期收支的扫描位置：最早或从未扫描的优先",
  "title, comments, customLabel/Glyph, budget hold fields":
    "标题、评论、自定义类型名称和图标、预留预算",
  "inclusive last day; end clock on timed spans": "包含当天的最后一天；有时间的日程则为结束时间",
  "email | push | both; where event reminders and budget alerts go":
    "email | push | both；日程提醒和预算提醒的发送方式",
  "legacy per-event field; delivery uses users.notifyEmail":
    "旧版的单项日程字段；现在使用 users.notifyEmail 发送",
  "readable copy for email/push while notify is on — deleted when notify is off":
    "开启提醒时供邮件和推送使用的可读副本；关闭提醒后删除",
  "optional link when a bill payment was logged": "记录账单付款时的可选关联",
  "cron scan cursor for reminder delivery — oldest/never-scanned first":
    "定时任务发送提醒的扫描位置：最早或从未扫描的优先",
  "when Reflections pushes are sent; undefined means these defaults":
    "“自省”推送的发送时间；未定义表示使用这些默认时间",
  "next Reflections push; null while no quest has one on":
    "下次“自省”推送的时间；没有人生目标开启推送时为 null",
  "a quest's words and when to send them; plaintext, only while its push is on":
    "人生目标的文字和发送时段；明文，仅在推送开启时保留",
  "name, icon, tasks[]": "名称、图标、待办事项",
  "title, notes, recurrence history, archive day and reminder preference":
    "名称、备注、重复方式记录、归档日期和提醒偏好",
  "The server uses active reminder timing and dispatch state to send a generic push.":
    "服务器会使用生效中的提醒时间和发送状态，发送不含内容的通用推送。",
  "which routine; plaintext so the row can be unique": "对应的习惯；明文，以确保每行唯一",
  "first day of the period: the day, the Monday of a week or two, or the 1st of a month; plaintext":
    "周期的第一天：当天、一周或两周的星期一，或每月 1 日；明文",
  "done or not, and when": "是否完成，以及完成时间",
  "Lets the server skip a completed occurrence. The reminder poll clears flags 33 days after the period starts.":
    "让服务器跳过已完成的提醒。周期开始 33 天后，提醒检查会清除标记。",
  "title, description, goal, unit, step, daily totals and today's count":
    "名称、说明、目标、单位、每次增加的数量、每日总数和今天的次数",
  "on or off, how often, and the hours it may notify; plaintext":
    "是否开启、提醒频率和可提醒的时段；明文",
  "set reminder times that replace the interval, so the server knows when to send; plaintext":
    "指定的提醒时间，用来代替固定间隔，让服务器知道何时发送；明文",
  "next send time; null while off; plaintext": "下次发送时间；关闭时为 null；明文",
  "counter used to order check-in changes": "用于排列打卡更改先后的计数器",
  "the notification text: title, goal and description; plaintext, only while on":
    "通知文字：名称、目标和说明；明文，仅在开启时保留",
  "the day the goal was reached; plaintext": "完成目标的日期；明文",
  "ownership and linkage; plaintext": "所属账户和关联；明文",
  "original check-in day and a sort counter; plaintext for ordered history, no clock time":
    "打卡日期和排序计数器；明文，用于排列记录，不含具体时间",
  "exact time, intended adjustment, applied adjustment, resulting count, goal and unit snapshots; padded to hide length":
    "准确时间、预期调整、实际调整、调整后的次数、当时的目标和单位；已填充以隐藏长度",
  "legacy readable timestamp on pre-migration rows": "迁移前旧记录中的可读时间",
  "name, templateId, glyph, targetDate, initialBudget, items[]":
    "名称、模板编号、图标、目标日期、总预算、项目",
  "name, model, plate, glyph, odometerStart, tankCapacity, notes, services[]":
    "名称、型号、车牌、图标、起始里程、油箱或电池容量、备注、保养记录",
  "true when the tank/battery was not filled to full": "未加满油或充满电时为 true",
  "optional link once Log to ledger runs": "记入收支后的可选关联",
  "price, quantity, odometer, station": "价格、数量、里程、油站或充电站",
  "opaque users._id": "不透明的 users._id",
  "legacy sessions keyed by address only until backfill": "补齐数据前，仅以地址识别的旧会话",
  "grace window for sessions rotated before renewal stopped changing the cookie":
    "供旧版会话轮换使用的宽限期；现在续期不再更换 cookie",
  "scopes same-device sign-in so a different browser on this phone is left alone":
    "限定同一设备的登录范围，不影响这台手机上的其他浏览器",
  "unique; FCM, Mozilla, or Apple push host": "唯一；FCM、Mozilla 或 Apple 的推送主机",
  "required verbatim to encrypt each push payload": "加密每次推送内容所需的原始密钥",
  "one row per reminder kind — the chosen lead, the always-on at-event send, and multi-day ongoing sends are logged separately":
    "每种提醒一行：所选的提前提醒、日程开始时的提醒，以及多日日程进行中的提醒分别记录",
  "account notify address at send time": "发送时的账户通知邮箱",
  "absent on pre-push rows (email-only)": "加入推送前的旧记录（仅邮件）没有此字段",
  "TTL index (~400 days)": "自动过期（约 400 天）",
  "legacy ownership key; unset after backfill": "旧版所属账户字段；补齐数据后清除",
  "TTL index (~400 days) on sentAt": "按 sentAt 自动过期（约 400 天）",
  "prefix + client key": "前缀 + 客户端标识",
  "TTL index expires the bucket": "到期后自动清除",

  "date of a meal, workout, weight, set of body measurements or water amount; plaintext, absent on everything else":
    "饮食、训练、体重、身体围度或饮水的日期；明文，其他记录没有此字段",
  "record type, names, nutrients, exercises, weight, measurements, body levels; padded in 256-byte steps":
    "记录类型、名称、营养素、动作、体重、身体围度、身体营养状况；按 256 字节填充",
  "that it is for meals, and when; plaintext, only while the reminder is on":
    "饮食或训练，以及提醒时间；明文，仅在提醒开启时保留",
  "next send time; plaintext, only while the reminder is on":
    "下次发送时间；明文，仅在提醒开启时保留",
  "which of that day's reminders are already logged, so they are not sent; cleared after two UTC calendar days":
    "当天哪些提醒已有记录，因此不再发送；超过两个 UTC 日后清除",
  "cut to the day, no clock time": "只保留日期，不含具体时间",
  "food lookups you ask for": "你主动进行的食物查询",
  "search text or barcode only": "仅搜索内容或条码",
  "the health data notice you agreed to, and when": "你同意的健康数据说明版本和时间",
  "when you withdrew; kept as proof of your choice": "撤回同意的时间；保留作为你的选择的凭证",

  // Diagrams
  "enc + payload · quest push text in the clear": "enc + payload · 人生目标推送文字未加密",
  "enc + payload · day and reminder times in the clear": "enc + payload · 日期和提醒时间未加密",
  "Browser client": "浏览器",
  "React UI": "React 界面",
  "menu · search": "菜单 · 搜索",
  "In-memory ledger key": "内存中的账本密钥",
  "from wallet signature": "由钱包签名生成",
  "Browser storage": "浏览器存储",
  "device settings and local data": "设备设置和本地数据",
  "enc + payload · timing and push text in the clear": "enc + payload · 时间和推送文字未加密",
  "infra-scoped, not user-owned": "属于基础设施，不属于用户",
  "optional link": "可选关联",
  "session cookie": "会话 cookie",
  "Private Details": "私密内容",
  "Amounts, Notes, And Wallet Names": "金额、备注和钱包名称",
  "Readable Details": "可读信息",
  "Dates, Types, And Reminder Settings": "日期、类型和提醒设置",
  "AES-256-GCM encrypt": "AES-256-GCM 加密",
  "with ledger key": "使用账本密钥",
  "Mongo Document": "Mongo 文档",
  "Encrypted Payload And Readable Fields": "加密内容和可读字段",
  "Fetch document": "读取文档",
  "AES-256-GCM decrypt": "AES-256-GCM 解密",
  "in browser": "在浏览器中",
  "UI sees plaintext": "界面显示明文",
  "E2EE fields stay ciphertext on server": "加密字段在服务器上仍是密文",
  Browser: "浏览器",
  "unlock · encrypt · PWA cache": "解锁 · 加密 · PWA 缓存",
  "host SPA + API": "托管应用和 API",
  "ciphertext + metadata": "密文和元数据",
  "HTTP poll every ~15 min": "约每 15 分钟检查一次",
  "reminder / alert email": "提醒邮件",
  "Web Push delivery": "发送 Web Push",
  "HTTPS session": "HTTPS 会话",
  "read/write docs": "读写文档",
  "send email": "发送邮件",
  "send push": "发送推送",
};
