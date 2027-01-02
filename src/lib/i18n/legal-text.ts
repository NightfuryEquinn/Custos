import { ACCOUNT_STALE_DAYS } from "@/lib/account-retention";
import type { Locale } from "@/lib/i18n/locale";

/**
 * The Terms and the Privacy Policy. The app shows them in a dialog and scripts/build-website.ts
 * publishes the same text on the website, so there is one copy to keep right. `<a>` marks an
 * email address. Bump TERMS_VERSION in @/lib/legal when the meaning of either language changes.
 */
type LegalDoc = {
  title: string;
  /** Search result description on the website. */
  description: string;
  lead: string;
  sections: readonly (readonly [heading: string, body: string])[];
};

export const LEGAL_EMAIL = "xianzyip8@gmail.com";
const MAIL = `<a>${LEGAL_EMAIL}</a>`;

/** Published figures behind Meals, Saved Foods, Exercise and Progress; also shown in the Copyright dialog. */
export const HEALTH_SOURCES: Record<Locale, string> = {
  en: "Activity values: 2024 Adult Compendium of Physical Activities (Herrmann et al., pacompendium.com). Walking and running with a speed: American College of Sports Medicine equations. Rowing pace to power: Concept2. Daily calories: Estimated Energy Requirement, Dietary Reference Intakes for Energy (2023), US National Academies. Nutrient and water targets: Dietary Reference Intakes, US National Academies. Calorie deficit and lowest targets: AHA/ACC/TOS guideline (2013). Sodium, sugar, and saturated fat limits: World Health Organization. BMI cut-offs for Asian adults: WHO Expert Consultation (2004). Waist to height: NICE guideline NG246. Body fat from a tape measure: Hodgdon and Beckett, US Naval Health Research Center (1984), and Siri (1961). Food data: Open Food Facts, under the Open Database License. These sources do not endorse Hushkeibo.",
  "zh-Hans":
    "活动数值：2024 Adult Compendium of Physical Activities（Herrmann 等，pacompendium.com）。填写速度的步行和跑步：美国运动医学会公式。划船配速换算功率：Concept2。每日热量：美国国家科学院 Dietary Reference Intakes for Energy（2023）的估计能量需要量。营养素和饮水目标：美国国家科学院 Dietary Reference Intakes。热量缺口和最低目标：AHA/ACC/TOS 指南（2013）。钠、糖和饱和脂肪上限：世界卫生组织。亚洲成人 BMI 标准：世界卫生组织专家咨询会（2004）。腰高比：英国 NICE 指南 NG246。卷尺估算体脂率：Hodgdon 与 Beckett，美国海军健康研究中心（1984），以及 Siri（1961）。食物数据：Open Food Facts，依据 Open Database License 提供。以上来源并未为 Hushkeibo 背书。",
};

