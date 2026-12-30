# Hushkeibo redesign

Implementation specification for Claude Opus 5.6. Redesign the entire Hushkeibo promotional website and app in English and Simplified Chinese for Malaysian users.

## 1. Direction

Use negative space to make relationships clear. On the promotional site, give the headline, artwork and calls to action room to stand on their own. In the app, separate groups with whitespace and keep related inputs, figures and table rows close together.

Study the reference in Codex in Chrome at desktop and mobile widths. Observe typography, composition, navigation, imagery, scroll pacing and motion. Translate those observations into original Hushkeibo compositions and artwork. The reference's page structure was inspected during planning. Its rendered appearance still needs verification in Chrome. [Izanami Official](https://izanami-official.com/)

Read the repository instructions, README and package scripts. Follow the Pane workflow. Capture the existing public pages and representative app states using synthetic data. Inventory every visible surface before editing. Keep captures in the Pane scratch directory.

## 2. Visual system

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

- Express colors through semantic CSS variables. Treat the palette as a starting point and validate rendered contrast. Use a stronger border for any control whose outline is needed to identify it. Integrate existing light and dark modes, accent choices and surface preferences, including their first-paint behavior.
- Use Shippori Mincho for English editorial display and the existing Zen Kaku Gothic Antique for English interface text. Use Noto Serif SC for Chinese display and Noto Sans SC for Chinese interface text, with suitable system fallbacks. Self-host licensed font subsets. Keep arbitrary Chinese user content readable with offline system fallbacks.
- Use fluid hero typography at 42–60px on phones and 80–112px on large screens. Use 24–40px for app headings and 16px for body text. Give Simplified Chinese body text approximately 1.75–1.9 line height and normal tracking. Allow headings to reflow naturally in each language.
- Use a spacing scale of 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 and 192px. On the promotional site, aim for 72–128px between sections on phones and 128–240px on large screens. In the app, use 24–64px between groups and tighter spacing within data rows.
- Use flat surfaces, fine dividers and 4–10px radii. Reserve shadows for floating layers. Show no focus styling; this is the owner’s decision and a stated exception to WCAG 2.2 AA (2.4.7 Focus Visible). Every control must still be reachable and usable by keyboard. Align comparable figures using tabular numerals. Pair color with labels, signs or icons for status and financial meaning. Write English headers and headings in title case; sentences stay in sentence case.
- Create a discreet original Hushkeibo seal and wordmark treatment. Use original or licensed imagery such as ink washes, paper textures or landscapes. Prepare matching app icons, favicons and social previews. Use meaningful alt text for informational images and empty alt text for decorative images.
- In the app, every entrance and exit takes 150–220ms, page reveals included. On the promotional site, reveals take about 400ms. Pages, dialogs, menus, messages, expanding sections and list rows animate both ways; icons and labels do not. The page area scrolls smoothly with the mouse wheel; touch and dialogs scroll natively. Keep motion restrained. With reduced motion enabled, show content and settle transitions immediately. Ensure content is visible if JavaScript fails.

## 3. Promotional website

Redesign the homepage, Support, Commercial & Self-Hosting, Terms & Conditions and Privacy Policy. Use a minimal header with the Hushkeibo identity, language selector, theme control, menu and a visible way to open the app. Give the menu clear groups, keyboard navigation, Escape handling and focus restoration.

### Homepage sequence

