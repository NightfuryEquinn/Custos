import type { Locale } from "@/lib/i18n/locale";

/**
 * The health data notice shown before Meals or Exercise stores anything.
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
    lead: "Meals and Exercise keep information about your health. Please read this before you turn them on. They are optional, and everything else in Custos works without them.",
    sections: [
      [
        "What Is Kept",
        "Only what you type: birth year, sex, height, weight, activity level, goal, whether you are pregnant or breastfeeding, nutrients you mark low or high, foods, meals, workouts, templates and reminders.",
      ],
      [
        "Why",
        "To show you totals, targets, BMI, estimated calories burned and reminders. It is never sold, shared, used for advertising or sent to analytics.",
      ],
      [
        "What the Server Can Read",
        "Your entries are encrypted on your device before they are sent. The server can read how many records you have, their approximate size, the day each was saved, and the date of each meal, workout or weight. While a reminder is on, it can also read the reminder days and times, whether it is for a meal or a workout, and which of that day’s reminders are already logged.",
      ],
      [
        "Where It Is Kept",
        "On your device and in the Custos database, which MongoDB hosts in Singapore. Vercel (hosting) and your browser’s notification service also handle it for Custos, and may do so in other countries. Reminders use general wording with no food, weight or workout details.",
      ],
      [
        "How Long",
        "Until you delete an entry, withdraw your consent, or delete your account. The dates you agreed and withdrew are kept as proof of your choice until the account is deleted.",
      ],
      [
        "Your Choices",
        "You can view, correct and delete entries in the app, and download them from Account → Exports & imports. Withdraw at any time under Account → Data & privacy → Health data. That deletes your health data and nothing else. You can delete your whole account there too.",
      ],
      [
        "Questions or Complaints",
        "Contact Yip Zi Xian at xianzyip8@gmail.com. You can also complain to the Personal Data Protection Commissioner of Malaysia.",
      ],
      [
        "Not Medical Advice",
        "Custos is for general wellness. It does not diagnose, treat, prevent or monitor any condition. Figures are estimates. See a doctor or dietitian before changing your diet or training.",
      ],
    ],
    adult: "I am 18 or older",
    agree: "I agree to Custos storing my health data as described above",
    accept: "Turn On",
    decline: "Not Now",
  },
  "zh-Hans": {
    title: "你的健康数据",
    lead: "“饮食记录”和“运动记录”会保存与你健康有关的信息。启用前请先阅读本说明。这两项功能均可自愿选择，不启用也不影响 Custos 的其他功能。",
    sections: [
      [
        "保存哪些信息",
        "只保存你输入的内容：出生年份、性别、身高、体重、活动量、目标、是否怀孕或哺乳、你标记为偏低或偏高的营养素、食物、餐食、训练、模板和提醒。",
      ],
      [
        "用途",
        "用于向你显示合计、目标、BMI、估计热量消耗和提醒。这些信息绝不会出售、共享、用于广告或发送给分析服务。",
      ],
      [
        "服务器能读取什么",
        "内容会先在你的设备上加密，然后才发送。服务器可以读取记录的数量、大致大小、保存日期，以及每次饮食、训练或体重记录的日期。提醒开启期间，还可以读取提醒的日期和时间、提醒针对饮食还是训练，以及当天哪些提醒已有记录。",
      ],
      [
        "保存在哪里",
        "保存在你的设备和 Custos 数据库中，数据库由 MongoDB 托管在新加坡。Vercel（托管）和你的浏览器通知服务也会代 Custos 处理数据，处理地点可能在其他国家。提醒只使用通用文字，不含食物、体重或训练内容。",
      ],
      [
        "保存多久",
        "直到你删除记录、撤回同意或删除账户为止。你同意和撤回的日期会保留至账户删除，作为你所作选择的凭证。",
      ],
      [
        "你的选择",
        "你可以在应用中查看、更正和删除记录，也可以在“账户 → 导出与导入”下载。你可以随时在“账户 → 隐私设置 → 健康数据”撤回同意，此操作只会删除健康数据。你也可以在那里删除整个账户。",
      ],
      [
        "疑问或投诉",
        "请联系 Yip Zi Xian：xianzyip8@gmail.com。你也可以向马来西亚个人数据保护专员投诉。",
      ],
      [
        "并非医疗建议",
        "Custos 用于日常健康管理，不用于诊断、治疗、预防或监测任何疾病。所有数字均为估算。调整饮食或训练前，请先咨询医生或营养师。",
      ],
    ],
    adult: "我已年满 18 岁",
    agree: "我同意 Custos 按以上说明保存我的健康数据",
    accept: "启用",
    decline: "暂不启用",
  },
};
