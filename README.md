# Hushkeibo

Formerly **Custos**. The text that encryption keys are made from keeps the old name, because changing it would make every existing ledger unreadable. Data and backups saved under the old name still open. The old app address, `custos.nightfuryequinn.app`, was retired in December 2026. Copies installed from it no longer sync or update; open the app at its new address instead.

**[Website](https://hushkeibo.nightfuryequinn.app/)** · **[Open the app](https://hushkeiboapp.nightfuryequinn.app)**

Private expense ledger, schedule, to-do and health log app. Track spending across wallets and currencies, plan events with email/push reminders, and sign in with a Web3 wallet — no email or password required.

Built with **Bun**, **Hono**, **MongoDB**, and **React**.

![Hushkeibo](src/frontend/assets/logo.png)

## Features

### Ledger

- **Home, transactions, budgets, insights, recurring** — monthly tracking with charts, category breakdowns, and budget progress (including **Reserved** amounts from schedule envelope holds). Home shows the month at a glance, today's schedule, to-dos and your five latest transactions; the category donut and spending trend live in Insights.
- **Savings (Piggies)** — savings tracker per category ("piggy") and subcategory ("piglet"): lifetime balance (deposits minus withdrawals, excluding Capitals-assigned savings), an optional target/deadline with a progress ring (piggies with no goal show no ring), and a **Piggy Insights** engine (rate, streak, best month, pace-vs-deadline) on the Insights view — spanning Piggies and Capitals together, with a pace line per Capitals plan. Each card opens a list of its subcategories with the saved amount, goal and progress of each. Linked from Home, Budgets, and Categories; exports to CSV.
- **Big Expenses (Capitals)** — planner for big expenses (marriage, trips, loans, or custom): a total budget, paid line items, and assigned savings deposits, shown as Total / Saved / Paid / Unspent with a progress bar. **Save/mo** is the need at the start of the month (unpaid budget less what's still in the pot) divided by months to target, so it holds steady when you deposit mid-month, with a "left this month" line beside **Remaining**. **Log** records a real payment against an item; deleting a plan returns its deposits to savings.
- **Subcategory breakdowns** — Insights' By Category and Transactions both drill into subcategories.
- **Calculator** — one worksheet read from gross to deductions, net and category budgets, with every amount in the same column and the amount left to allocate kept in view. Deduct custom tax lines from income (each a percentage of gross or a fixed amount), then allocate up to the remaining amount to active subcategories. **Apply to Budgets** previews the resulting **Total Budget** and identifies any budgets that will be cleared. Confirming replaces the selected wallet’s active spending and savings budgets and their encrypted subcategory breakdowns. Blank and zero allocations clear the saved amounts. Includes Malaysia-oriented presets (EPF/SOCSO/EIS/PCB/SST).
- **Multiple wallets** — 29 currencies; monthly-income or starting-balance funding.
- **Custom categories** — editable taxonomy with glyphs and colors; unused entries delete, in-use ones archive (so history keeps its type) and can transfer to another category.
- **Recurring transactions** — monthly/quarterly/yearly, auto-posted via cron-job.org; scoped delete (one occurrence, this-and-future, or the whole series) with confirmation.
- **Insights** — the month in four questions, after Kakeibo (the Japanese household ledger). _What came in?_ covers income trends, top sources and an income profile. _What did you keep?_ covers savings, streaks and the pace of big expenses. _Where did it go?_ covers the category breakdown, the running trend, category trends and top subcategories. _What could change?_ covers a spending-habit profile (unlocks after 5 active days) and month-over-month charts. Amounts can be viewed in another currency.
- **Vehicles** — fuel/charge logs per vehicle (car/EV/bike/van) with price, quantity, odometer, and station; EVs switch labels to kWh automatically. A maintenance log per vehicle records each service's name, date, service mileage (1,000 km, 10,000 km and so on), odometer and fee; a service can be added to Schedule as an appointment, and the two keep the same name and date. **Log** links a fill-up or service to a real transaction, and a Fuel Insights engine surfaces consumption trend, price timing, cost projection, and cadence once there's enough history.

### Schedule & tasks

- **Schedule** — calendar/agenda for bills and reminders with recurrence (daily to yearly) and multi-day events (`endDate`); Upcoming shows only the next occurrence of a series.
- **Budget holds** — optional encrypted envelope holds on any event (amount + category); reserve budget until you log payment, release the occurrence, or its date passes (past occurrences auto-release). **Reserved** only counts holds on active spending/savings categories.
- **Log payment** — open a prefilled expense from an event and link `eventId` ↔ `expenseId`, releasing that occurrence's hold (the scheduled occurrence, even if you change the payment date).
- **Email reminders** — optional Resend emails with per-event lead time and your timezone, plus a reminder at the event's own start; delivered to your account notify email, with a per-account hourly cap shared with confirmations and budget alerts.
- **Push notifications** — opt-in Web Push per device under **Account → Preferences**, on the same 15-minute poll as email.
- **Reminder channel** — email, device or both for event reminders and budget alerts (`users.notifyChannel`). Accounts that have not chosen are asked once per launch and keep every available channel until they do. Nudge, Daily and Reflections reminders always use push.
- **To-do lists** — multiple named lists with inline task management.
- **Daily** — recurring routines (Every day, Selected days, or Weekly) with a Today / This week checklist and 7-, 14-, or 28-day Activity heatmaps, always shown, that follow the selected tab: daily/weekday routines under Today, weekly routines under This week. Browse earlier windows and tick or untick eligible past occurrences, including past days that match a routine's new pattern after you change it; future days and paused periods cannot be edited. Each completed occurrence earns 10 points; every routine keeps its own streak. Points and streaks are derived from encrypted completion history (one row per routine and period), checkbox taps queue offline against the period they were made in, and a routine's note shows under its title. Routines are archived first so history and points stay; an archived routine can be restored with its points and streak (the days it was archived are not counted as misses) or deleted, which removes its points with it.
- **Daily reminders** — each routine defaults to 7 PM in your account timezone. Change its time or turn it off in the routine editor. Enable Web Push under Account → Preferences on each device where you want reminders. The first 15-minute poll after the selected time sends a generic notification for an unfinished occurrence. Weekly reminders run on Monday. Offline changes take effect when synced. Existing routines become eligible after their first unlocked sync following the upgrade.
- **Nudge** — repeating reminders for small habits (drink water, stretch): a title, a daily goal with your own unit, and either an interval from 30 minutes to 12 hours inside hours you choose or up to 12 set times a day, at least 15 minutes apart. Use custom increment/decrement steps to grow a habit-garden bloom, with one numeric progress display and a labeled Reminders switch. Turning reminders off does not disable check-ins. An expandable History calendar shows daily totals; selecting a day shows its total, which can be corrected, without a detailed event feed. The Add/Edit form groups Habit, Daily goal, and Reminders; Notify me and its privacy explanation lead the Reminders group, and the schedule is disabled while it is off. Detailed events are retained until the nudge/account is deleted; legacy totals remain without invented timestamps. Encrypted backups include Nudges and all event pages. A nudge stays quiet once the day's goal is met and starts again the next day. Delivered as Web Push only, never email, on the same 15-minute poll as event reminders. While a nudge is on, the server keeps its timing (interval and hours, or set times) and a readable copy of the notification (title, goal, description) so the push can be sent while the app is closed; counts, adjustments, goal snapshots, and units stay encrypted. Check-in linkage, local day and a sort counter are server-readable for pagination; the exact time is encrypted.
- **Reflections** — quests in the person's own words, from habits of character to things to reach one day. Reflect on a quest once a day (10 points and a streak), or mark it achieved (100 points); an achieved quest can be brought back with its history. Each quest can go out in the morning, at night, both or neither; the two times are one setting per account (08:00 and 21:00 by default). One push goes out per slot, and several quests take turns by day.
- **Life level** — Home shows a level, points, streak and where the points came from. Reflections, Daily ticks and Nudge goals met give 10 points each; any meal or workout logged gives 10 a day, however many are logged. Level L starts at `50 × L × (L − 1)` points. Everything is worked out on the device from existing records (`src/lib/level.ts`), so past activity counts and nothing is stored or sent. Meals and workouts count only while health data is on.
- **Daily and Nudge design** — one creation action in each page header, Nudge history that stays collapsed until you open it or a search result does, and portal-based action hints. Daily defaults new routines to the selected Today / This week period. Nudge calendars support local month browsing. Editors use centered dialogs on larger screens and full-width sheets on phones.
- **Page actions** — each page's main action (Add transaction, Add event, Add list, Add plan, Add category, Add fill-up) sits beside its title.

### Health

Off until the user turns it on. General wellness only, not medical advice, and for adults aged 18 and over.

- **Meals** — foods are typed in by hand, or looked up by name, barcode or camera scan in [Open Food Facts](https://world.openfoodfacts.org), then checked and saved for reuse. Lookups go from the browser straight to Open Food Facts, with no key, cookies or referrer, and only on a button press or scan. A day has seven meals: breakfast, brunch, lunch, tea time, dinner, supper and snack. The day shows calories left, macros, and 14 more nutrients on demand, each marked High or Low in words. A nutrient left blank counts as unknown, never as zero. Past days can be edited, and logged meals keep their own copy of the numbers.
- **Water** — a daily goal in ml from the body profile (3,000 for men, 2,200 for women, from drinks of every kind; US National Academies), quick − / + buttons and an exact total for any day. **Link to Nudge** opens the Nudge editor filled in; every setting but the unit can be changed. While linked, the nudge holds the count and `useWaterLink` copies it into the health records, so deleting the nudge keeps the history. Its notification never includes the goal, which would give away the person's sex.
- **Body profile** — birth year, sex used for the formula, height, weight, activity and goal give BMI (Asian adult cut-offs: 18.5, 23, 27.5) and daily targets. Calories use the 2023 Estimated Energy Requirement equations of the US National Academies (`src/lib/health.ts` lists every source). Every target can be overridden. **Body levels** mark nutrients the user already has too little or too much of. While pregnant or breastfeeding is ticked, the BMI range and automatic targets are off. Weight History lists every saved weight, and each can be changed, moved to another day or deleted.
- **Meal templates** — a day of eating with at least 2 meals, built from foods or saved from a logged day. Each shows what is high, what is low, and whether it fits the body levels.
- **Exercise** — sessions of strength, dynamic and aerobic exercises, with workout templates. Burn is (MET − 1) × weight × hours, the energy above resting, worked out from the weight saved with the session. It is shown beside the food target and never changes it.
- **Linked to Daily** — a Daily routine can name a workout template. Logging the workout ticks the routine; with two-way on, ticking the routine logs the workout, and unticking removes only the workout that tick created. The link and what made each tick are inside the encrypted payloads.
- **Reminders** — optional times per meal or workout, by Web Push only, on the same 15-minute poll. The text is generic ("Time to log a meal"). The server is told when that meal or workout is already logged, so it stays quiet. A log made offline is unknown to the server until the device syncs.
- **Consent** — a separate notice in English and Simplified Chinese, following the app language, kept on the `consent` record. The server refuses health writes without it. Withdrawing under **Account → Data & privacy** deletes every health record, reminder and queued write, and the nudge linked to Water.

### Identity & privacy

- **Web3 identity** — create or restore an in-browser wallet (12/24-word phrase); sign in with a SIWE-style challenge. A **ledger-only** key keeps the auth address uncorrelated with on-chain activity.
- **Device passphrase vault** — recovery-phrase quiz on create; keys wrapped locally with PBKDF2 + AES-GCM instead of plaintext `localStorage`. A forgotten passphrase can be reset on the unlock screen with the recovery phrase; this happens on the device and turns Face ID off.
- **Face ID / Touch ID unlock** — optional WebAuthn PRF biometric unlock per device; auto-prompts on open once enrolled, with the passphrase/button as fallback. An explicit sign-out turns auto-prompt off until next sign-in.
- **Delete account** — **Account → Data & privacy → Delete Account** removes the account and everything it owns. It asks for the device passphrase and the recovery phrase, then confirms once more. The server also needs a fresh challenge signed by the account key, so a session cookie alone cannot delete anything. This device is wiped of that identity; other devices are signed out but keep their local copy until cleared.
- **Theming** — system-aware dark mode meeting **WCAG 2.1 AA** contrast; twelve accents and eight base colors. `src/lib/colors.test.ts` checks that every pair stays readable and that the lists match `ledger.css`. New profiles start with vermilion on paper. Existing profiles keep their selected preset and receive its updated colors across devices.
- **English and Simplified Chinese** — switch under **Account → Preferences**, or open the app with `?lang=en` or `?lang=zh-Hans`. The choice is stored on the device and works offline. Without a saved choice, the app follows the browser language and falls back to English. Names, notes and other text you enter are never translated. Reminder emails and pushes sent by the server stay in English; budget alerts shown by the open app use the selected language.
- **Sessions & privacy** — HttpOnly cookies with sliding rotation, per-device revoke, local-data clear, and opt-in statistics under **Account → Data & privacy**.
- **Encrypted backup** — one pack covering ledger data (the full schedule, not only the viewed month) and account/profile settings (notify email, timezone, Reflections times, theme, accent and base color, nav layout), encrypted with your ledger key, download/restore via **Account → Exports & imports**. Restore keeps the original document ids so linked rows stay connected.
- **CSV export & import** — transactions, schedule events, and to-do lists, covering your full history. Files use the same stored names and values in both languages. Schedule CSV leaves out skipped dates, repeat end dates and budget holds; use an encrypted backup for a complete copy.
- **Encrypted ledger** — amounts, names, categories, notes, titles, holds, and to-dos encrypted client-side; unlocked with your wallet key each session.
- **Offline unlock, reads & writes** — installable app shell + IndexedDB cache opens and unlocks with no connection; daily edits queue already-encrypted and sync once back online. Application chunks for unopened views and Latin fonts are precached. Other font subsets are cached as they are used. The status panel distinguishes local saves, syncing, failures, and verified offline readiness for downloaded records; updates wait for a safe reload. Wallet administration and recurring-series edits require a connection. A locally-restored session with no server confirmation is trusted for 30 days.
- **Budget alerts** — email when a category nears/exceeds its monthly budget; the client evaluates and sends names/amounts, the server only delivers.
- **Transparency** — explains what stays encrypted, what Hushkeibo can see, and what enabling reminders shares. Expand the technical diagrams for hosting roles and stored fields.
- **Guided tour** — Shepherd.js walkthrough per view; a first-sign-in modal offers guided or explore-alone, stored on your profile so it follows you across devices. Replay from the **?** beside any page title or **Account → Take a Tour**.
- **Navigation** — the masthead **Menu** lists four customizable favorites first, followed by grouped pages. Choose your start page under **Account → Navigation**. Open **Search** from the masthead or press Ctrl/Command + K to find records, pages, and settings across wallets and dates. Page URLs work with browser Back and Forward.
- **Two-step deletes** — every delete asks twice: the first press arms the button ("Confirm Delete"), the second performs it, and a second click that lands within 400ms is ignored. Deleting a wallet, a vehicle with records, a Capitals plan with items, a to-do list with tasks, or clearing local data also asks you to type the name first. Archiving an in-use category, marking a paid Capitals item unpaid, restoring an encrypted backup, and discarding offline changes each confirm before they act.
- **Consistent editors** — Escape closes and Enter saves in every dialog, closing one with unsaved edits asks "Discard changes?", a failed save or delete shows its reason inline instead of failing silently, invalid numbers are flagged rather than turned into 0, and a short notice confirms each save or delete (adding "syncs when online" while offline).
- **One layout grid** — the app and the public site share four width tiers (phone ≤639px, tablet 640–1023px, laptop 1024–1279px, desktop ≥1280px) and a 4px spacing scale (`--sp-1`…`--sp-7`). Content, topbar, rows, and dialogs share one left edge, and hover highlights extend past the text rather than touching it.
- **What's New** — release notes open once per device per app version (see [Versioning](#versioning)); reachable anytime from **Account → What's New**.

### Security

- **End-to-end encryption** — transactions, wallet names/budgets, category trees, event titles/comments/holds, and to-do lists are AES-256-GCM encrypted client-side; the server stores ciphertext plus the plaintext schedule/email metadata reminders need.
- A recurring expense's `seriesKey` is HMAC-SHA256 under a key derived from your wallet signature — not a plain hash the server could dictionary-attack from fields it already has.
- Budget-alert emails only leave the browser when alerts are on and a notify email is set, checked client-side before sending.
- The sign-in challenge is validated against the exact SIWE message shape, blocking a malicious server from substituting the key-derivation message as a login prompt.
- Ownership uses opaque `accountId`; the SIWE address stays on `users` for login only. New document ids are random ObjectIds.
- Signature verification, Mongo-backed rate limiting (in-memory fallback), security headers (CSP allow-lists the inline boot script by hash), and a swept in-memory profile cache.

## Tech stack

| Layer    | Stack                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Runtime  | [Bun](https://bun.sh)                                                                                                      |
| API      | [Hono](https://hono.dev) + Zod validation                                                                                  |
| Database | [MongoDB](https://www.mongodb.com)                                                                                         |
| Frontend | React 19, TanStack Query, ethers v6                                                                                        |
| Styling  | Custom theme CSS (`ledger.css`, WCAG AA) and self-hosted Zen Kaku Gothic Antique                                           |
| Loading  | [ldrs](https://uiball.com/ldrs) trefoil spinner                                                                            |
| Motion   | [anime.js](https://animejs.com) v4                                                                                         |
| Tours    | [Shepherd.js](https://shepherdjs.dev)                                                                                      |
| Diagrams | [Mermaid](https://mermaid.js.org) 12 (Transparency view, dagre layout)                                                     |
| Deploy   | [Vercel](https://vercel.com) hosting + opt-in Analytics/Speed Insights only; cron via [cron-job.org](https://cron-job.org) |
| PWA      | `public/manifest.webmanifest` + `public/sw.js` (copied into `dist/` on build)                                              |
| Tooling  | TypeScript (`tsc --noEmit`) + [knip](https://knip.dev) (dead code detection)                                               |

## Project structure

```
api/index.ts              # Vercel serverless entry (re-exports bundled handler)
src/
├── index.ts              # Bun dev/prod server (API + SPA)
├── index.html
├── vercel-api.ts         # API bundle source (built → api/handler.js)
├── api/
│   ├── app.ts            # Hono app + error handler
│   ├── lib/              # auth, cache, email, push, reminders, reminder-details, pagination,
│   │                     # recurring-expenses, nudges, reflections, budget-alerts, expense-delete-scope,
│   │                     # expense-update, money, ids, serialize, errors
│   ├── middleware/       # session, rate-limit (Mongo + memory fallback), security, db
│   └── routes/           # auth, users, profile, wallets, categories,
│                         # expenses, events, todo-lists, nudges, capital-plans, vehicles,
│                         # health-records, consent, budget-alerts, push, fx, cron
├── db/                   # MongoDB client, collections, indexes, URI resolver
├── schemas/              # Zod schemas (shared API validation)
├── lib/                  # i18n (messages in both languages), glyphs, recurring, schedule, timezone, budget-alerts, security-headers,
│                         # delete-scope, account-retention, nudge, level, health, version, accents, surfaces,
│                         # auth-message, legal, support-links (shared); i18n/legal-text holds the Terms and Privacy Policy
└── frontend/
    ├── app/              # Root, LedgerApp
    ├── auth/             # wallet sign-in, device vault, backups, account menu, session UI
    ├── assets/           # logo
    ├── charts/           # SVG charts (donut, trend, MoM bars)
    ├── components/       # Brand, ThemeToggle, Wallets, pickers, shared UI (ConfirmDialog, AddExpenseModal),
    │                     # Feedback (toasts + imperative confirm host), Navigation (grouped menu), PageSearch
    ├── lib/
    │   ├── budget/         # in-tab budget-alert notifications
    │   ├── crypto/         # E2EE codec, key derivation, unlock flow
    │   ├── insights/       # shared ranked-card model (types, rank) used by Fuel Insights
    │   ├── push/           # Web Push permission + subscription lifecycle
    │   ├── pwa/            # service worker registration + IndexedDB cipher cache
    │   ├── sync/           # offline write queue (outbox, overlay, drain engine)
    │   ├── net/            # connectivity detection, ApiError, offline-failure classification
    │   ├── hooks/          # useLedger, useTheme
    │   ├── animate.ts      # anime.js motion hooks (modals, views, pickers) + shared Escape/dismiss handling
    │   ├── feedback.ts     # toast + imperative confirm store (rendered by components/Feedback.tsx)
    │   ├── tour/           # guided tour steps and runner
    │   ├── whats-new/      # release notes, per-device seen state, auto-show gate
    │   ├── fx.ts             # currency conversion for Insights
    │   ├── calculator.ts     # tax deduction + category allocation math
    │   ├── stats.ts          # shared transaction classification helpers
    │   ├── theme.ts          # light/dark preference + accent/surface color resolution
    │   ├── piggies.ts        # savings balance model (deposits − withdrawals, targets)
    │   ├── savingsInsights.ts # streaks, pace, projections for Piggies + Insights
    │   ├── fuelInsights.ts    # per-vehicle fuel/power metrics, vocabulary, ranked insights
    │   ├── capitals.ts        # capital plan totals, unpaid/budget remaining, monthly save, templates
    │   ├── capitalTemplates.ts # built-in Capitals templates (marriage, trip, car/house loan)
    │   └── envelope-holds.ts  # schedule ↔ budget hold math
    ├── styles/           # ledger.css (theme tokens + layout), journal.css (shell, rows, dialogs),
    │                     # views.css (page layouts), fonts.css, fonts-zh.css (generated)
    ├── views/            # Calculator, Capitals, Categories, Daily, Exercise, Meals, Nudge, Piggies, Reflections, Schedule, TodoList,
    │                     # Transparency, Vehicles, index.tsx (Overview, Transactions,
    │                     # Budgets, Recurring, Insights)
    └── main.tsx
public/                   # PWA manifest + service worker (copied into dist/ on build)
scripts/                  # MongoDB maintenance (account wipe, stale-user prune, index sync,
                          # supporter grant), the public-site build (build-website.ts) and the
                          # Chinese font subsets (subset-fonts.ts)
build.ts                  # Production build (dist/ + api/handler.js)
```

## Setup

Use Node.js **v24.22.1** for development tools (pinned in `.nvmrc`; GitHub workflows read the same pin). Do not add an `engines.node` field — that overrides `bunVersion` in `vercel.json` and forces the API onto Node, which breaks `import.meta.require`. Bun remains the package manager, build tool, and application runtime, including on Vercel.

With a Node version manager, run `nvm install 24.22.1` and `nvm use 24.22.1`, then verify `node --version`. On Windows PowerShell, use `bun.exe` if script execution policy blocks the `bun.ps1` shim.

```bash
bun install
```

Create a `.env` file in the project root (see `.env.example`):

| Variable                | Required   | Description                                                                                                                              |
| ----------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`           | Yes        | MongoDB connection string                                                                                                                |
| `MONGODB_DB`            | No         | Database name (default: `ledger`)                                                                                                        |
| `APP_ORIGIN`            | Production | Public origin embedded in sign-in messages (required when `NODE_ENV=production` / on Vercel; otherwise falls back to the request origin) |
| `APP_TIMEZONE`          | No         | Server default IANA timezone for cron/reminders (fallback: `Asia/Kuala_Lumpur`)                                                          |
| `CRON_SECRET`           | For cron   | Bearer token for `GET /api/cron/reminders`                                                                                               |
| `RESEND_API_KEY`        | For email  | Resend API key for schedule reminders and budget alerts; reminders need the published templates `we-got-you-covered` and `reminder-now`  |
| `EMAIL_FROM`            | No         | Sender address (default: `Hushkeibo <onboarding@resend.dev>`)                                                                            |
| `VAPID_PUBLIC_KEY`      | For push   | Web Push application server key (generate with `npx web-push generate-vapid-keys`)                                                       |
| `VAPID_PRIVATE_KEY`     | For push   | Web Push private key — pairs with `VAPID_PUBLIC_KEY`                                                                                     |
| `VAPID_SUBJECT`         | For push   | Contact URL for the push services, e.g. `mailto:you@example.com`                                                                         |
| `EXCHANGE_RATE_API_KEY` | For FX     | [ExchangeRate-API](https://www.exchangerate-api.com) key for Insights currency conversion                                                |

### MongoDB

- **Local:** `MONGODB_URI=mongodb://127.0.0.1:27017` (start `mongod` first)
- **Atlas:** use your `mongodb+srv://…` string

On Windows, Bun may fail to resolve `mongodb+srv` DNS; the app auto-converts to a direct connection string at startup.

### Database scripts

```bash
bun run db:indexes       # sync indexes — run once against a fresh database
bun run db:prune-stale   # scripts/prune-stale-users.ts — see below for flags
bun run db:grant-supporter 0x… [--revoke]  # set/clear the account's Supporter chip
bun run db:wipe-account -- --account-id <hex> --dry-run  # wipe one account's data
bun run db:migrate-nudge-at  # one-off: swap plaintext check-in `at` for `seq` (see 6.6.1 deployment)
bun run db:remove-personalization  # one-off: drop retired 7.0.0 Suggestions leftovers
```

Connectivity check: `curl http://localhost:3000/` (expect `200`)

## Database schema

MongoDB database name defaults to `ledger` (`MONGODB_DB`). User-owned documents are keyed by opaque `accountId` (`users._id` hex). The SIWE wallet `address` lives on `users` (and `auth_nonces`) for login only. Every collection also has `_id` (`ObjectId`) and, where noted, `createdAt` / `updatedAt`.

Schemas are defined in `src/schemas/` and wired in `src/db/collections.ts`. Indexes are defined in `src/db/indexes.ts` and synced by `bun run db:indexes` (wired into the Vercel build command) rather than on every connect — a fresh local database needs it run once.

### Collections

| MongoDB collection    | Code key             | Purpose                                                                                                                                                         |
| --------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`               | `users`              | Account profile (codename, notify email and the address confirmed with a code, timezone, reminder/alert prefs, Reflections times and next push, supporter date) |
| `ledger_profiles`     | `ledgerProfiles`     | Per-user UI state (`currentMonth`, `tourPreference`/`toursSeen`, theme/nav layout); `createdAt` is exposed to the client as account age                         |
| `financial_wallets`   | `financialWallets`   | Wallets (currency, funding mode; E2EE financials)                                                                                                               |
| `category_taxonomies` | `categoryTaxonomies` | One document per user — E2EE category tree                                                                                                                      |
| `expenses`            | `expenses`           | Transactions (E2EE amount/sub/note; plaintext metadata)                                                                                                         |
| `events`              | `events`             | Schedule events (E2EE title/comments/holds; plaintext schedule + email for reminders, plus `notifyDetails` while notify is on)                                  |
| `todo_lists`          | `todoLists`          | Named to-do lists (E2EE name/icon/tasks)                                                                                                                        |
| `daily_routines`      | `dailyRoutines`      | Daily routines and Reflections quests (E2EE title/notes/recurrence history/archive day; plaintext `quest` text while its push is on)                            |
| `daily_completions`   | `dailyCompletions`   | One row per routine and period (E2EE done state; plaintext `routineId` + `period`, unique together)                                                             |
| `nudges`              | `nudges`             | Repeating push reminders (E2EE title/description/goal/count; plaintext timing or set `times`, `nextAt` and `notifyDetails` while on)                            |
| `capital_plans`       | `capitalPlans`       | Future-expense planners (E2EE name/template/budget/items)                                                                                                       |
| `vehicles`            | `vehicles`           | Tracked vehicles — car/EV/bike/van (E2EE name/model/plate/odometer/tank)                                                                                        |
| `vehicle_fills`       | `vehicleFills`       | Fuel fills or charges per vehicle (E2EE price/quantity/odometer/station)                                                                                        |
| `health_records`      | `healthRecords`      | Foods, templates, meals, water, sessions, weights and the body profile in one shape (E2EE; plaintext `day` on logs, reminder timing while on)                   |
| `consent`             | `consent`            | Analytics opt-in flag; health notice version with the dates agreed and withdrawn                                                                                |
| `auth_nonces`         | `authNonces`         | Sign-in challenge nonces (TTL on `expiresAt`)                                                                                                                   |
| `sessions`            | `sessions`           | HttpOnly session tokens (hashed; TTL on `expiresAt`)                                                                                                            |
| `reminder_logs`       | `reminderLogs`       | Dedupes sent schedule reminders per occurrence/channel; TTL on `sentAt` (~400 days)                                                                             |
| `budget_alert_logs`   | `budgetAlertLogs`    | Dedupes budget-near-limit delivery; TTL on `sentAt` (~400 days)                                                                                                 |
| `push_subscriptions`  | `pushSubscriptions`  | Web Push endpoints, one row per browser (unique on `endpoint`) — the row _is_ the opt-in                                                                        |
| `rate_limits`         | `rateLimits`         | Shared API rate-limit buckets (`_id` = prefix + client key; TTL on `resetAt`; multi-instance)                                                                   |

### Encryption vs plaintext

| Collection            | Encrypted (client-side)                                                                                       | Plaintext (needed for queries / cron)                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `expenses`            | `payload` (amount, subcategory, note) via `enc`                                                               | `accountId`, `date`, `kind`, `recurring`, `walletId`, `seriesKey` (HMAC under a wallet-derived key, not a plain hash of the other fields), `skipped`, optional `eventId`/`capitalPlanId`               |
| `financial_wallets`   | `payload` (name, income, starting balance, budgets) via `enc`                                                 | `accountId`, `currency`, `fundingMode`, `isDefault`                                                                                                                                                    |
| `category_taxonomies` | `payload` (full `categories[]` tree, incl. optional piggy `target`/`deadline`) via `enc`                      | `accountId`                                                                                                                                                                                            |
| `events`              | `payload` (title, comments, customLabel/Glyph, budget hold fields) via `enc`                                  | `accountId`, `catId`, schedule fields, `notify`, `lead`, optional `expenseId`, and `notifyDetails` (title, hold, comments) only while `notify` is on                                                   |
| `todo_lists`          | `payload` (name, icon, tasks) via `enc`                                                                       | `accountId`                                                                                                                                                                                            |
| `daily_routines`      | `payload` (title, notes, recurrence history, archive day) via `enc`                                           | `accountId`, active reminder time, effective schedule and dispatch state; `quest` (slots, text) only while a quest push is on                                                                          |
| `daily_completions`   | `payload` (done state, time) via `enc`                                                                        | `accountId`, `routineId`, `period` (a day, or a week's Monday); temporary completion flag for reminder delivery; cron clears flags older than two UTC calendar days                                    |
| `nudges`              | `payload` (title, description, goal, unit, today's count) via `enc`                                           | `accountId`, `enabled`, `everyMin`, `windowStart`, `windowEnd`, `times` (set times, when used), `nextAt`, `metOn` (the day the goal was reached), and `notifyDetails` (title, goal line) only while on |
| `capital_plans`       | `payload` (name, templateId, glyph, targetDate, initialBudget, items) via `enc`                               | `accountId`                                                                                                                                                                                            |
| `vehicles`            | `payload` (name, model, plate, glyph, odometerStart, tankCapacity, notes, services[]) via `enc`               | `accountId`, `type`                                                                                                                                                                                    |
| `vehicle_fills`       | `payload` (price, quantity, odometer, station) via `enc`                                                      | `accountId`, `vehicleId`, `date`, `partial`, optional `expenseId`                                                                                                                                      |
| `health_records`      | `payload` (record type, names, nutrients, exercises, weight, body levels) via `enc`, padded in 256-byte steps | `accountId`, `day` on logs, `createdAt`/`updatedAt` cut to the day; `reminder` (topic, times, schedule), `nextReminderAt` and `reminderDone` only while a reminder is on                               |
| `users`               | —                                                                                                             | `address` (SIWE login), notify prefs, `reflectTimes`, `reflectNextAt`, `supporterSince`                                                                                                                |
| `push_subscriptions`  | —                                                                                                             | `accountId`, `endpoint`, `p256dh`/`auth` keys — required verbatim to encrypt each push payload                                                                                                         |
| `sessions`            | —                                                                                                             | `accountId`, hashed token (rotated on renewal), `userAgent`, `ip` — used for the Active Sessions list and rate limiting                                                                                |
| `rate_limits`         | —                                                                                                             | `_id` (limit key), `count`, `resetAt`                                                                                                                                                                  |

Owned collections use opaque `accountId` (`users._id` hex).

Inactive accounts (no login/session activity for over 90 days) can be purged with their data:

```bash
bun scripts/prune-stale-users.ts --dry-run
bun scripts/prune-stale-users.ts --yes
```

The in-app **Transparency** view documents hosting roles, what the server can infer, and the same collections with example field shapes. Its flowcharts are rendered with mermaid 12 using the dagre layout (mermaid 12's default is ELK).

## Development

```bash
bun dev
bun run typecheck  # tsc --noEmit
bun run check      # lint + format check + typecheck + knip (the same steps CI runs) + tests
bun run knip       # unused files/exports/deps
```

There is no automated test suite. Before releasing changes to budgeting, check Calculator replacement, category totals and schedule holds by hand.

Open [http://localhost:3000](http://localhost:3000). The SPA and API share the same origin (`/api/*`).

When `CRON_SECRET` is set in development, the server also polls every 15 minutes for due reminders, due nudges, Daily, Reflections and Health reminders, and recurring expense rows. The poller starts even if Mongo is down at boot; `poll()` reconnects. Email needs `RESEND_API_KEY`, push (reminders and nudges) needs the `VAPID_*` keys — each channel is independent, and recurring materialization runs regardless. Each recurring series is stamped `lastScannedAt` only after it is considered, so a time-budget cut does not bury later series.

### Liveness check

```bash
curl http://localhost:3000/
```

### Versioning

The user-facing version lives in [`src/lib/version.ts`](src/lib/version.ts) as `APP_VERSION`, mirrored by `"version"` in `package.json`. It shows under **Sign Out** in the account menu.

Release notes are a newest-first list in [`src/frontend/lib/whats-new/release-notes.ts`](src/frontend/lib/whats-new/release-notes.ts). Prepend an entry, add its Chinese text to `release-notes-zh.ts`, and bump `APP_VERSION` to re-announce: seen-state is stored per version in `localStorage`, so any device that hasn't seen the new version gets the modal on next load.

A version bump also needs `"softwareVersion"` in the JSON-LD of [`website/index.html`](website/index.html), the footer line of the three pages and `legal.html` in `website/`, and `footer.legal` in [`website/zh-hans.ts`](website/zh-hans.ts). Nothing checks that these match `APP_VERSION`, so search for the old version before releasing. Set `<lastmod>` to the release date in [`public/sitemap.xml`](public/sitemap.xml) and in [`website/sitemap.xml`](website/sitemap.xml) for the pages that changed. `public/sw.js`'s cache-bust string is derived automatically by `build.ts` at build time.

New accounts get the notes too, after the welcome modal and any guided tour finish (welcome → tour → What's New), so they never overlap. To preview during development, delete `ledger:whatsnew:v1` in DevTools → Application → Local Storage and reload, or open **Account → What's New**.

## Authentication

Sign-in is wallet-based and verified on the server:

1. `POST /api/auth/challenge` — server issues a nonce and message to sign
2. Client signs with the wallet (ethers / browser wallet)
3. `POST /api/auth/verify` — server verifies the signature and sets an **HttpOnly** `ledger_session` cookie
4. Authenticated requests use `credentials: include` (no spoofable address header)

Manage sessions under **Account → Data & privacy** (revoke devices, sign out everywhere, clear cookies and local storage). Restore access on a new device with your **12- or 24-word recovery phrase**, then set a **device passphrase** so the key is encrypted on that browser. Re-signing in on a browser that lost its session cookie replaces that browser's prior session rather than duplicating it in Active Sessions (matched by User-Agent).

If Face ID / Touch ID is enrolled for the identity last used on a device, a lapsed session skips straight to that identity's unlock screen with the biometric prompt already firing. This is gated on `ledger:session` in local storage, which sign-out clears.

### Encryption

Ledger data (amounts, categories, notes, titles, holds, to-dos, wallet budgets/income) is encrypted in your browser with **AES-256-GCM**. The key is derived from a wallet signature over a fixed message — it never leaves your device and lives in memory for the session only.

In-app wallet secrets (mnemonic/private key) are wrapped with a **device passphrase** (PBKDF2 + AES-GCM) in `localStorage`, not stored plaintext. Injected browser wallets never store a key locally.

You may be prompted to **unlock** on each visit (device passphrase and/or wallet signature). MongoDB stores ciphertext plus the plaintext metadata queries/cron need — see [Encryption vs plaintext](#encryption-vs-plaintext). Prefer the honest framing **encrypted cloud sync**, not "data stays on your device."

## API overview

| Route                                                                         | Description                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/challenge`                                                    | Start sign-in                                                                                                                                                                                                                    |
| `POST /api/auth/verify`                                                       | Complete sign-in                                                                                                                                                                                                                 |
| `GET /api/auth/me`                                                            | Current session                                                                                                                                                                                                                  |
| `GET /api/auth/sessions`                                                      | List active sessions                                                                                                                                                                                                             |
| `DELETE /api/auth/sessions/:id`                                               | Revoke a session                                                                                                                                                                                                                 |
| `DELETE /api/auth/sessions`                                                   | Revoke all other sessions                                                                                                                                                                                                        |
| `POST /api/auth/logout`                                                       | End current session                                                                                                                                                                                                              |
| `POST /api/auth/clear`                                                        | Revoke all sessions and clear cookie                                                                                                                                                                                             |
| `POST /api/auth/delete-account`                                               | Delete the account and everything it owns. Session plus a fresh signed challenge                                                                                                                                                 |
| `GET/PATCH /api/users/me`                                                     | Codename, notify email, timezone, reminder/alert prefs, Reflections times                                                                                                                                                        |
| `POST /api/users/me/email-code`                                               | Session. Email a 6-digit code to the notify address (limited per account, IP and recipient)                                                                                                                                      |
| `POST /api/users/me/email-verify`                                             | Session. Confirm the code; reminders and alerts go only to a confirmed address                                                                                                                                                   |
| `POST /api/users`                                                             | Create or upsert user profile on first sign-in                                                                                                                                                                                   |
| `GET/PATCH /api/profile`                                                      | Per-user UI state — month, tour progress, theme (accent/surface), nav layout; returns `id`/`createdAt` too                                                                                                                       |
| `CRUD /api/wallets`                                                           | Financial wallets (metadata + E2EE `enc`/`payload` via PATCH)                                                                                                                                                                    |
| `PUT /api/wallets/:id/budgets`                                                | Update encrypted wallet financials (`enc`/`payload`)                                                                                                                                                                             |
| `GET/PUT /api/categories`                                                     | Category taxonomy                                                                                                                                                                                                                |
| `CRUD /api/expenses`                                                          | Transactions (scoped by wallet; cursor list via `limit`/`before`; optional series delete scopes)                                                                                                                                 |
| `CRUD /api/events`                                                            | Schedule events (comments + budget holds live in the E2EE payload; cursor list via `limit`/`before`)                                                                                                                             |
| `CRUD /api/todo-lists`                                                        | TO-DO lists and tasks                                                                                                                                                                                                            |
| `CRUD /api/capital-plans`                                                     | Capitals planners and their line items                                                                                                                                                                                           |
| `CRUD /api/vehicles`                                                          | Tracked vehicles (car/EV/bike/van)                                                                                                                                                                                               |
| `CRUD /api/vehicles/fills`                                                    | Fuel fills or charges (cursor list via `limit`/`before`, filterable by `vehicleId`)                                                                                                                                              |
| `GET /api/health-records`, `PUT/DELETE /api/health-records/:id`               | Session. Health records (E2EE). Writes need health consent, else 412. Cursor list                                                                                                                                                |
| `PUT /api/health-records`                                                     | Session. Up to 200 records at once, for restore and the move to a new encryption key                                                                                                                                             |
| `PUT /api/health-records/:id/reminder-done`                                   | Session. Which of a day's reminder times are already logged                                                                                                                                                                      |
| `PUT/DELETE /api/consent/health`                                              | Session. Agree to the health notice, or withdraw and delete every health record                                                                                                                                                  |
| `GET/PATCH /api/consent`                                                      | Analytics opt-in                                                                                                                                                                                                                 |
| `POST /api/budget-alerts`                                                     | Deliver client-evaluated budget alerts (email; deduped)                                                                                                                                                                          |
| `GET /api/fx/latest/:base`                                                    | Cached FX rates (requires `EXCHANGE_RATE_API_KEY`)                                                                                                                                                                               |
| `GET /api/push/public-key`                                                    | VAPID application server key for browser subscription                                                                                                                                                                            |
| `POST/DELETE /api/push/subscribe`                                             | Register or remove this device's Web Push endpoint                                                                                                                                                                               |
| `GET /api/health`                                                             | Liveness/readiness: pings Mongo and returns `{ ok: true }`                                                                                                                                                                       |
| `GET/POST /api/daily/routines`, `PATCH/DELETE /api/daily/routines/:id`        | Session. Daily routines and Reflections quests (E2EE title/notes/history; optional plaintext `quest` slots and text)                                                                                                             |
| `GET/PUT /api/daily/completions`                                              | Session. Daily completion rows (one per routine and period)                                                                                                                                                                      |
| `PUT /api/daily/routines/:id/reminder`, `PUT /api/daily/completions/reminder` | Session. Initialize scheduling metadata after unlock. Conditional writes preserve newer edits.                                                                                                                                   |
| `GET /api/cron/reminders`                                                     | Auth: `Authorization: Bearer $CRON_SECRET`. Sends due reminders (email, with the per-account hourly quota, + push) due nudges, routines, Reflections quests, meals and workouts (push only), and materializes recurring expenses |
| `GET/POST /api/nudges`, `PATCH/DELETE /api/nudges/:id`                        | Session. Nudges: ciphertext plus plaintext timing and push copy; the server computes `nextAt` in the account timezone. `times` is a sorted `HH:mm` list, or null for an interval; omitting it keeps the saved list               |
| `POST /api/cron/notify-release`                                               | Auth: `Authorization: Bearer $CRON_SECRET`. Body `{ "version": "3.0.0" }`. Broadcasts an "app updated" push — called by CI after a successful deploy                                                                             |

All mutating routes require a valid session cookie. Auth endpoints have stricter rate limits.

## Production (self-hosted)

```bash
bun run build   # static frontend → dist/; API bundle → api/handler.js
NODE_ENV=production bun src/index.ts
```

Set `NODE_ENV=production` so session cookies are marked `Secure` over HTTPS. For Vercel, deploy the build output instead — see below.

## Deploy on Vercel

The API is bundled into `api/handler.js` during `bun run build` so Vercel can resolve TypeScript path aliases at runtime. Scheduled tasks (reminder emails and recurring expenses) are triggered by an external cron job — see [Scheduled tasks (cron-job.org)](#scheduled-tasks-cron-joborg) below.

### Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** for Production and Preview. Both use the same values, so a preview works on the **live database** and its build syncs indexes there. Anything you add, change or delete in a preview is real. To separate them, give Preview its own `MONGODB_DB`.

| Variable                                                   | Description                                                                                                 |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                                              | Atlas `mongodb+srv://…` connection string                                                                   |
| `MONGODB_DB`                                               | Database name (default: `ledger`)                                                                           |
| `APP_ORIGIN`                                               | **Required** public app URL, e.g. `https://hushkeiboapp.nightfuryequinn.app` (embedded in sign-in messages) |
| `APP_TIMEZONE`                                             | Optional — server default IANA timezone for cron/reminders (fallback: `Asia/Kuala_Lumpur`)                  |
| `NODE_ENV`                                                 | `production` (Vercel usually sets this; enables `Secure` session cookies)                                   |
| `CRON_SECRET`                                              | Secret for the cron handler (used by cron-job.org)                                                          |
| `RESEND_API_KEY`                                           | Optional — enable schedule reminder emails and budget-alert emails                                          |
| `EMAIL_FROM`                                               | Optional — verified sender in Resend                                                                        |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Optional — enable Web Push reminders alongside email                                                        |
| `EXCHANGE_RATE_API_KEY`                                    | Optional — enable FX conversion in Insights                                                                 |

**Region:** the API runs in Singapore (`"regions": ["sin1"]` in [`vercel.json`](vercel.json)), beside the MongoDB cluster. If the cluster moves, change both together, along with the location named in the health notice, Terms, Transparency page and website.

**Atlas network access:** allow `0.0.0.0/0` so Vercel's dynamic egress IPs can reach your cluster.

### Deploy

1. Push the repo to GitHub.
2. Import the project at [vercel.com/new](https://vercel.com/new).
3. Framework preset: **Other** (build/output are defined in [`vercel.json`](vercel.json)).
4. Add the environment variables above.
5. Deploy.

CLI alternative:

```bash
bunx vercel login
bunx vercel          # preview deployment
bunx vercel --prod   # production
```

Optional: run `bunx vercel dev` locally to test Vercel routing before deploying.

### Scheduled tasks (cron-job.org)

Vercel is used for **hosting and opt-in Analytics/Speed Insights only** — it does not schedule jobs. Reminders and recurring expenses are triggered solely by [cron-job.org](https://cron-job.org) calling the hosted API.

The reminder handler polls on each run and delivers when the current time falls in an event's window: **remind-at − 15 min ≤ now ≤ remind-at + 15 min**. Set the external job to run **every 15 minutes**. Each poll is batched (document limits + ~22s budget) to stay under the ~30s cron-job.org/Vercel timeout.

1. Create a free account at [cron-job.org](https://console.cron-job.org/signup).
2. **Create cronjob** with:
   - **Title:** e.g. `Hushkeibo reminders`
   - **URL:** `https://hushkeiboapp.nightfuryequinn.app/api/cron/reminders`
   - **Schedule:** every **15 minutes** (cron expression `*/15 * * * *`)
   - **Request method:** `GET`
   - **Request headers:** add `Authorization` with value `Bearer <CRON_SECRET>` (same secret as in Vercel env vars). The header must be named `Authorization`; any other name, or a missing `Bearer `, returns `401`
3. Save and enable the job.

Manual test:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "https://hushkeiboapp.nightfuryequinn.app/api/cron/reminders"
```

Expect `{ "ok": true, "reminders": { ... }, "recurring": { ... } }`.

### Release-update push (CI, not cron-job.org)

`.github/workflows/notify-release.yml` listens for GitHub's `deployment_status` event (sent by Vercel once **Settings → Git → `deployment_status` Events** is on) and, on a successful **Production** deploy, calls `POST /api/cron/notify-release` with the version from `package.json`, broadcasting an "app updated" push to every subscribed device (needs the `VAPID_*` keys; no-ops silently if unset).

Add the same `CRON_SECRET` as a secret of the **Production** environment in GitHub (**Settings → Environments → Production**). The job already sets `environment: Production`, so it can read it.

`github.event.deployment_status.target_url` is Vercel's per-deployment URL, not the production alias — if Vercel Authentication (Deployment Protection) is enabled it 401s before reaching the app. Generate a **Protection Bypass for Automation** token under Vercel Project Settings and add it as `VERCEL_AUTOMATION_BYPASS_SECRET` so the workflow's `x-vercel-protection-bypass` header can get past it.

Manual test:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \
  -d '{"version":"3.0.0"}' \
  "https://hushkeiboapp.nightfuryequinn.app/api/cron/notify-release"
```

### Verify after deploy

1. **Liveness check** — `GET https://hushkeiboapp.nightfuryequinn.app/` should return `200` and serve the app shell.
2. **Sign-in** — open the app, create or restore a wallet, complete the sign-in challenge, and confirm you land in the main UI.
3. **CRUD** — add an expense and a schedule event; refresh and confirm data persists.
4. **Wallets** — create a second wallet, switch between them, confirm transactions stay scoped.
5. **Sessions** — open **Account → Data & privacy**, confirm your device is listed, and test revoke/sign out.
6. **Exports** — download an encrypted backup and/or CSV from **Account → Exports & imports**, then re-import.
7. **Transparency** — confirm hosting, inference, and collection maps render.
8. **Log payment** — create a bill event, use **Log payment**, confirm the expense links back to it.
9. **Budget hold** — enable a hold, confirm Budgets shows **Reserved**, log payment (try changing its date), confirm release; a hold dated before today must not count.
10. **Push notifications** — enable under **Account → Preferences**, confirm the device registers (needs `VAPID_*`; on iOS, add to Home Screen first).
11. **What's New** — confirm notes open on a device that hasn't seen this version, and reopen via **Account → What's New**.
12. **First-run tour prompt** — sign in with a fresh wallet, confirm the welcome modal shows once; test both **I'll explore** and **Show me around** paths, and that the choice persists across reload.
13. **Face ID auto-unlock** — with Face ID enrolled, clear the session cookie (keep local storage) and reload: it should jump to unlock with the OS prompt open. Sign out explicitly and confirm the welcome screen returns with no auto-prompt.
14. **Session dedup** — sign in, clear that browser's `ledger_session` cookie, sign in again, and confirm **Active Sessions** still shows one entry.
15. **Health opt-in** — open **Meals**: only the notice shows until both boxes are ticked. Decline and confirm the rest of the app still works.
16. **Health data** — log a meal and a workout, download an encrypted backup, then turn health off under **Account → Data & privacy** and confirm no `health_records` rows remain for the account. Turn it on again and restore: every record must come back.
17. **Meal reminder** — save a template with a reminder due now: one generic push arrives, and none if that meal is already logged.
18. **Delete account** — with a throwaway account, open **Account → Data & privacy → Delete Account**. A wrong passphrase and another account’s phrase are both refused. After the second confirmation no row with that `accountId` remains, and signing in with the same phrase opens an empty account.

### Serverless notes

- Rate limiting uses the shared Mongo `rate_limits` collection across function instances (in-memory fallback if the DB is unavailable). Profile cache and FX cache remain in-memory per instance.
- Cold starts may add latency on the first request while MongoDB connects; warm instances reuse the cached client.

## Support Hushkeibo

The official hosted app is free with full features, and always will be — nothing below gates the ledger, encryption, exports, or backups. Theming (accent + base colors) is free for every account. **Account → Support Hushkeibo** links to:

- **Tips** — Ko-fi or GitHub Sponsors, one-off or recurring. Supporters can be marked with `bun run db:grant-supporter`, which shows a gradient "Since MM/YY" chip beside their name in the account menu — cosmetic only, it unlocks nothing.

The website has the same tip links on its [Support page](https://hushkeibo.nightfuryequinn.app/offers.html), and paid work on [Commercial & self-hosting](https://hushkeibo.nightfuryequinn.app/services.html). There are no ads or affiliate links.

## License

Hushkeibo is proprietary ([LICENSE](LICENSE)). The repository is public for **transparency and evaluation**.

- **Free to use** on the Licensor's official hosted app (full features), under the [Terms & Conditions](https://hushkeibo.nightfuryequinn.app/terms.html) and [Privacy Policy](https://hushkeibo.nightfuryequinn.app/privacy.html). Your ledger is never shared. Visit and speed statistics (Vercel) are sent only after you turn them on under Data & privacy.
- **Not free to self-host, rebrand, claim as your product, or offer as a competing service.** Those uses need a written commercial agreement (monthly fee, collaboration, or copyright buyout) — see [Commercial and self-hosting](https://hushkeibo.nightfuryequinn.app/services.html) for fixed-price options.
- Contact: [xianzyip8@gmail.com](mailto:xianzyip8@gmail.com)
- Published figures used for Health (2024 Adult Compendium of Physical Activities and others) and food data from Open Food Facts (ODbL) are credited in [NOTICE](NOTICE).

### Public website development

The English pages in `website/` are the source. `bun scripts/build-website.ts` writes the Chinese pages to `website/zh-hans/` from the copy in [`website/zh-hans.ts`](website/zh-hans.ts). Every visible string carries a `data-i18n` key (or `data-i18n-alt`, `data-i18n-content` and so on for an attribute), and the build stops when a string has no key or no translation. Links, anchors and prices must match in both languages; check them by hand.

`terms.html` and `privacy.html` are built, not edited. The same script fills [`website/legal.html`](website/legal.html) from [`src/lib/i18n/legal-text.ts`](src/lib/i18n/legal-text.ts), which the app also shows in its Terms and Privacy Policy dialogs. When the meaning changes, bump `TERMS_VERSION` in [`src/lib/legal.ts`](src/lib/legal.ts); every account is then asked to accept again. The Privacy Policy names each outside service, the cookies and how long data is kept, so update it when any of those change.

The pictures in `website/previews/` are captures of the app with sample data, one per language and theme. The ink-wash scenes in `website/art/` are original drawings made for Hushkeibo.

On every public page, open **Menu** by clicking, tapping, or pressing Enter or Space while it has focus. Escape closes the menu and returns focus to the button. With JavaScript disabled, **Menu** expands inline.

`website/music.ts` plays `website/audio.mp3` with Howler.js on every public page. It starts at 35% on the visitor's first click or key press, because browsers block sound before one, and continues from the same position on the next page. The volume and a pause are remembered.

Lenis smooths wheel and keyboard scrolling and the menu's section links on every public page, except when the visitor asks for reduced motion. The scrollbar is hidden in `website/site.css`.

### Interface text

Every interface string is a pair, `"key": [English, 简体中文]`, in `src/lib/i18n/messages/`. Use `useT()` in components, `t()` elsewhere and `rich()` for inline markup. `{name}` inserts a value and `{n#one|other}` picks an English plural. Known API errors are translated in the client from `api-errors.ts`; the API itself answers in English. Built-in categories are translated only on screen and only while they keep their original name, so stored data, exports and backups are the same in both languages.

Chinese type is bundled as two small subsets that cover the characters in the interface and the public site. After changing Chinese copy, run `bun scripts/subset-fonts.ts <folder>` with the source fonts named in that script; a test fails when a character is missing. Text people type in other characters uses the device's own Chinese font.

### UI motion

The app and public site share Anime.js 4 presets and timing in `src/lib/motion.ts` and `src/lib/animation.ts`. Public sections use 1,100 ms entrances, 125 ms stagger, and 24 px of travel. App sections use 850 ms, 80 ms, and 16 px. Use the faster presets for dialogs, pickers, hints, and live feedback.

- Use `data-animate="fade-up"` on a section heading, card, or a short group of siblings to reveal them in reading order. Other presets include `fade-in`, `fade-down`, `fade-left`, `fade-right`, and `scale-in`.
- Set `data-animate-duration`, `data-animate-delay`, or `data-animate-stagger` in milliseconds to tune a group. Set `data-animate-easing="exit"` for the softer exit curve or `data-animate-once="false"` to replay after leaving the viewport. Public masthead and hero elements can use `data-animate-on="load"`.
- React views already have a reveal scope. Use a stable `data-animate-key` on rows that remount when filtered, or mark a container with `data-animate-skip` during interactive filtering. Use `useEnter`, `useFadeIn`, or `useStagger` for a mounted element or a small group outside that scope, and `useModalMotion` for dialogs and pickers. Keep motion on either a section or its children when both would animate the same content at once.
- Use `counterAnimation` for a visual numeric value with a static accessible equivalent. Keep live financial data, form values, and announcements exact.

Animate opacity and small transforms. Entrances use Anime.js's Web Animations integration where available. Keep content visible until motion starts and usable throughout. Reuse the shared cleanup and reduced-motion handling so a reveal settles on focus, unmount, or a preference change. App route transitions leave the masthead in place and fall back to an incoming animation when a snapshot is unavailable.

Run `bun scripts/build-website.ts` before previewing `website/`. The GitHub Pages workflow builds the site's scripts, legal pages and Chinese pages, and copies the shared fonts and the SIL Open Font License. The PWA precaches Latin and extended Latin fonts and caches other subsets as they are used. Both sites serve the fonts from their own origin.

### 6.6.2 interface update

Daily and Nudge each use one creation action beside the page title. Daily defaults new routines to the selected Today / This week period and names recurrence choices Every day, Selected days, and Weekly. Activity, Archived, and Nudge History expand when needed; searching a historical check-in opens its section and focuses the selected date.

Nudge keeps its habit blooms with one numeric count, a labeled Reminders switch, and month navigation inside History. Turning reminders off still allows check-ins. Reminders follow either an interval inside active hours or a list of set times; changing the account timezone reschedules them. Editors group habit, goal, and reminder settings, keep notification privacy information visible, and fill the screen on phones. Shared action hints, keyboard selection states, focus fills, and dialog stacking are consistent across pages; closing nested dialogs returns focus to the original control.

This release adds no database or backup migration. Installations upgrading from before 6.6.1 still need the storage migration below. Update the app and public site together so their version displays both read 6.6.2.

### 6.6.1 storage and deployment

Staying unlocked across reloads is **opt-in per device** (Preferences → Stay unlocked on this device; flag `ledger:keep-unlocked`). When on, the non-extractable ledger and series keys are stored in IndexedDB for twelve hours after a successful unlock, without sliding renewal. Non-extractable only stops page scripts exporting them — the browser still writes the key material into the profile's storage files, so anyone who copies the profile in that window can decrypt the account. Rows saved before the opt-in existed are deleted on the next load. Expired rows are swept at boot; sign-out, clear-local-data, turning the switch off and a rejected session remove them. Server login-session lifetimes are unchanged.

Wallet ciphertext now optionally includes `subcategoryBudgets` (`categoryId -> subcategoryId -> amount`). Old wallets default to an empty breakdown. Before 7.0.6, Calculator applied positive parent allocations and kept the saved budget when an allocation was blank or zero. Budget totals and alerts count parent envelopes once. Manual parent edits cannot undercut the stored child total. Allocations on archived parent categories remain stored. Category transfers merge associated amounts and remove them for transfers into income.

`nudge_check_ins` stores account ownership, nudge linkage, local day, a `seq` sort counter (the parent Nudge's revision after the write), and an encrypted event payload. The exact tap time lives inside the payload; the server never stores a clock time. Nudge and check-in payloads are padded to a multiple of 256 bytes. The index is `(accountId, nudgeId, day, seq, _id)` and the history cursor is `day|seq|id`. There is no event TTL. The parent Nudge has a revision counter. Counts and events are committed atomically, so **MongoDB must be an Atlas/replica-set deployment supporting transactions**. Queued Nudge writes hold only ciphertext; the push copy (`notifyDetails`) and `metOn` are rebuilt from it when the write is sent.

Deploy the backend, then run `bun run db:migrate-nudge-at` once (it gives rows written before `seq` a negative `seq`, removes their plaintext `at` — their exact tap time is not recoverable without the key — drops the old `at` indexes and syncs indexes), then ship the frontend. Run it before older clients reconnect: they still send `at`, which the server now ignores.

| Endpoint                                                                | Behavior                                                                                                                        |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/nudges/:id`                                                   | Owned Nudge snapshot and revision                                                                                               |
| `GET /api/nudges/:id/check-ins?month=YYYY-MM&day=YYYY-MM-DD&cursor=...` | Newest first, 50 events per page; day takes precedence over month; opaque continuation cursor                                   |
| `POST /api/nudges/:id/check-ins`                                        | Event ID, day, encrypted event (carries the time), encrypted Nudge update, expected revision; transaction and idempotent replay |
| `PUT /api/nudges/:id/check-ins/:eventId`                                | Restore an event without applying its count again; existing IDs are preserved                                                   |
| `PATCH /api/nudges/:id/check-ins/:eventId`                              | Replace ciphertext during key rotation; identity and ordering stay unchanged                                                    |

Taps on the same Nudge and day join one encrypted queue entry until it is sent, about 1.5 seconds after the last tap or when the app is hidden; taps that cancel out send nothing. Sync rebases its intended adjustment on the latest summary, preserves the original day, and retries conflicts with the same event ID. Deleting a Nudge removes its event history atomically; account purge includes the collection. Backup export walks every history page and fails rather than silently truncating a partial export. Backup format 1 remains compatible through optional Nudge and breakdown fields.

Run `bun run check` and `bun run build` before release.