| Section        | English copy                                    | Simplified Chinese copy                    | Composition                                                                                                                                        |
| -------------- | ----------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening        | A little less noise. A little more life.        | 少一点纷扰，多一点生活。                   | Off-center headline, an original landscape or ink wash and one primary action.                                                                     |
| Philosophy     | Life needs room. So do the things that matter.  | 给生活留一点空间，也给在意的事留一点余地。 | Narrow text column with generous margins.                                                                                                          |
| Money          | Understand where your money goes.               | 看清每一笔钱花在哪里。                     | Show a real redesigned ledger preview with synthetic figures. Introduce wallets, budgets and insights.                                             |
| Time           | Make time for what matters.                     | 把时间留给重要的事。                       | Show a calendar or agenda alongside tasks, routines and reminders.                                                                                 |
| Savings        | Small steps, meaningful progress.               | 一点点积累，离目标更近。                   | Show savings goals and major expense plans.                                                                                                        |
| Everyday tools | Tools for everyday life.                        | 日常实用工具。                             | Introduce vehicle records and the budget calculator through compact previews.                                                                      |
| Privacy        | Your life is yours.                             | 你的生活，由你掌握。                       | Explain what is encrypted, what metadata the service can see and what optional reminder delivery shares. Describe offline capabilities accurately. |
| Closing        | Give the things that matter a little more room. | 给重要的事多留一点空间。                   | Close with one clear action and a restrained footer.                                                                                               |

Use **Open Hushkeibo / 打开 Hushkeibo** as the primary action. Alternate text and imagery across sections, preserving reading order on mobile. Use interface previews from the implemented product.

### Secondary pages

- **Commercial & Self-Hosting / 商业服务与自托管**. Present the current services in a clean editorial catalogue with clear descriptions and the existing contact action.
- **Support Hushkeibo / 支持 Hushkeibo**. Present the tip links in a compact directory. Say that tips unlock nothing. List an affiliate offer only when the link is real, with a disclosure beside it.
- **Terms & Conditions / 条款与条件** and **Privacy Policy / 隐私政策**. Set the shared legal text in one narrow column with plain headings.
- Keep existing English URLs and meaningful anchor links. Preserve public contact destinations, disclosures and product claims. Confirm privacy wording against current behavior before changing it.

## 4. Application

Use a slim desktop sidebar, compact mobile navigation and page headers that make the current view and its primary action clear. Keep configurable tabs, favorites and ordering. Show wallet and month controls only where the current view uses them. Keep financial and recurring controls within easy reach.

| Surface                   | Design and behavior                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and unlock | Focus the page on the appropriate wallet or passphrase action. Keep help and recovery paths visible. Place the language selector before sign-in.                                                                                                              |
| Home                      | Lead with the existing monthly summary, then today's agenda, tasks and recent transactions. Make available, spent and reserved figures distinct. Lead the left column with the life level: points, streak and one row per source.                             |
| Transactions              | Group entries by date and align amounts. Keep filters, search and editing easy to reach.                                                                                                                                                                      |
| Budgets                   | Use category rows and compact progress bars. Display remaining, overspent and reserved values with clear labels.                                                                                                                                              |
| Recurring                 | Show repeat rules, next dates and consequences of each deletion scope.                                                                                                                                                                                        |
| Savings                   | Show the saved amount, goal and progress for each savings item. Keep goal-free items legible.                                                                                                                                                                 |
| Big Expenses              | Separate total budget, money saved, payments made and the amount still needed. Preserve the existing monthly planning and payment flows.                                                                                                                      |
| Insights                  | Follow Kakeibo with four questions: what came in, what was kept, where it went and what could change. Open each with one figure. Use restrained charts with readable legends and text equivalents.                                                            |
| Calculator                | Use an aligned worksheet for deductions and allocation, with a clear review before applying budgets.                                                                                                                                                          |
| Categories                | Use a hierarchy with clear actions for editing, archiving and transferring categories.                                                                                                                                                                        |
| Schedule                  | Use a calm calendar grid, explicit selected date and legible agenda. Keep recurrence, reminders and reserved funds discoverable.                                                                                                                              |
| To-Do                     | Keep checklist controls and list management visible and reachable.                                                                                                                                                                                            |
| Daily                     | Show routine completion, streaks, points and history. Preserve Today and This week behaviors.                                                                                                                                                                 |
| Nudge                     | Show goal progress, check-in controls, reminder settings and history. Make the difference between turning off reminders and stopping check-ins clear.                                                                                                         |
| Reflections               | Show the two reminder times, then quests with one tick and one achieve action each. Keep achieved quests folded. Say when the server can read a quest.                                                                                                        |
| Meals                     | Lead with the calories left today, then the day's meals. Show nutrients as plain rows with a thin line, the rest folded. Say High and Low in words and never by color alone. Name what does not fit. Water sits below the nutrients with its own two buttons. |
| Exercise                  | Lead with today's estimated burn, then templates and sessions by day. Keep burn apart from the food target.                                                                                                                                                   |
| Health opt-in             | One calm notice in the app language and two unticked boxes. Declining costs nothing.                                                                                                                                                                          |
| Vehicles                  | Organize records, fuel logs and statistics in readable groups.                                                                                                                                                                                                |
| Transparency              | Explain data storage, encryption and reminder disclosures in layers, with details available on demand.                                                                                                                                                        |
| Account and wallets       | Group preferences, identity, sessions, wallets and privacy actions. Distinguish a wallet used for bookkeeping from a Web3 wallet used to sign in.                                                                                                             |

