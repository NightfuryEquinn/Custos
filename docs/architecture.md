# Architecture

One Bun app serves the React front end and the Hono API. MongoDB stores mostly encrypted data.

## Folders

```
api/            Vercel entry for the API
docs/           These guides
public/         App manifest and service worker
scripts/        Database jobs, website build, font build
website/        Public site
src/
  index.ts      Local and self-hosted server
  api/          Routes, middleware and helpers
  db/           Client, collections, indexes
  schemas/      Zod checks shared by the API
  lib/          Code shared by app, API and website (text, dates, health, level, motion)
  frontend/
    app/        App shell
    auth/       Sign-in, unlock, backup, account
    views/      One file per page
    components/ Shared UI
    charts/     SVG charts
    lib/        Hooks, crypto, offline sync, insights, tour
    styles/     Theme and layout CSS
```

## Sign-in

1. `POST /api/auth/challenge` returns a one-time message.
2. The wallet signs it on the device.
3. `POST /api/auth/verify` checks it and sets an HttpOnly session cookie.

The wallet address is used only to sign in. Records belong to an opaque `accountId`. If a device last used Face ID, a lapsed session goes straight to that prompt. Signing out stops this.

Each push subscription belongs to the device that turned it on. Sign out, remove device, sign out others and clear all delete it. Changes sent from another website are refused (`src/api/middleware/security.ts`).

## Encryption

- Records are encrypted in the browser with **AES-256-GCM**. The key comes from a wallet signature over a fixed message and never leaves the device.
- Recovery phrases are wrapped with the device passphrase (PBKDF2 and AES-GCM). They are never stored as plain text.
- A recurring series ID is an HMAC, so the server cannot guess its content.
- Nudge, check-in and health payloads are padded to 256-byte steps to hide their size.
- **Stay unlocked** keeps non-exportable keys in IndexedDB for 12 hours. Someone who copies the browser profile in that time could still read the account.

Call it **encrypted cloud sync**. Do not say "data stays on your device".

> **Never change** the old "Custos" and "Sched Ledger" key text. Keys are made from it. `frozen-names.test.ts` guards this.

## Database

Default name is `ledger`. Schemas are in `src/schemas/`, collections in `src/db/collections.ts`, indexes in `src/db/indexes.ts`. Run `bun run db:indexes` once on a new database. Vercel builds run it for you. It also fills in fields that old records lack.

### Records

"Readable" is what the server can see. It needs these fields to search, sort or send reminders. All rows also have `accountId` and dates.

| Collection            | Encrypted                                              | Readable                                                                                |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `financial_wallets`   | Name, income, balance, budgets                         | Currency, funding mode, default flag                                                    |
| `category_taxonomies` | Whole category tree                                    | None                                                                                    |
| `expenses`            | Amount, subcategory, note                              | Date, kind, recurring, wallet, series ID, skipped, linked event or plan                 |
| `events`              | Title, comments, custom label, hold                    | Category, schedule, reminder settings, linked expense. Text only while reminders are on |
| `todo_lists`          | Name, icon, tasks                                      | None                                                                                    |
| `daily_routines`      | Title, notes, repeat history                           | Reminder day, time and schedule. Quest text only while its push is on                   |
| `daily_completions`   | Done state, time                                       | Routine, period. A done flag for reminders, cleared after 33 days                       |
| `nudges`              | Title, description, goal, unit, count                  | Timing, next send, day goal was met. Text only while reminders are on                   |
| `nudge_check_ins`     | Count change and exact time                            | Nudge, day, sort number (`seq`)                                                         |
| `capital_plans`       | Everything in the plan                                 | None                                                                                    |
| `vehicles`            | Name, model, plate, odometer, services                 | Type                                                                                    |
| `vehicle_fills`       | Price, quantity, odometer, station                     | Vehicle, date, partial flag, linked expense                                             |
| `health_records`      | Type, names, nutrients, workouts, weight, measurements | Day on logs. Reminder timing while on                                                   |