export const TERMS: Record<Locale, LegalDoc> = {
  en: {
    title: "Terms & Conditions",
    description:
      "The terms for using Hushkeibo: who can use it, your recovery phrase, financial, crypto and health disclaimers, liability, and Malaysian governing law.",
    lead: "These terms are an agreement between you and Yip Zi Xian, who runs Hushkeibo from Malaysia (“we”). By using Hushkeibo you agree to them. If you do not agree, please do not use it.",
    sections: [
      [
        "The Service",
        "Hushkeibo is a private app for expenses, schedules, tasks and routines and, if you turn them on, meals and exercise. The official hosted app is free to use with every feature.",
      ],
      [
        "Who Can Use It",
        "You must be 18 or older, or have permission from a parent or guardian who accepts these terms for you. Meals, Saved Foods, Exercise and Progress are only for adults aged 18 and over.",
      ],
      [
        "Your Identity and Recovery Phrase",
        "You sign in with a Web3 wallet identity, not an email or password. Keep your wallet keys, recovery phrase and device passphrase safe, and never share them. We never have them, so we cannot reset them or recover your ledger if you lose them. Anyone who has your recovery phrase can open your ledger. We suggest creating an identity only for Hushkeibo instead of connecting a wallet that holds funds, so your sign-in address is harder to link to your activity on a blockchain.",
      ],
      [
        "Your Data",
        "What you enter stays yours. The Privacy Policy explains what is encrypted, what our server can read, who handles it for us and how to delete it. Keep your own backups: download an encrypted backup or CSV copies from Account → Exports & imports. An encrypted backup opens only with the identity that made it. CSV files are not encrypted, so keep them somewhere safe.",
      ],
      [
        "Not Financial Advice",
        "Hushkeibo is a record-keeping tool. It is not a bank, a financial adviser or an accounting service, and it cannot move your money. Budgets, insights, forecasts, tax and salary calculations, and converted amounts are estimates based on what you enter and on third-party exchange rates, which can be late or wrong. Nothing in Hushkeibo is financial, investment, tax, accounting or legal advice. Check important figures yourself and ask a qualified professional before you act on them.",
      ],
      [
        "Crypto Wallets",
        "Hushkeibo uses a Web3 wallet only to sign messages: one to sign you in and one to make your encryption key. It never asks you to approve a transaction, never holds crypto, and never sees your balance. Reject any request that asks for a payment or a token approval in our name. Do not send crypto to an identity created in Hushkeibo. We do not recommend any coin, token or wallet.",
      ],
      [
        "Health Disclaimer",
        "Hushkeibo is for general wellness. It is not a medical device and does not diagnose, treat, prevent, or monitor any condition. Calories, nutrients, BMI, body fat, muscle figures, targets, and calories burned are estimates based on what you type, so check your own food labels. See a doctor or dietitian before changing your diet or training, especially if you are pregnant or breastfeeding, unwell, taking medication, or have had an eating disorder. Stop exercising and get help if you feel chest pain, dizziness, or an injury. Meals, Saved Foods, Exercise and Progress stay off until you agree to a separate notice about your health data.",
      ],
      [
        "Reminders",
        "Email and push reminders depend on your settings, your device and outside services. They can be late, repeated or missed. Never rely on them for medicine, treatment, bill deadlines or anything where a missed reminder could cause harm.",
      ],
      [
        "Acceptable Use",
        "Use Hushkeibo only for lawful purposes. Do not disrupt it, overload it, get around its security, or try to open another person’s account. If you find a security problem, please tell us privately by email first.",
      ],
      [
        "Tips and Paid Services",
        "Tips are voluntary, unlock nothing, and are not payment for a service. Ko-fi and GitHub handle them under their own terms, including any refund. Paid work such as self-hosting setup is covered by its own written agreement, not by these terms.",
      ],
      [
        "Software License",
        "The Hushkeibo source code is public so people can inspect it, but it is not open source. It is licensed under the Hushkeibo Proprietary License. Using the official hosted app does not give you the right to copy, modify, redistribute, self-host or rebrand it, or to offer it as a competing product or hosted service. That needs a written commercial agreement with us.",
      ],
      ["Third-Party Sources", HEALTH_SOURCES.en],
      [
        "Changes and Availability",
        "We provide Hushkeibo as it is and as available, without promising that it will always work, be free of errors or keep every feature. We may change, pause or end any part of it. If we plan to close Hushkeibo for good, we will aim to say so in the app first, so you have time to export your data.",
      ],
      [
        "Ending Your Use",
        `You can stop at any time and delete your account under Account → Data & privacy. Deleting cannot be undone. We may limit or close an account that breaks these terms, puts Hushkeibo or other people at risk, or must be closed by law. Accounts inactive for over ${ACCOUNT_STALE_DAYS} days may be deleted with their data.`,
      ],
      [
        "Limits of Our Responsibility",
        "As far as the law allows, we are not responsible for indirect losses, lost profits, lost data, lost keys or recovery phrases, late or missed reminders, failures of outside services, or decisions you make using figures in Hushkeibo. Nothing in these terms removes a right or limits a liability that the law does not allow us to remove or limit, including your rights under Malaysia’s Consumer Protection Act 1999.",
      ],
      [
        "Governing Law",
        "The laws of Malaysia govern these terms, and disputes go to the courts of Malaysia. If you live elsewhere, you keep any consumer protection your own law says cannot be taken away. Please email us first; most problems can be solved that way.",
      ],
      [
        "Changes to These Terms",
        "When these terms change in a way that matters, we update the date above and Hushkeibo asks you to accept the new version before you continue. If you do not accept, you can stop using Hushkeibo and ask us to delete your account. If one part of these terms cannot be enforced, the rest still applies. If the English and Chinese versions differ, the English version applies.",
      ],
      ["Contact", `Yip Zi Xian, ${MAIL}.`],
    ],
  },
  "zh-Hans": {
    title: "条款与条件",
    description:
      "使用 Hushkeibo 的条款：谁可以使用、助记词的保管、财务、加密货币与健康免责声明、责任范围，以及适用的马来西亚法律。",
    lead: "这些条款是你与 Yip Zi Xian（“我们”）之间的协议。Yip Zi Xian 在马来西亚运营 Hushkeibo。使用 Hushkeibo 即表示你同意这些条款。如不同意，请不要使用。",
    sections: [
      [
        "服务内容",
        "Hushkeibo 是私密的应用，用于记录收支、安排日程、管理待办事项和养成日常习惯；如果你启用，也可以记录饮食和运动。官方托管的应用可免费使用全部功能。",
      ],
      [
        "谁可以使用",
        "你必须年满 18 岁，或已获得父母或监护人的许可，并由他们代你接受这些条款。“饮食记录”“食物库”“运动记录”和“进展”仅供年满 18 岁的成年人使用。",
      ],
      [
        "你的身份和助记词",
        "你使用 Web3 钱包身份登录，而不是邮箱或密码。请妥善保管钱包密钥、助记词和设备加密口令，切勿与他人分享。我们从未持有这些信息，因此如果你遗失，我们无法重置，也无法找回你的账本。任何人取得你的助记词，都能打开你的账本。建议创建一个只用于 Hushkeibo 的身份，而不要连接存有资金的钱包，这样登录地址就更难与你的链上活动关联。",
      ],
      [
        "你的数据",
        "你输入的内容归你所有。隐私政策说明哪些内容会加密、服务器能读取什么、谁代我们处理数据，以及如何删除。请自行保留备份：你可以在“账户 → 导出与导入”下载加密备份或 CSV 副本。加密备份只能用创建它的身份打开。CSV 文件没有加密，请妥善保管。",
      ],
      [
        "并非财务建议",
        "Hushkeibo 是记录工具，不是银行、财务顾问或会计服务，也无法转移你的资金。预算、分析、预测、税务和薪资计算以及换算金额，都是根据你输入的内容和第三方汇率得出的估算，汇率可能延迟或有误。Hushkeibo 中的任何内容都不构成财务、投资、税务、会计或法律建议。重要数字请自行核对，并在采取行动前咨询合格的专业人士。",
      ],
      [
        "加密货币钱包",
        "Hushkeibo 只会使用 Web3 钱包签署消息：一次用于登录，一次用于生成你的加密密钥。它绝不会要求你批准交易，不会持有加密货币，也看不到你的余额。如有人以我们的名义要求付款或代币授权，请拒绝。请勿将加密货币发送到在 Hushkeibo 创建的身份。我们不推荐任何币种、代币或钱包。",
      ],
      [
        "健康免责声明",
        "Hushkeibo 仅供日常健康参考，并非医疗器械，也不用于诊断、治疗、预防或监测任何疾病。热量、营养素、BMI、体脂率、肌肉指数、目标和运动消耗均根据你输入的内容估算，请自行核对食品标签。改变饮食或训练前，请先咨询医生或营养师，尤其是怀孕或哺乳期间、身体不适、正在服药或曾患进食障碍的人士。如感到胸痛、头晕或受伤，请立即停止运动并寻求帮助。在你同意单独的健康数据说明之前，“饮食记录”“食物库”“运动记录”和“进展”会保持关闭。",
      ],
      [
        "提醒",
        "邮件提醒和推送提醒取决于你的设置、设备和外部服务，可能延迟、重复或未送达。切勿依赖提醒来服药、接受治疗、按期缴费，或处理任何一旦漏掉提醒就可能造成损害的事。",
      ],
      [
        "使用规范",
        "请仅将 Hushkeibo 用于合法用途。不得干扰服务、使其超载、规避安全措施，或试图打开他人的账户。如发现安全问题，请先通过邮件私下告知我们。",
      ],
      [
        "打赏与付费服务",
        "打赏完全自愿，不会解锁任何功能，也不是服务费用。打赏由 Ko-fi 和 GitHub 按其各自的条款处理，包括退款。自托管设置等付费工作适用单独的书面协议，不适用这些条款。",
      ],
      [
        "软件许可",
        "Hushkeibo 的源代码公开，供人查阅，但并非开源软件。源代码依据 Hushkeibo Proprietary License 授权。使用官方托管的应用，并不表示你有权复制、修改、再分发、自行托管或更换品牌，也无权将其作为竞争产品或托管服务提供。如有需要，须与我们签订书面商业协议。",
      ],
      ["第三方资料来源", HEALTH_SOURCES["zh-Hans"]],
      [
        "变更与可用性",
        "Hushkeibo 按现状和现有条件提供，我们不保证它始终正常运作、毫无错误或保留所有功能。我们可能会更改、暂停或终止任何部分。如果我们计划永久关闭 Hushkeibo，会尽量先在应用中通知，让你有时间导出数据。",
      ],
      [
        "停止使用",
        `你可以随时停止使用，并在“账户 → 隐私设置”删除账户。删除后无法撤销。如果账户违反这些条款、危及 Hushkeibo 或他人，或依法必须关闭，我们可能会限制或关闭该账户。超过 ${ACCOUNT_STALE_DAYS} 天未使用的账户及其数据可能会被删除。`,
      ],
      [
        "我们的责任范围",
        "在法律允许的范围内，对于间接损失、利润损失、数据丢失、密钥或助记词遗失、提醒延迟或未送达、外部服务故障，或你根据 Hushkeibo 中的数字所作的决定，我们概不负责。凡法律不允许排除的权利或不允许限制的责任，均不受这些条款影响，包括你在马来西亚《1999 年消费者保护法》下的权利。",
      ],
      [
        "适用法律",
        "这些条款受马来西亚法律管辖，争议由马来西亚法院处理。如果你居住在其他地方，你仍享有当地法律规定不得剥夺的消费者保障。请先发邮件与我们联系，大多数问题都可以这样解决。",
      ],
      [
        "条款变更",
        "条款有重要变更时，我们会更新上方的日期，Hushkeibo 也会请你接受新版本后再继续使用。如不接受，你可以停止使用 Hushkeibo，并要求我们删除你的账户。如果其中某一部分无法执行，其余部分仍然有效。如中英文版本有差异，以英文版本为准。",
      ],
      ["联系我们", `Yip Zi Xian，${MAIL}。`],
    ],
  },
};