Deleting an account is the one dialog with its buttons swapped: a plain **Delete** on the left and a red **Cancel** on the right, so the habitual press backs out. Every other destructive dialog keeps Cancel on the left and a red action on the right.

Align forms, labels, validation, notices, tooltips, menus, dialogs and confirmation states with the same visual system. Use centered dialogs on large screens and accessible sheets on phones where appropriate. Preserve existing flows for search, onboarding, tours, release notes, terms, backups, restore, exports and offline synchronization. Preserve app routes, financial formulas, data formats, authentication, encryption and API contracts.

## 5. Simplified Chinese localization

Use `en` and `zh-Hans` as language identifiers. Use `en-MY` and `zh-Hans-MY` for locale-aware formatting. Keep product name Hushkeibo. Use concise Malaysian Chinese terms and full sentences, including their context, punctuation, classifiers and interpolation.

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
| To-Do / Daily / Routine                                | 待办事项 / 日常打卡 / 日常习惯          |
| Nudge / Check in / Daily goal                          | 习惯提醒 / 打卡 / 每日目标              |
| Reflections / Quest / Achieved / Level                 | 自省 / 人生目标 / 已达成 / 等级         |
| Streak / Activity / Points                             | 连续打卡 / 打卡记录 / 积分              |
| Meals / Exercise / Template                            | 饮食记录 / 运动记录 / 模板              |
| Brunch / Tea Time / Supper / Snack                     | 早午餐 / 下午茶 / 宵夜 / 加餐           |
| Nutrients / Body levels / Marked Low                   | 营养素 / 身体营养状况 / 已标记：偏低    |
| Vehicles / Fuel log / Transparency                     | 车辆管理 / 加油记录 / 数据与隐私        |
| Settings / Preferences / Account                       | 设置 / 偏好设置 / 账户                  |
| Ledger wallet / Web3 wallet / Connect wallet           | 记账钱包 / Web3 钱包 / 连接 Web3 钱包   |
| Currency / Exchange rate                               | 货币 / 汇率                             |
| Reminder / Push notifications                          | 提醒 / 推送通知                         |
| Backup / Restore / End-to-end encryption / Passphrase  | 备份 / 恢复 / 端到端加密 / 加密口令     |
| Offline / Syncing / Sign out                           | 离线 / 同步中 / 退出登录                |
| Archive / Delete / Save / Cancel / Confirm / Try again | 归档 / 删除 / 保存 / 取消 / 确认 / 重试 |

Use separate keys when one English word has several meanings. Save changes is **保存更改**, while saving RM 500 every month is **每月存入 RM 500**. Apply budget allocations is **应用预算分配**, while applying for a service is **申请服务**. A bill is due on its **缴费截止日期** and a task on its **截止日期**.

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

Use **马来西亚令吉**, **雇员公积金（EPF）**, **社会保险（SOCSO）**, **就业保险（EIS）**, **每月预扣税（PCB）** and **销售与服务税（SST）** for Malaysian terms. Keep currency codes and symbols, amounts and decimal precision. For example, a MYR wallet still displays `RM 1,250.50` in Chinese. Keep existing timezones, calendar boundaries, stored period keys and recurrence rules.

