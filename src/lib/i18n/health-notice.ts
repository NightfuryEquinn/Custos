/**
 * The health data notice shown before Meals or Exercise stores anything. Malaysian law asks for
 * it in Bahasa Malaysia and English, so it has a third language that the rest of the app does not.
 * Bump HEALTH_NOTICE_VERSION in @/lib/legal when the meaning of any of them changes.
 */
export type NoticeLanguage = "en" | "ms" | "zh";

type Notice = {
  /** Shown on the language button, in its own language. */
  language: string;
  lang: string;
  title: string;
  lead: string;
  sections: readonly (readonly [heading: string, body: string])[];
  adult: string;
  agree: string;
  accept: string;
  decline: string;
};

export const HEALTH_NOTICE: Record<NoticeLanguage, Notice> = {
  en: {
    language: "English",
    lang: "en",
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
        "On your device and in the Custos database. MongoDB (database), Vercel (hosting) and your browser’s notification service handle it for Custos, and may do so outside Malaysia. Reminders use general wording with no food, weight or workout details.",
      ],
      [
        "How Long",
        "Until you delete an entry, withdraw your consent, or your account is deleted. The dates you agreed and withdrew are kept as proof of your choice.",
      ],
      [
        "Your Choices",
        "You can view, correct and delete entries in the app, and download them from Account → Exports & imports. Withdraw at any time under Account → Data & privacy → Health data. That deletes your health data and nothing else.",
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
  ms: {
    language: "Bahasa Malaysia",
    lang: "ms",
    title: "Data Kesihatan Anda",
    lead: "Meals dan Exercise menyimpan maklumat tentang kesihatan anda. Sila baca notis ini sebelum menghidupkannya. Kedua-duanya adalah pilihan, dan semua bahagian lain dalam Custos tetap berfungsi tanpanya.",
    sections: [
      [
        "Maklumat yang Disimpan",
        "Hanya maklumat yang anda taip: tahun lahir, jantina, tinggi, berat, tahap aktiviti, matlamat, sama ada anda hamil atau menyusu, nutrien yang anda tandakan rendah atau tinggi, makanan, hidangan, senaman, templat dan peringatan.",
      ],
      [
        "Tujuan",
        "Untuk menunjukkan jumlah, sasaran, BMI, anggaran kalori yang dibakar dan peringatan kepada anda. Maklumat ini tidak sekali-kali dijual, dikongsi, digunakan untuk pengiklanan atau dihantar kepada analitik.",
      ],
      [
        "Apa yang Boleh Dibaca oleh Pelayan",
        "Catatan anda disulitkan pada peranti anda sebelum dihantar. Pelayan boleh membaca bilangan rekod anda, anggaran saiznya, hari setiap rekod disimpan, dan tarikh setiap hidangan, senaman atau berat. Semasa peringatan dihidupkan, pelayan juga boleh membaca hari dan masa peringatan, sama ada peringatan itu untuk hidangan atau senaman, dan peringatan mana pada hari itu yang sudah direkodkan.",
      ],
      [
        "Tempat Simpanan",
        "Pada peranti anda dan dalam pangkalan data Custos. MongoDB (pangkalan data), Vercel (pengehosan) dan perkhidmatan pemberitahuan pelayar anda mengendalikannya bagi pihak Custos, dan mungkin berbuat demikian di luar Malaysia. Peringatan menggunakan perkataan umum tanpa butiran makanan, berat atau senaman.",
      ],
      [
        "Tempoh Simpanan",
        "Sehingga anda memadamkan sesuatu catatan, menarik balik persetujuan, atau akaun anda dipadamkan. Tarikh anda bersetuju dan menarik balik persetujuan disimpan sebagai bukti pilihan anda.",
      ],
      [
        "Pilihan Anda",
        "Anda boleh melihat, membetulkan dan memadamkan catatan dalam aplikasi, dan memuat turunnya melalui Account → Exports & imports. Tarik balik persetujuan pada bila-bila masa melalui Account → Data & privacy → Health data. Tindakan ini memadamkan data kesihatan anda sahaja.",
      ],
      [
        "Pertanyaan atau Aduan",
        "Hubungi Yip Zi Xian di xianzyip8@gmail.com. Anda juga boleh membuat aduan kepada Pesuruhjaya Perlindungan Data Peribadi Malaysia.",
      ],
      [
        "Bukan Nasihat Perubatan",
        "Custos adalah untuk kesejahteraan umum. Custos tidak mendiagnosis, merawat, mencegah atau memantau sebarang keadaan kesihatan. Semua angka adalah anggaran. Dapatkan nasihat doktor atau pakar diet sebelum mengubah pemakanan atau latihan anda.",
      ],
    ],
    adult: "Saya berumur 18 tahun atau lebih",
    agree: "Saya bersetuju Custos menyimpan data kesihatan saya seperti yang diterangkan di atas",
    accept: "Hidupkan",
    decline: "Bukan Sekarang",
  },
  zh: {
    language: "简体中文",
    lang: "zh-Hans",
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
        "保存在你的设备和 Custos 数据库中。MongoDB（数据库）、Vercel（托管）和你的浏览器通知服务会代 Custos 处理数据，处理地点可能在马来西亚境外。提醒只使用通用文字，不含食物、体重或训练内容。",
      ],
      [
        "保存多久",
        "直到你删除记录、撤回同意，或账户被删除为止。你同意和撤回的日期会保留，作为你所作选择的凭证。",
      ],
      [
        "你的选择",
        "你可以在应用中查看、更正和删除记录，也可以在“账户 → 导出与导入”下载。你可以随时在“账户 → 隐私设置 → 健康数据”撤回同意，此操作只会删除健康数据。",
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
