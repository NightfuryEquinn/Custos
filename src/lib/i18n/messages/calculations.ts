/**
 * How every figure in the app is worked out, in one short line each. Check a line against the code
 * it describes whenever that code changes.
 */
export const calculations = {
  "calc.title": ["How Figures Are Worked Out", "各项数字如何计算"],
  "calc.lead": ["All of this is worked out on your device.", "所有计算都在你的设备上进行。"],
  "calc.slower": ["Slower: {n}", "更慢：{n}"],
  "calc.from": ["from {from}: {n}", "{from} 起：{n}"],
  "calc.numbers": ["Number for each activity", "各项活动的数值"],

  "calc.money": ["Money", "资金"],
  "calc.balance": ["Balance", "余额"],
  "calc.balance.text": [
    "Starting balance + income + withdrawals − spending − savings.",
    "起始余额 + 收入 + 取出 − 支出 − 储蓄。",
  ],
  "calc.monthLeft": ["Left this month", "本月剩余"],
  "calc.monthLeft.text": [
    "Monthly income + earned + withdrawn − spent − saved.",
    "每月收入 + 所得 + 取出 − 支出 − 储蓄。",
  ],
  "calc.budgetLeft": ["Budget left", "预算剩余"],
  "calc.budgetLeft.text": [
    "Budget − spent in that category this month − reserved.",
    "预算 − 该分类本月支出 − 预留金额。",
  ],
  "calc.reserved": ["Reserved", "预留"],
  "calc.reserved.text": [
    "Money held by calendar events from today to the end of the month.",
    "从今天到月底，日程中预留的金额。",
  ],
  "calc.alerts": ["Budget alerts", "预算提醒"],
  "calc.alerts.text": [
    "Warns at {warn}% of a budget, and again above 100%. Reserved money counts.",
    "达到预算的 {warn}% 时提醒，超过 100% 时再次提醒，预留金额也计算在内。",
  ],
  "calc.line": ["Budget line in charts", "图表中的预算线"],
  "calc.line.text": [
    "Day: month ÷ its days. Quarter: month × 3. Year: month × 12.",
    "日：月预算 ÷ 当月天数。季：月预算 × 3。年：月预算 × 12。",
  ],
  "calc.recurring": ["Recurring per month", "固定收支月均"],
  "calc.recurring.text": ["Quarterly ÷ 3, yearly ÷ 12.", "每季金额 ÷ 3，每年金额 ÷ 12。"],
  "calc.fx": ["Other currencies", "其他货币"],
  "calc.fx.text": ["Amount × the latest exchange rate.", "金额 × 最新汇率。"],
  "calc.calculator": ["Calculator", "计算器"],
  "calc.calculator.text": [
    "Take-home = pay − percentages of pay − fixed amounts. Never below 0.",
    "实得 = 薪资 − 按比例扣除 − 固定扣除，不低于 0。",
  ],

  "calc.savings": ["Savings and Big Expenses", "储蓄与大额支出"],
  "calc.saved": ["Savings balance", "储蓄余额"],
  "calc.saved.text": [
    "Deposits − withdrawals, without money set aside for Big Expenses.",
    "存入 − 取出，不含为大额支出预留的金额。",
  ],
  "calc.goal": ["Goal", "目标进度"],
  "calc.goal.text": ["Balance ÷ target.", "余额 ÷ 目标金额。"],
  "calc.finish": ["Finish month", "预计完成月份"],
  "calc.finish.text": [
    "What is left ÷ your usual monthly saving, rounded up to a month.",
    "尚差金额 ÷ 平时每月储蓄，向上取整到月。",
  ],
  "calc.needed": ["Needed per month", "每月所需"],
  "calc.needed.text": ["What is left ÷ months left.", "尚差金额 ÷ 剩余月数。"],
  "calc.rate": ["Savings rate", "储蓄率"],
  "calc.rate.text": ["(Deposits − withdrawals) ÷ income.", "（存入 − 取出）÷ 收入。"],
  "calc.unspent": ["Big Expense unspent", "大额支出未用金额"],
  "calc.unspent.text": ["Saved − paid, never below 0.", "已存 − 已付，不低于 0。"],
  "calc.savemo": ["Big Expense Save/mo", "大额支出每月需存"],
  "calc.savemo.text": [
    "(Budget − paid − unspent) ÷ months left.",
    "（预算 − 已付 − 未用金额）÷ 剩余月数。",
  ],

  "calc.insights": ["Insights", "财务分析"],
  "calc.spending": ["Spending style", "消费风格"],
  "calc.spending.text": [
    "Looks at when, how often and on what you spend. Needs {days} days with spending.",
    "根据消费的时间、频率和类别判断，需要至少 {days} 天有支出。",
  ],
  "calc.income": ["Income style", "收入风格"],
  "calc.income.text": [
    "Looks at how regular and how spread out your income is. Needs {events} payments over {months} months.",
    "根据收入是否规律、来源是否分散判断，需要 {months} 个月内至少 {events} 笔收入。",
  ],
  "calc.confidence": ["Confidence", "可信度"],
  "calc.confidence.text": [
    "Higher with more records and a clearer pattern.",
    "记录越多、规律越明显，可信度越高。",
  ],

  "calc.vehicles": ["Vehicles", "车辆管理"],
  "calc.use": ["Use per 100 km", "每 100 公里用量"],
  "calc.use.text": [
    "Fuel or energy ÷ distance × 100, from one full fill to the next.",
    "两次加满之间：用量 ÷ 里程 × 100。",
  ],
  "calc.perkm": ["Cost per km", "每公里费用"],
  "calc.perkm.text": [
    "Cost ÷ distance. Needs {fills} fills.",
    "费用 ÷ 里程，需要至少 {fills} 次记录。",
  ],
  "calc.price": ["Usual price", "平常价格"],
  "calc.price.text": ["The middle price of your fills.", "各次记录单价的中位数。"],
  "calc.monthly": ["Cost per month and year", "每月与每年费用"],
  "calc.monthly.text": [
    "Cost per day × days in an average month, then × 12.",
    "每天费用 × 平均每月天数；再 × 12 为每年。",
  ],

  "calc.habits": ["Habits and Level", "习惯与等级"],
  "calc.points": ["Points", "积分"],
  "calc.points.text": [
    "{daily} for each routine ticked, reflection answered, and day with a meal or a workout. {achieved} for an achieved reflection.",
    "每完成一项打卡、回答一次反思，以及每个记录饮食或训练的日子各得 {daily} 分；达成一项反思得 {achieved} 分。",
  ],
  "calc.nudgePoints": ["Points from nudges", "习惯提醒积分"],
  "calc.nudgePoints.text": [
    "{step} at 25%, 50% and 75% of the day’s goal, then {daily} at 100%. One tap on a goal of 1 earns only the {daily}.",
    "每天达到目标的 25%、50%、75% 时各得 {step} 分，达到 100% 再得 {daily} 分。目标为 1 时，只得 {daily} 分。",
  ],
  "calc.savedPoints": ["Points from savings", "储蓄积分"],
  "calc.savedPoints.text": ["1 for every 100 saved.", "每储蓄 100 得 1 分。"],
  "calc.level": ["Level", "等级"],
  "calc.level.text": [
    "Level 2 starts at 100 points, level 3 at 300, level 4 at 600. Each level takes 100 more than the last.",
    "100 分升至 2 级，300 分升至 3 级，600 分升至 4 级；每级比上一级多需 100 分。",
  ],
  "calc.streak": ["Streak", "连续天数"],
  "calc.streak.text": [
    "Days in a row. An empty today does not break it.",
    "连续有记录的天数，今天尚未记录不会中断。",
  ],

  "calc.health": ["Meals and Body", "饮食与身体"],
  "calc.kcal": ["Daily calories", "每日热量"],
  "calc.kcal.text": [
    "US and Canadian energy equations, from age, sex, height, weight and activity. Lose: −500. Gain: +300. Never under 1,200 (female) or 1,500 (male).",
    "采用美国与加拿大的能量公式，根据年龄、性别、身高、体重和活动量计算。减重 −500，增重 +300；女性不低于 1,200，男性不低于 1,500。",
  ],
  "calc.macros": ["Protein, carbs, fat", "蛋白质、碳水、脂肪"],
  "calc.macros.text": [
    "20%, 50% and 30% of calories. Protein is at least 0.8 g per kg of body weight.",
    "分别占热量的 20%、50% 和 30%。蛋白质每公斤体重不少于 0.8 克。",
  ],
  "calc.limits": ["Fibre and limits", "膳食纤维与上限"],
  "calc.limits.text": [
    "Fibre: 14 g per 1,000 kcal. Sugar and saturated fat: up to 10% of calories each. Sodium: up to 2,000 mg.",
    "膳食纤维：每 1,000 千卡 14 克。糖与饱和脂肪：各不超过热量的 10%。钠：不超过 2,000 毫克。",
  ],
  "calc.micros": ["Vitamins and minerals", "维生素与矿物质"],
  "calc.micros.text": [
    "US daily reference amounts for your sex and age.",
    "采用美国按性别和年龄划分的每日参考摄入量。",
  ],
  "calc.own": ["Your own targets", "自行设定的目标"],
  "calc.own.text": ["A target you type replaces the one here.", "自行填写的目标会取代此处的数值。"],
  "calc.water": ["Water", "饮水"],
  "calc.water.text": [
    "3,000 ml (male) or 2,200 ml (female).",
    "男性 3,000 毫升，女性 2,200 毫升。",
  ],
  "calc.bmi": ["BMI", "BMI"],
  "calc.bmi.text": [
    "Weight in kg ÷ height in m². Healthy is 18.5 to under 23.",
    "体重（公斤）÷ 身高（米）的平方。健康范围为 18.5 至 23 以下。",
  ],
  "calc.waist": ["Waist to height", "腰高比"],
  "calc.waist.text": [
    "Shown in place of BMI if you lift weights. Waist ÷ height. Healthy is 0.4 to under 0.5, well above is 0.6 or more. Meant for a BMI under 35.",
    "进行力量训练时代替 BMI 显示。腰围 ÷ 身高。健康范围为 0.4 至 0.5 以下，0.6 及以上为远高于健康范围。适用于 BMI 低于 35 的人。",
  ],
  "calc.fat": ["Body fat", "体脂率"],
  "calc.fat.text": [
    "The figure you typed, or 495 ÷ D − 450. Male: D = 1.032 − 0.191 × log(waist − neck) + 0.155 × log(height). Female: D = 1.296 − 0.35 × log(waist + hips − neck) + 0.221 × log(height). In cm, log base 10.",
    "采用你填写的数值，或 495 ÷ D − 450。男性：D = 1.032 − 0.191 × log(腰围 − 颈围) + 0.155 × log(身高)。女性：D = 1.296 − 0.35 × log(腰围 + 臀围 − 颈围) + 0.221 × log(身高)。单位为厘米，对数以 10 为底。",
  ],
  "calc.ffmi": ["Lean mass and FFMI", "去脂体重与 FFMI"],
  "calc.ffmi.text": [
    "Lean mass: weight on the day measured × (1 − body fat). FFMI: lean mass ÷ height in m². It has no healthy range, so compare it only with your own earlier figures.",
    "去脂体重：测量当天的体重 ×（1 − 体脂率）。FFMI：去脂体重 ÷ 身高（米）的平方。它没有健康范围，只宜与自己以前的数值比较。",
  ],
  "calc.status": ["Low and High", "偏低与偏高"],
  "calc.status.text": [
    "Low: under 80% of the target, or under the healthy range. High: over the limit. Calories are High above 110%.",
    "偏低：不足目标的 80%，或低于健康范围。偏高：超过上限；热量超过目标的 110% 即为偏高。",
  ],
  "calc.progress": ["Progress averages", "进展中的平均值"],
  "calc.progress.text": [
    "Total ÷ days logged, without today. Compared with the same length of time before.",
    "总量 ÷ 有记录的天数，不含今天，并与之前同样长的时间比较。",
  ],

  "calc.exercise": ["Exercise", "运动记录"],
  "calc.burn": ["Calories burned", "热量消耗"],
  "calc.burn.text": [
    "Number below × your weight in kg × hours. Sets, reps and kg lifted do not change it.",
    "下列数值 × 体重（公斤）× 小时。组数、次数和重量不影响结果。",
  ],
  "calc.example": ["Example", "示例"],
  "calc.example.text": [
    "Weights, 70 kg, 30 min: 2.5 × 70 × 0.5 = 87.5 kcal.",
    "重量训练，体重 70 公斤，30 分钟：2.5 × 70 × 0.5 = 87.5 千卡。",
  ],
  "calc.walking": ["Walking and hiking with a speed", "步行与徒步（填写速度时）"],
  "calc.walking.text": [
    "(0.1 × S + 1.8 × S × incline) ÷ 3.5. S is metres per minute; 12% incline is 0.12.",
    "（0.1 × S + 1.8 × S × 坡度）÷ 3.5。S 为每分钟米数，坡度 12% 即 0.12。",
  ],
  "calc.running": ["Jogging and running with a speed", "慢跑与跑步（填写速度时）"],
  "calc.running.text": [
    "(0.2 × S + 0.9 × S × incline) ÷ 3.5.",
    "（0.2 × S + 0.9 × S × 坡度）÷ 3.5。",
  ],
  "calc.cycle": ["Cycling with a speed", "骑车（填写速度时）"],
  "calc.row": ["Rowing with a pace", "划船（填写配速时）"],
  "calc.swim": ["Swimming with a pace", "游泳（填写配速时）"],
  "calc.distance": ["Distance", "距离"],
  "calc.distance.text": ["Speed × time.", "速度 × 时间。"],
} as const;