### Implementation

- Define typed English and Chinese message catalogs with matching keys and interpolation parameters. Use semantic keys such as `nav.transactions`, `transaction.add` and `routine.streak`. Translate full messages with named placeholders and use locale-aware date, time and number formatters. Retain the existing money formatter's sign, currency and precision behavior. Use English fallback for a missing translation and test catalog completeness.
- Resolve the app language in this order. Use a supported explicit `lang` query value, then the saved choice, then a supported browser language preference, then English. Normalize Simplified Chinese preferences to `zh-Hans`. Store the app choice locally, set document `lang`, and consume the query parameter without disturbing other parameters or the fragment. Preserve current routes, form values, editors, wallet, filters and focus during an in-app language switch.
- Render complete static translations of the five public pages using `scripts/build-website.ts`. Keep English at the existing URLs and publish Chinese equivalents at the same paths under `/zh-hans/`. Make the switch link to the equivalent page and preserve equivalent anchors. Update localized metadata, canonicals, alternate language links and sitemap. Keep direct page loads and navigation usable without JavaScript.
- Offer **English / 简体中文** on public pages, before sign-in and in app preferences. The site and app use separate origins. Pass `?lang=en` or `?lang=zh-Hans` on Open Hushkeibo links. Validate the value in the app and preserve other URL parameters.
- Localize all first-party UI text, including accessibility labels, validation, error messages, tooltips, charts, empty states, terms and privacy explanations, release notes, search destinations and locally generated notifications. Map recognized API errors to translated messages. For server-generated reminders and emails, use the user's supported locale where the existing delivery path has it. Keep English as the default when it does not and document the resulting coverage.
- Translate system labels at render time. Preserve user-entered notes, custom categories, encrypted content, identifiers, addresses and stored settings. Keep export and backup wire formats stable.
- Bundle both catalogs with the app and include the fonts required for offline UI in the versioned shell. Verify that older open tabs and upgraded clients can still load their assets.

## 6. Build and verify

1. Establish color, typography, spacing, motion and locale foundations. Build the public pages and the app shell, including auth and shared controls.
2. Apply them to every app view and supporting surface. Replace unused legacy styles once their consumers have moved. Audit English and Simplified Chinese in context and review the use of finance, reminder and privacy terms.
3. Use Chrome at 320, 375, 390, 768, 1024, 1440 and 1920px. Verify both languages at every width. Inspect every public page and app view, using empty, populated, loading, error and long-content states as applicable. Capture representative before-and-after screenshots using synthetic data.
4. Test light and dark themes, existing accents and surfaces, reduced motion, keyboard navigation, focus trapping and restoration, accessible names and announcements, 200% zoom and WCAG 2.2 AA contrast. Visible focus is the one stated exception (section 2). Aim for 44px targets where practical. Check that both languages fit menus, tables, dialogs and charts without clipping or unintended page overflow.
5. Test equivalent static URLs, app entry locale handoff, locale persistence, invalid locale fallback, translated destination search and draft retention. Test an offline reload and switch languages offline. Compare amounts, currencies, dates and period behavior across languages. Confirm mixed English and Chinese user content survives editing and sync.
6. Exercise sign-in and unlock, transaction editing, allocations, savings, scheduling, reminders, routines, tasks, exports, backup and restore with a local or isolated test configuration. Verify user-facing privacy language against actual data handling.
7. Run the project checks and both builds. Capture their exit status and report any check or browser interaction that could not be verified.

```sh
bun install --frozen-lockfile
bun run check
bun run build
bun scripts/build-website.ts
```

Delivery is complete when all five promotional pages and all 18 app destinations plus account and supporting surfaces are redesigned, both locales are usable end to end, existing behavior passes regression checks, and desktop and mobile Chrome captures demonstrate the result. Deliver the implementation and verification summary for review before production deployment.
