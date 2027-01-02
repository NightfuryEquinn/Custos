import type { Locale } from "@/lib/i18n/locale";

/**
 * The health data notice shown before Meals, Saved Foods, Exercise or Progress opens.
 * Bump HEALTH_NOTICE_VERSION in @/lib/legal when the meaning of either language changes.
 */
type Notice = {
  title: string;
  lead: string;
  sections: readonly (readonly [heading: string, body: string])[];
  adult: string;
  agree: string;
  accept: string;
  decline: string;
};

export const HEALTH_NOTICE: Record<Locale, Notice> = {
  en: {
    title: "Your Health Data",
    lead: "Meals, Saved Foods and Exercise keep information about your health, and Progress shows how it changes. Please read this before you turn them on. They are optional, and everything else in Hushkeibo works without them.",
    sections: [
      [
        "What Is Kept",
        "Only what you type or look up: birth year, sex, height, weight, waist, neck, hips, body fat, activity level, goal, whether you lift weights, whether you are pregnant or breastfeeding, nutrients you mark low or high, foods, meals, how much water you drink, workouts with their speed, pace and incline, templates and reminders.",
      ],
      [
        "Why",
        "To show you totals, targets, BMI, body fat and muscle estimates, estimated calories burned, changes over time and reminders, and to give points toward your level for each day with a meal or workout. The points and the changes are worked out on your device and are not sent to the server. Your health data is never sold, shared, used for advertising or sent to analytics.",
      ],
      [
        "Food Lookups",
        "If you search for a food or scan a barcode, your browser sends that search or barcode number straight to Open Food Facts, a public food database run by a non-profit in France. Like any website, it also sees your IP address. Nothing else is sent, and nothing is looked up until you press the button or scan. The camera picture never leaves your device. You can type every food yourself instead.",
      ],
      [
        "What the Server Can Read",
        "Your entries are encrypted on your device before they are sent. The server can read how many records you have, their approximate size, the day each was saved, and the date of each meal, workout, weight, set of body measurements or water amount. While a reminder is on, it can also read the reminder days and times, whether it is for a meal or a workout, and which of that day’s reminders are already logged. If you link Water to Nudge, it can also read that nudge’s title, description and times, and the last day you reached your goal, but not the goal or how much you drink.",
      ],
      [
        "Where It Is Kept",
        "On your device and in the Hushkeibo database, which MongoDB hosts in Singapore. Vercel (hosting) and your browser’s notification service also handle it for Hushkeibo, and may do so in other countries. Meal and workout reminders use general wording with no food, weight or workout details. A water reminder shows only the title and description you give it.",
      ],
      [
        "How Long",
        "Until you delete an entry, withdraw your consent, or delete your account. The dates you agreed and withdrew are kept as proof of your choice until the account is deleted.",
      ],
      [
        "Your Choices",
        "You can view, correct and delete entries in the app, and download them from Account → Exports & imports, as an encrypted backup or a CSV file. A CSV file is not encrypted, so keep it somewhere safe. Withdraw at any time under Account → Data & privacy → Health data. That deletes your health data, including a nudge linked to Water, and nothing else. You can delete your whole account there too.",
      ],
      [
        "Questions or Complaints",
        "Contact Yip Zi Xian at xianzyip8@gmail.com. You can also complain to the Personal Data Protection Commissioner of Malaysia.",
      ],
      [
        "Not Medical Advice",
        "Hushkeibo is for general wellness. It does not diagnose, treat, prevent or monitor any condition. Figures are estimates. See a doctor or dietitian before changing your diet or training.",
      ],
    ],
    adult: "I am 18 or older",
    agree: "I agree to Hushkeibo storing my health data as described above",
    accept: "Turn On",
    decline: "Not Now",
  },
  "zh-Hans": {
    title: "你的健康数据",
    lead: "“饮食记录”“食物库”和“运动记录”会保存与你健康有关的信息，“进展”会显示这些信息的变化。启用前请先阅读本说明。这些功能均可自愿选择，不启用也不影响 Hushkeibo 的其他功能。",
    sections: [
      [
        "保存哪些信息",
        "只保存你输入或查询的内容：出生年份、性别、身高、体重、腰围、颈围、臀围、体脂率、活动量、目标、是否进行力量训练、是否怀孕或哺乳、你标记为偏低或偏高的营养素、食物、餐食、饮水量、训练及其速度、配速和坡度、模板和提醒。",
      ],
      [
        "用途",
        "用于向你显示合计、目标、BMI、体脂和肌肉估算、估计热量消耗、随时间的变化和提醒，并为每个记录了饮食或训练的日子增加等级积分。积分和变化只在你的设备上计算，不会发送到服务器。这些信息绝不会出售、共享、用于广告或发送给分析服务。",
      ],
      [
        "食物查询",
        "搜索食物或扫描条码时，你的浏览器会将搜索内容或条码数字直接发送给 Open Food Facts。这是由法国一家非营利组织运营的公开食物数据库。与任何网站一样，它也会看到你的 IP 地址。除此之外不会发送其他信息，而且只有在你按下按钮或扫描后才会查询。摄像头画面不会离开你的设备。你也可以自行输入所有食物。",
      ],
      [
        "服务器能读取什么",
        "内容会先在你的设备上加密，然后才发送。服务器可以读取记录的数量、大致大小、保存日期，以及每次饮食、训练、体重、身体围度或饮水记录的日期。提醒开启期间，还可以读取提醒的日期和时间、提醒针对饮食还是训练，以及当天哪些提醒已有记录。如果你将饮水关联到习惯提醒，服务器还可以读取该提醒的名称、说明和时间，以及你最近一次达成目标的日期，但无法读取目标和饮水量。",
      ],
      [
        "保存在哪里",
        "保存在你的设备和 Hushkeibo 数据库中，数据库由 MongoDB 托管在新加坡。Vercel（托管）和你的浏览器通知服务也会代 Hushkeibo 处理数据，处理地点可能在其他国家。饮食和训练提醒只使用通用文字，不含食物、体重或训练内容。饮水提醒只显示你填写的名称和说明。",
      ],
      [
        "保存多久",
        "直到你删除记录、撤回同意或删除账户为止。你同意和撤回的日期会保留至账户删除，作为你所作选择的凭证。",
      ],
      [
        "你的选择",
        "你可以在应用中查看、更正和删除记录，也可以在“账户 → 导出与导入”下载加密备份或 CSV 文件。CSV 文件未加密，请妥善保管。你可以随时在“账户 → 隐私设置 → 健康数据”撤回同意，此操作只会删除健康数据，包括与饮水关联的习惯提醒。你也可以在那里删除整个账户。",
      ],
      [
        "疑问或投诉",
        "请联系 Yip Zi Xian：xianzyip8@gmail.com。你也可以向马来西亚个人数据保护专员投诉。",
      ],
      [
        "并非医疗建议",
        "Hushkeibo 用于日常健康管理，不用于诊断、治疗、预防或监测任何疾病。所有数字均为估算。调整饮食或训练前，请先咨询医生或营养师。",
      ],
    ],
    adult: "我已年满 18 岁",
    agree: "我同意 Hushkeibo 按以上说明保存我的健康数据",
    accept: "启用",
    decline: "暂不启用",
  },
};
