# Design

How Hushkeibo looks, moves and speaks. Applies to the website and the app, in English and Simplified Chinese.

**Idea:** calm, with room to breathe. White space shows what belongs together. One thing leads on each screen.

## Color

| Role               | Light     | Dark      |
| ------------------ | --------- | --------- |
| Background         | `#F8F7F2` | `#191C19` |
| Surface            | `#F2F0E9` | `#222621` |
| Raised surface     | `#FFFDF8` | `#2B302A` |
| Primary text       | `#242622` | `#EAE8DF` |
| Secondary text     | `#60645C` | `#B6B9AF` |
| Decorative divider | `#DCDCD2` | `#393F37` |
| Default accent     | `#A44935` | `#DB927E` |
| Positive           | `#47664D` | `#9CB49A` |
| Negative           | `#A33E35` | `#E4978E` |

- Use the CSS variables, never raw values.
- Text must meet WCAG AA contrast. `colors.test.ts` checks every accent and base color.
- Never rely on color alone. Add a word, sign or icon.

## Type

| Use     | English                 | Chinese       |
| ------- | ----------------------- | ------------- |
| Display | Shippori Mincho         | Noto Serif SC |
| Body    | Zen Kaku Gothic Antique | Noto Sans SC  |

- Body text is 16px. App headings are 24–40px. Website openings are 42–60px on phones and up to 112px on large screens.
- Chinese body line height is about 1.75–1.9.
- Line up figures with tabular numerals.
- English headings use Title Case. Sentences use sentence case.

## Space and shape

- Scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192px.
- Website sections sit 96–240px apart. App groups sit 24–64px apart, with rows closer together.
- Flat surfaces, thin lines, 4–10px corners. Shadows only on things that float.
- Touch targets are 44px where practical.

## Buttons

- Familiar actions are a Phosphor icon alone, through `IconButton`: trash, ×, pencil, back, restore, retry, archive, and + beside a heading or field. Give each a label; in a repeated row, name the item.
- Keep words on the main action, on anything unusual (Log, Transfer, Withdraw), and on sign-in, privacy, legal and confirmation dialogs.

| Screen  | Width       |
| ------- | ----------- |
| Phone   | up to 639px |
| Tablet  | 640–1023px  |
| Laptop  | 1024–1279px |
| Desktop | 1280px up   |

Nothing may scroll sideways, including at 360px and 200% zoom.

## Motion

- App: 150–220ms, in and out.
- Website reveals: about 800ms, one after another.
- Website art moves slowly and all the time, with a pause button.
- Reduced motion shows everything at once. No JavaScript still shows everything.