### Service data

None of this is encrypted by the browser.

| Collection                           | Holds                                                               |
| ------------------------------------ | ------------------------------------------------------------------- |
| `users`                              | Sign-in address, codename, notify email, timezone, reminder choices |
| `ledger_profiles`                    | Theme, layout, current month, tour progress                         |
| `consent`                            | Statistics choice, health notice version and dates                  |
| `auth_nonces`                        | Sign-in challenges. Expire by themselves                            |
| `sessions`                           | Hashed token, browser and IP address. Expire by themselves          |
| `push_subscriptions`                 | One row per browser that allows push                                |
| `reminder_logs`, `budget_alert_logs` | Stop repeat sends. Kept about 400 days                              |
| `rate_limits`                        | Request counters                                                    |

### Nudge check-ins

- The count and its check-in are saved in one transaction. This needs **Atlas or a replica set**.
- Sort order is `day`, `seq`, `_id`. The exact time is only inside the encrypted payload.
- Taps are grouped and sent about 1.5 seconds after the last one. On a conflict, the change is re-applied to the latest count with the same event ID.
- Deleting a nudge deletes its history.

## API

All routes start with `/api`. All need a session, except `/health`, `/push/public-key`, sign-in, logout and cron. Expenses, events and fuel logs page with `limit` and `before`. Daily completions page with `paged=1` and `after`; without `paged` they come whole, for older installs.

| Route                                                             | Use                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| `POST /auth/challenge`, `/auth/verify`                            | Sign in                                                    |
| `GET /auth/me`                                                    | Current session                                            |
| `GET/DELETE /auth/sessions`, `DELETE /auth/sessions/:id`          | List, end all others, end one                              |
| `POST /auth/logout`, `/auth/clear`                                | End this session, or all                                   |
| `POST /auth/delete-account`                                       | Delete everything. Needs a fresh signature                 |
| `POST /users`, `GET/PATCH /users/me`                              | Account settings                                           |
| `POST /users/me/email-code`, `/users/me/email-verify`             | Confirm the notify email                                   |
| `GET/PATCH /profile`                                              | Theme, layout, tour progress                               |
| `/wallets`, `PUT /wallets/:id/budgets`                            | Wallets and budgets                                        |
| `GET/PUT /categories`                                             | Category tree                                              |
| `/expenses`, `/events`                                            | Transactions and schedule                                  |
| `/todo-lists`, `/capital-plans`                                   | To-do lists and big expenses                               |
| `/vehicles`, `/vehicles/fills`                                    | Vehicles and fuel logs                                     |
| `/daily/routines`, `GET/PUT /daily/completions`                   | Routines, quests and ticks                                 |
| `PUT /daily/routines/:id/reminder`, `/daily/completions/reminder` | Set up reminder timing after unlock                        |
| `/nudges`                                                         | Nudges. The server works out the next send                 |
| `GET/POST /nudges/:id/check-ins`                                  | History by `month` or `day`, 50 per page with `cursor`     |
| `PUT/PATCH /nudges/:id/check-ins/:eventId`                        | Restore an event, or replace its encrypted text            |
| `GET/PUT /health-records`, `PUT/DELETE /health-records/:id`       | Health records. Bulk save takes 200. Needs consent, or 412 |
| `PUT /health-records/:id/reminder-done`                           | Mark a reminder as already logged                          |
| `GET/PATCH /consent`, `PUT/DELETE /consent/health`                | Statistics choice and health consent                       |
| `POST /budget-alerts`                                             | Email an alert the app worked out                          |
| `GET /push/public-key`, `POST/DELETE /push/subscribe`             | Push setup                                                 |
| `GET /fx/latest/:base`                                            | Exchange rates                                             |
| `GET /health`                                                     | Server and database check                                  |
| `GET /cron/reminders`, `POST /cron/notify-release`                | Scheduled jobs. Need `CRON_SECRET`                         |

Sign-in routes have stricter rate limits.