export const PRIVACY: Record<Locale, LegalDoc> = {
  en: {
    title: "Privacy Policy",
    description:
      "What Hushkeibo encrypts on your device, what its server can read, who handles your data, how long it is kept, and your rights under Malaysia’s PDPA.",
    lead: "Hushkeibo is built to know as little about you as it can. This policy covers the app and this project’s website. Yip Zi Xian, in Malaysia, is responsible for your data.",
    sections: [
      [
        "What Is Encrypted",
        "Your device encrypts these before sending them: transaction amounts and notes, income and budgets, wallet and category names, event titles and comments, tasks, routines, savings goals, big expense plans, vehicle details, and meals, water, workouts and body details. Your key stays on your device, so we cannot read them. Some records made before encryption was added may still have readable parts. Reminders are an exception, explained below.",
      ],
      [
        "What Our Server Can Read",
        "Your sign-in address, your code name, your timezone and settings, your notification email if you add one, and your choices about the Terms, statistics and health data. Dates and times of records and events, whether a transaction is income or an expense, how often something repeats, each wallet’s currency, each vehicle’s type, and which records are linked. How many records you have and their approximate size. For each signed-in device, its IP address, browser details and last activity, which let you review your devices and help us stop abuse.",
      ],
      [
        "Reminders You Turn On",
        "To send a reminder while Hushkeibo is closed, the server keeps a readable copy of its text. That is an event’s title with any included comments or reserved budget amount; a Nudge’s title, goal and description (the goal is left out for one linked to Water); or the words of a quest in Reflections and when to send them. Turning the reminder off, or achieving the quest, removes the copy. The two times you choose for Reflections stay until your account is deleted. Daily, meal and workout reminders use general wording; while one is on, the server can read its days and times and which are already done. A budget alert email contains the category name, budget and spending totals, and the wallet name if included.",
      ],
      [
        "Health Data",
        "Meals, Saved Foods, Exercise and Progress stay off until you agree to a separate notice that explains exactly what is kept and why. You can withdraw at any time under Account → Data & privacy, which deletes your health data and nothing else.",
      ],
      [
        "Why We Use It",
        "Only to run Hushkeibo: to sign you in, sync your devices, send the reminders you ask for, keep the service secure, and answer you. We do not sell your data, show advertising, build profiles or use your data to train AI.",
      ],
      [
        "Who Handles It for Us",
        "MongoDB hosts the database in Singapore. Vercel hosts the app. Resend delivers email. Your browser’s notification service, such as Apple, Google or Mozilla, delivers push notifications. Each sees only what it needs to do its part, and may process it outside Malaysia. By using Hushkeibo you agree to that transfer. We may also share what we hold if the law requires it.",
      ],
      [
        "Other Services",
        "A food search or barcode goes from your browser straight to Open Food Facts in France, which also sees your IP address, but only when you search or scan. Our server asks ExchangeRate-API for currency rates and sends nothing about you. If you leave a tip, Ko-fi or GitHub handles your details under its own policy. GitHub hosts this project’s website and may log IP addresses.",
      ],
      [
        "Statistics",
        "Visit and speed statistics from Vercel are off until you turn them on under Account → Data & privacy, and stop as soon as you turn them off. They cover that Hushkeibo was opened, how fast it loaded, and general details such as country, browser and device type. They never include what you enter or which page you are on. The website has no statistics or trackers.",
      ],
      [
        "Cookies and Storage",
        "The app sets two necessary cookies: one keeps you signed in for up to 30 days, and one recognizes this browser for up to a year. Neither is used for tracking. The app also stores your settings, your identity locked with your passphrase, and a copy of recent data for offline use on your device; most of that copy is encrypted. The website sets no cookies and remembers only your theme and music choices in your browser.",
      ],
      [
        "How Long We Keep It",
        `Until you delete it or your account. Accounts inactive for over ${ACCOUNT_STALE_DAYS} days may be deleted with their data. A device’s sign-in record is removed when it expires, up to 30 days after it was last used. Records that a reminder or budget alert was sent are removed after about 400 days, or with your account. Clearing your browser’s data does not delete what is on the server.`,
      ],
      [
        "Your Rights",
        `Under Malaysia’s Personal Data Protection Act 2010 you can ask to see, correct or receive your data, limit how it is used, or withdraw your consent. Most of this is in the app: view and edit your records, download them from Account → Exports & imports, and manage or delete your account under Account → Data & privacy. For anything else, email ${MAIL}. We cannot decrypt your records for you or for anyone else. Without your sign-in address and basic account data, Hushkeibo cannot work.`,
      ],
      [
        "Children",
        "Hushkeibo is not aimed at children. Anyone under 18 needs permission from a parent or guardian, and cannot use Meals, Saved Foods, Exercise or Progress. If you think a child is using it without permission, email us and we will delete the account.",
      ],
      [
        "Security",
        "Data travels over encrypted connections, your records are encrypted on your device, and sign-in tokens are stored only as hashes. No service is perfectly secure. If a breach puts you at risk, we will tell you in the app, or by email if you added one, and report it as the law requires.",
      ],
      [
        "Changes to This Policy",
        "The date above shows the latest version. If a change matters to you, Hushkeibo tells you in the app. If the English and Chinese versions differ, the English version applies.",
      ],
      [
        "Questions or Complaints",
        `Contact Yip Zi Xian at ${MAIL}. You can also complain to the Personal Data Protection Commissioner of Malaysia.`,
      ],
    ],
  },
  "zh-Hans": {
    title: "隐私政策",
    description:
      "Hushkeibo 会在你的设备上加密哪些内容、服务器能读取什么、谁处理你的数据、保存多久，以及你在马来西亚个人数据保护法下的权利。",
    lead: "Hushkeibo 的设计原则，是尽可能少地了解你。本政策适用于应用和本项目的网站。你的数据由身在马来西亚的 Yip Zi Xian 负责。",
    sections: [
      [
        "哪些内容会加密",
        "以下内容会先在你的设备上加密，然后才发送：收支金额和备注、收入和预算、记账钱包和分类名称、日程标题和评论、待办事项、日常习惯、储蓄目标、大额支出计划、车辆资料，以及饮食、饮水、训练和身体资料。密钥只留在你的设备上，因此我们无法读取这些内容。加密功能推出前的部分旧记录可能仍有可读内容。提醒属于例外，详见下文。",
      ],
      [
        "服务器能读取什么",
        "你的登录地址、代号、时区和设置，你填写的通知邮箱，以及你对条款、使用统计和健康数据的选择。记录和日程的日期与时间、收支类型、重复频率、每个记账钱包的货币、车辆类型，以及哪些记录互相关联。记录的数量和大致大小。每台已登录设备的 IP 地址、浏览器信息和最近活动时间，用于让你查看登录设备，并帮助我们防止滥用。",
      ],
      [
        "你开启的提醒",
        "为了在 Hushkeibo 关闭时发送提醒，服务器会保存一份可读取的提醒内容：日程标题，以及其中包含的评论或预留预算金额；习惯提醒的名称、目标和说明（与饮水关联的提醒不含目标）；或“自省”中人生目标的文字和发送时段。关闭该提醒或达成人生目标后，这份内容会被删除。你为“自省”选择的两个时间会保留至账户删除。日常、饮食和训练提醒只使用通用文字；提醒开启时，服务器可读取其日期和时间，以及哪些已经完成。预算提醒邮件包含分类名称、预算和支出总额，以及钱包名称（如有）。",
      ],
      [
        "健康数据",
        "在你同意单独的说明之前，“饮食记录”“食物库”“运动记录”和“进展”会保持关闭。该说明列明具体保存哪些内容和用途。你可以随时在“账户 → 隐私设置”撤回同意，此操作只会删除健康数据。",
      ],
      [
        "用途",
        "仅用于运作 Hushkeibo：让你登录、同步设备、发送你要求的提醒、维护服务安全，以及回复你。我们不会出售你的数据、展示广告、建立个人画像，也不会用你的数据训练人工智能。",
      ],
      [
        "谁代我们处理数据",
        "MongoDB 在新加坡托管数据库。Vercel 托管应用。Resend 发送邮件。Apple、Google 或 Mozilla 等浏览器通知服务负责发送推送通知。各方只会接触到履行其职责所需的内容，并可能在马来西亚境外处理。使用 Hushkeibo 即表示你同意此类传输。如法律要求，我们也可能提供所持有的数据。",
      ],
      [
        "其他服务",
        "食物搜索内容或条码会由你的浏览器直接发送给法国的 Open Food Facts，它也会看到你的 IP 地址，但仅限于你搜索或扫描时。我们的服务器会向 ExchangeRate-API 查询汇率，不会发送任何与你有关的信息。如果你打赏，Ko-fi 或 GitHub 会按其各自的政策处理你的资料。本项目的网站由 GitHub 托管，GitHub 可能会记录 IP 地址。",
      ],
      [
        "使用统计",
        "Vercel 的访问和速度统计默认关闭，只有你在“账户 → 隐私设置”中开启后才会发送，关闭后立即停止。统计内容包括 Hushkeibo 被打开、加载速度，以及国家或地区、浏览器和设备类型等一般信息，绝不包含你输入的内容或你正在查看的页面。网站没有任何统计或跟踪工具。",
      ],
      [
        "Cookie 与本地存储",
        "应用会设置两个必要的 Cookie：一个让你保持登录，最长 30 天；另一个用于识别此浏览器，最长一年。两者都不用于跟踪。应用还会在你的设备上保存你的设置、以加密口令锁定的身份，以及供离线使用的近期数据副本，其中大部分已加密。网站不设置 Cookie，只会在浏览器中记住你的主题和音乐选择。",
      ],
      [
        "保存多久",
        `直到你删除内容或账户为止。超过 ${ACCOUNT_STALE_DAYS} 天未使用的账户及其数据可能会被删除。设备的登录记录会在到期时删除，最长为最后使用后 30 天。提醒或预算提醒的发送记录会在约 400 天后删除，或随账户一并删除。清除浏览器数据不会删除服务器上的内容。`,
      ],
      [
        "你的权利",
        `根据马来西亚《2010 年个人数据保护法》，你可以要求查看、更正或取得你的数据，限制其用途，或撤回同意。大多数操作可以在应用中完成：查看和编辑记录，在“账户 → 导出与导入”下载，并在“账户 → 隐私设置”管理或删除账户。其他要求请发邮件至 ${MAIL}。我们无法为你或任何人解密你的记录。如果没有登录地址和基本账户数据，Hushkeibo 将无法运作。`,
      ],
      [
        "儿童",
        "Hushkeibo 并非为儿童设计。未满 18 岁的人士须获得父母或监护人的许可，且不能使用“饮食记录”“食物库”“运动记录”或“进展”。如果你认为有儿童未经许可使用，请发邮件告知我们，我们会删除该账户。",
      ],
      [
        "安全",
        "数据通过加密连接传输，你的记录在设备上加密，登录令牌只以哈希值保存。没有任何服务绝对安全。如果发生数据泄露并对你构成风险，我们会在应用中通知你；如果你填写了邮箱，也会通过邮件通知，并依法上报。",
      ],
      [
        "政策变更",
        "上方日期为最新版本的日期。如有对你重要的变更，Hushkeibo 会在应用中通知你。如中英文版本有差异，以英文版本为准。",
      ],
      ["疑问或投诉", `请联系 Yip Zi Xian：${MAIL}。你也可以向马来西亚个人数据保护专员投诉。`],
    ],
  },
};