More in [docs/website.md](docs/website.md#motion).

## Controls

- Tabs and small choices are plain words with a thin accent line under the chosen one. No boxes. On a page with a date, the tabs come first.
- A graph over time has one date button beside its heading, with the dates it covers under the heading. The button opens the quick lengths and a calendar (`RangePicker`).
- Every search box is a `SearchField`: icon, box, and a cross that clears it.
- A list too long for one page shows 25 rows with arrows and a count, such as `26–50 of 60`, at its foot. Its order is a plain `OptionPicker` above it, and search covers every page.
- Every fold is a `<details>` with one chevron on the right that turns. Long lists per item, such as Routine activity, start with only the first one open.
- Dates on screen read `1 Jan 2027`, through `dayLabel`. Only files and stored data use `2027-01-01`.
- Add buttons are Title Case in English: **Add Routine**, **Add Fill-Up**.
- Dialogs are centered on large screens and sheets on phones.
- Escape closes, Enter saves, and focus returns to where it was.
- On phones and tablets no form opens the keyboard by itself. A dialog focuses its first field on computers only, so leave out `autoFocus`. Tapping a value to edit it may open the keyboard.
- **No focus outline.** This is the owner's decision and a known exception to WCAG 2.4.7. Every control must still work by keyboard.
- Delete dialogs put Cancel on the left and the red action on the right. **Delete Account is swapped**: plain Delete on the left, red Cancel on the right, so the usual press backs out.

## Website

- Ink-wash landscapes, original or licensed only.
- One main action: **Open Hushkeibo / 打开 Hushkeibo**.
- The menu shows large section links over a faint scene, with smaller links beside them.
- Previews are real app screens with sample data, and say so.
- Say only what is true about privacy. Tips unlock nothing.

## Words

Short, plain and kind. Keep the name Hushkeibo in both languages.

- Language codes are `en` and `zh-Hans`. Formatting uses `en-MY` and `zh-Hans-MY`.
- Money looks the same in both languages: `RM 1,250.50`.
- Never translate what people typed.
- Say High and Low in words. State health figures as estimates.

### Glossary

| English                                                | 简体中文                                |
| ------------------------------------------------------ | --------------------------------------- |
| Home / Everyday / Health / Money / Tools               | 首页 / 日常 / 健康 / 财务 / 工具        |
| Transactions / Add transaction                         | 收支记录 / 记一笔                       |
| Income / Expense                                       | 收入 / 支出                             |
| Available balance / Starting balance / Monthly income  | 可用余额 / 期初余额 / 每月收入          |
| Budgets / Remaining budget / Reserved                  | 预算 / 剩余预算 / 已预留                |
| Over budget / Unallocated / No budget set              | 已超出预算 / 未分配 / 尚未设置预算      |
| Categories / Subcategories / Recurring                 | 分类 / 子分类 / 周期收支                |
| Savings / Piggy / Piglet / Savings goal                | 储蓄 / 储蓄罐 / 储蓄子项目 / 储蓄目标   |
| Deposit / Withdraw                                     | 存入 / 取出                             |
| Big Expenses / Total budget                            | 大额支出 / 总预算                       |
| Saved / Paid / Unspent                                 | 已存金额 / 已支付 / 尚未支出            |
| Insights / Spending trend / Calculator                 | 财务分析 / 支出趋势 / 预算计算器        |
| Schedule / Event / Event reminder                      | 日程 / 日程事项 / 日程提醒              |
| To-Do / Routine (page) / Routine (item)                | 待办事项 / 定期打卡 / 习惯              |
| Nudge / Check in / Daily goal                          | 习惯提醒 / 打卡 / 每日目标              |
| Reflections / Quest / Achieved / Level                 | 自省 / 人生目标 / 已达成 / 等级         |
| Streak / Activity / Points                             | 连续打卡 / 打卡记录 / 积分              |
| Meals / Meal Plan / Exercise / Template                | 饮食记录 / 饮食计划 / 运动记录 / 模板   |
| Progress / Pace / Incline                              | 进展 / 配速 / 坡度                      |
| Saved Foods                                            | 食物库                                  |
| Brunch / Tea Time / Supper / Snack                     | 早午餐 / 下午茶 / 宵夜 / 加餐           |
| Nutrients / Body levels / Marked Low                   | 营养素 / 身体营养状况 / 已标记：偏低    |
| Measurements / Waist to Height / Body Fat / Lean Mass  | 身体围度 / 腰高比 / 体脂率 / 去脂体重   |
| Vehicles / Fuel log / Transparency                     | 车辆管理 / 加油记录 / 数据与隐私        |
| Settings / Preferences / Account                       | 设置 / 偏好设置 / 账户                  |
| Ledger wallet / Web3 wallet / Connect wallet           | 记账钱包 / Web3 钱包 / 连接 Web3 钱包   |
| Currency / Exchange rate                               | 货币 / 汇率                             |
| Reminder / Push notifications                          | 提醒 / 推送通知                         |
| Backup / Restore / End-to-end encryption / Passphrase  | 备份 / 恢复 / 端到端加密 / 加密口令     |
| Offline / Syncing / Sign out                           | 离线 / 同步中 / 退出登录                |
| Archive / Delete / Save / Cancel / Confirm / Try again | 归档 / 删除 / 保存 / 取消 / 确认 / 重试 |

One English word can need two Chinese ones:

- Save changes is **保存更改**. Saving RM 500 a month is **每月存入 RM 500**.
- Apply budgets is **应用预算分配**. Apply for a service is **申请服务**.
- A bill is due on its **缴费截止日期**. A task is due on its **截止日期**.

Malaysian terms: **马来西亚令吉**, **雇员公积金（EPF）**, **社会保险（SOCSO）**, **就业保险（EIS）**, **每月预扣税（PCB）**, **销售与服务税（SST）**.

### Example sentences

| Context                  | Chinese example                                 |
| ------------------------ | ----------------------------------------------- |
| Empty transactions       | 还没有收支记录。记下第一笔收支吧。              |
| Empty agenda             | 今天暂无日程安排。                              |
| Completed tasks          | 待办事项都完成了。                              |
| Daily goal reached       | 今天的目标已完成。                              |
| Money left this month    | 本月还剩 RM 250 可用。                          |
| Queued offline changes   | 网络恢复后，更改会自动同步。                    |
| Destructive confirmation | 确定要删除这笔收支记录吗？此操作无法撤销。      |
| Session expired          | 登录已过期，请重新登录。                        |
| Search placeholder       | 搜索收支记录、待办事项和日程                    |
| Counts                   | 3 笔收支记录、2 项待办事项、5 项日程、还剩 7 天 |
| Dates and recurrence     | 2026年12月22日、星期二、每周一、每30分钟        |
