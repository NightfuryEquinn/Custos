import { Icon } from "@/frontend/components/ui";
import { errorText } from "@/frontend/lib/error-text";
import { getLocale } from "@/lib/i18n";
import { TRANSPARENCY_ZH } from "@/lib/i18n/messages/transparency";
import { useT } from "@/frontend/lib/hooks/useT";
import { ACCOUNT_STALE_DAYS } from "@/lib/account-retention";
import { Calculations } from "@/frontend/components/Calculations";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { useEffect, useId, useRef, useState } from "react";

/*
 * Transparency — read-only data map
 * ─────────────────────────────────
 * Shows how Hushkeibo persists data: collection relationships,
 * E2EE write path, and each document's keys (with example values).
 */

type Field = { key: string; value: string; note?: string };

type CollectionDoc = {
  name: string;
  purpose: string;
  encrypted?: boolean;
  fields: Field[];
};

export const COLLECTIONS: CollectionDoc[] = [
  {
    name: "users",
    purpose: "Wallet identity and notification preferences",
    fields: [
      {
        key: "address",
        value: '"0xabc…"',
        note: "SIWE login address only (unique); prefer a ledger-only key",
      },
      { key: "codename", value: '"Maple Owl"' },
      { key: "notifyEmail?", value: '"you@mail.com"' },
      {
        key: "verifiedEmail?",
        value: '"you@mail.com"',
        note: "address you confirmed with a code; email goes out only while it matches",
      },
      {
        key: "emailVerify?",
        value: "hash / Date",
        note: "hash of the code we emailed you; removed once used",
      },
      { key: "timezone?", value: '"Asia/Kuala_Lumpur"' },
      { key: "emailRemindersEnabled?", value: "true" },
      { key: "budgetAlertsEnabled?", value: "true" },
      {
        key: "notifyChannel?",
        value: '"both"',
        note: "email | push | both; where event reminders and budget alerts go",
      },
      {
        key: "reflectTimes?",
        value: '{ morning: "08:00", night: "21:00" }',
        note: "when Reflections pushes are sent; undefined means these defaults",
      },
      {
        key: "reflectNextAt?",
        value: "ISO date | null",
        note: "next Reflections push; null while no quest has one on",
      },
      {
        key: "supporterSince?",
        value: "ISO date",
        note: "Set only by the grant script; drives a cosmetic chip and gates nothing",
      },
      {
        key: "lastSeenAt?",
        value: "ISO date",
        note: `Accounts inactive for over ${ACCOUNT_STALE_DAYS} days may be deleted`,
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "ledger_profiles",
    purpose: "Per-user UI state (selected month, guided-tour onboarding, navigation)",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "currentMonth", value: '"2026-07"', note: "YYYY-MM" },
      { key: "tourPreference", value: '"guided"', note: "pending | guided | explore" },
      { key: "toursSeen", value: '["shell", "overview"]', note: "tour ids already shown" },
      {
        key: "termsVersion?",
        value: '"2026-09-13"',
        note: "Terms version accepted; undefined means never accepted",
      },
      {
        key: "accent?",
        value: '"moss"',
        note: "Free accent color pick; undefined means default (indigo)",
      },
      {
        key: "navTabs?",
        value: '["overview", "budgets", …]',
        note: "Favorite pages (top of the Menu), in order; undefined means never customized",
      },
      {
        key: "navOrder?",
        value: '["overview", "budgets", …]',
        note: "Page order within each Menu group; undefined means never customized",
      },
      {
        key: "startView?",
        value: '"schedule"',
        note: "Page Hushkeibo opens on; undefined means first favorite on phones, Home elsewhere",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "financial_wallets",
    purpose: "Wallets — income, starting balance, and budgets",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "currency", value: '"MYR"' },
      { key: "fundingMode", value: '"monthly" | "starting"' },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "name, income, startingBalance, budgets, subcategoryBudgets",
      },
      { key: "isDefault", value: "true" },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "category_taxonomies",
    purpose: "Expense / income category tree per user",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "categories[] tree, incl. piggy target/deadline",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "expenses",
    purpose: "Transactions (expense or income)",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "walletId", value: "ObjectId", note: "random ObjectId (no timestamp)" },
      { key: "kind", value: '"expense" | "income"' },
      { key: "date", value: '"2026-07-16"' },
      { key: "recurring", value: "false | interval" },
      { key: "enc", value: "1" },
      { key: "payload", value: "base64 AES-GCM", note: "sub, amount, note" },
      {
        key: "seriesKey?",
        value: "hmac-sha256 hex",
        note: "recurring series id, keyed to your account — not reproducible from the note/subcategory alone",
      },
      { key: "eventId?", value: "ObjectId", note: "optional link to a schedule event (plaintext)" },
      {
        key: "capitalPlanId?",
        value: "ObjectId",
        note: "optional link to a Capitals plan when savings is assigned (plaintext)",
      },
      { key: "skipped?", value: "false", note: "soft-delete for recurring cron" },
      {
        key: "lastScannedAt?",
        value: "ISO date",
        note: "cron scan cursor for posting recurring rows — oldest/never-scanned first",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "events",
    purpose: "Calendar events and reminders",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "title, comments, customLabel/Glyph, budget hold fields",
      },
      { key: "catId", value: '"bill" | "custom" | …' },
      { key: "date", value: '"2026-07-20"' },
      {
        key: "endDate? / endTime?",
        value: "multi-day span bounds",
        note: "inclusive last day; end clock on timed spans",
      },
      { key: "allDay / time / repeat", value: "schedule metadata" },
      { key: "exceptDates? / until?", value: "recurrence exceptions / end date" },
      { key: "notify / lead", value: "reminder settings (plaintext for cron)" },
      {
        key: "email?",
        value: '"you@mail.com"',
        note: "legacy per-event field; delivery uses users.notifyEmail",
      },
      {
        key: "notifyDetails?",
        value: "title, hold, comments",
        note: "readable copy for email/push while notify is on — deleted when notify is off",
      },
      {
        key: "expenseId?",
        value: "ObjectId",
        note: "optional link when a bill payment was logged",
      },
      {
        key: "lastScannedAt?",
        value: "ISO date",
        note: "cron scan cursor for reminder delivery — oldest/never-scanned first",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "todo_lists",
    purpose: "Named task lists",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      { key: "payload", value: "base64 AES-GCM", note: "name, icon, tasks[]" },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "daily_routines",
    purpose: "Recurring checklist routines for the Routine page, and the quests in Reflections",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "title, notes, recurrence history, archive day and reminder preference",
      },
      {
        key: "Reminder schedule",
        value: "Local time and recurrence",
        note: "The server uses active reminder timing and dispatch state to send a generic push.",
      },
      {
        key: "quest?",
        value: '{ slots: ["morning"], text: "Be patient" }',
        note: "a quest's words and when to send them; plaintext, only while its push is on",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "daily_completions",
    purpose:
      "One row per routine and period, so a checkbox can be set again without creating a second row; points and streaks are worked out on your device from these rows",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      {
        key: "routineId",
        value: '"64b6…"',
        note: "which routine; plaintext so the row can be unique",
      },
      {
        key: "period",
        value: '"2026-10-09"',
        note: "first day of the period: the day, the Monday of a week or two, or the 1st of a month; plaintext",
      },
      { key: "enc", value: "1", note: "E2EE version" },
      { key: "payload", value: "base64 AES-GCM", note: "done or not, and when" },
      {
        key: "reminderDone",
        value: "Boolean",
        note: "Lets the server skip a completed occurrence. The reminder poll clears flags 33 days after the period starts.",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "nudges",
    purpose:
      "Repeating push reminders with a daily goal; the schedule and the notification text sit in the clear so the server can send one while Hushkeibo is closed",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "title, description, goal, unit, step, daily totals and today's count",
      },
      {
        key: "enabled · everyMin · windowStart · windowEnd",
        value: 'true · 90 · "08:00" · "22:00"',
        note: "on or off, how often, and the hours it may notify; plaintext",
      },
      {
        key: "times?",
        value: '["08:00", "13:00"]',
        note: "set reminder times that replace the interval, so the server knows when to send; plaintext",
      },
      { key: "nextAt", value: "ISO date", note: "next send time; null while off; plaintext" },
      { key: "revision?", value: "number", note: "counter used to order check-in changes" },
      {
        key: "notifyDetails",
        value: "{ title, body }",
        note: "the notification text: title, goal and description; plaintext, only while on",
      },
      { key: "metOn", value: '"2026-10-09"', note: "the day the goal was reached; plaintext" },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "nudge_check_ins",
    purpose: "Permanent Nudge check-in journal; removed with the Nudge or account",
    encrypted: true,
    fields: [
      {
        key: "accountId / nudgeId",
        value: "opaque account and Nudge IDs",
        note: "ownership and linkage; plaintext",
      },
      {
        key: "day / seq",
        value: "local date / counter",
        note: "original check-in day and a sort counter; plaintext for ordered history, no clock time",
      },
      {
        key: "enc / payload",
        value: "1 / base64 AES-GCM",
        note: "exact time, intended adjustment, applied adjustment, resulting count, goal and unit snapshots; padded to hide length",
      },
      { key: "at?", value: "ISO time", note: "legacy readable timestamp on pre-migration rows" },
    ],
  },
  {
    name: "capital_plans",
    purpose:
      "Future-expense planners (marriage, trips, loans, custom) with total budget, monthly save, and a pot of savings assigned via linked transactions; paying line items draws down that pot",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "name, templateId, glyph, targetDate, initialBudget, items[]",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "vehicles",
    purpose: "Tracked vehicles — car, EV, bike, or van",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "type", value: '"car" | "ev" | "bike" | "van"' },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "name, model, plate, glyph, odometerStart, tankCapacity, notes, services[]",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "vehicle_fills",
    purpose: "Fuel fills or charging sessions for a vehicle",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "vehicleId", value: "ObjectId" },
      { key: "date", value: '"2026-07-16"' },
      { key: "partial", value: "false", note: "true when the tank/battery was not filled to full" },
      { key: "expenseId?", value: "ObjectId", note: "optional link once Log to ledger runs" },
      { key: "enc", value: "1", note: "E2EE version" },
      { key: "payload", value: "base64 AES-GCM", note: "price, quantity, odometer, station" },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "health_records",
    purpose:
      "Foods, meal plans, workout templates, meals, water, workouts, weights, body measurements and the body profile; the type is encrypted, though a reminder shows that a record is a meal plan",
    encrypted: true,
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      {
        key: "day?",
        value: '"2026-12-27"',
        note: "date of a meal, workout, weight, set of body measurements or water amount; plaintext, absent on everything else",
      },
      { key: "enc", value: "1", note: "E2EE version" },
      {
        key: "payload",
        value: "base64 AES-GCM",
        note: "record type, names, nutrients, exercises, weight, measurements, body levels; padded in 256-byte steps",
      },
      {
        key: "reminder?",
        value: "{ topic, times, schedule }",
        note: "that it is for meals, and when; plaintext, only while the reminder is on",
      },
      {
        key: "nextReminderAt?",
        value: "ISO date",
        note: "next send time; plaintext, only while the reminder is on",
      },
      {
        key: "reminderDone?",
        value: '{ day, times: ["08:00"] }',
        note: "which of that day's reminders are already logged, so they are not sent; cleared after two UTC calendar days",
      },
      { key: "createdAt / updatedAt", value: "ISO dates", note: "cut to the day, no clock time" },
    ],
  },
  {
    name: "consent",
    purpose: "Your choices about analytics and health data",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      {
        key: "analyticsOptedIn?",
        value: "false",
        note: "visit and speed statistics; nothing is sent until you turn them on",
      },
      {
        key: "healthVersion? / healthAt?",
        value: '"2026-12-27" / ISO date',
        note: "the health data notice you agreed to, and when",
      },
      {
        key: "healthWithdrawnAt?",
        value: "ISO date",
        note: "when you withdrew; kept as proof of your choice",
      },
      { key: "createdAt / updatedAt", value: "ISO dates" },
    ],
  },
  {
    name: "auth_nonces",
    purpose: "One-time SIWE / sign-in challenges",
    fields: [
      { key: "address", value: '"0xabc…"' },
      { key: "nonce", value: "random string" },
      { key: "message", value: "sign-in message" },
      { key: "expiresAt", value: "Date" },
      { key: "usedAt?", value: "Date" },
      { key: "createdAt", value: "Date" },
    ],
  },
  {
    name: "sessions",
    purpose: "Authenticated browser sessions",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "opaque users._id" },
      {
        key: "address?",
        value: '"0xabc…"',
        note: "legacy sessions keyed by address only until backfill",
      },
      { key: "tokenHash", value: "hashed cookie token (expiry slides; the cookie value stays)" },
      {
        key: "prevTokenHash? / prevTokenValidUntil?",
        value: "hash / Date",
        note: "grace window for sessions rotated before renewal stopped changing the cookie",
      },
      {
        key: "deviceId?",
        value: "device cookie id",
        note: "scopes same-device sign-in so a different browser on this phone is left alone",
      },
      { key: "userAgent / ip", value: "client metadata" },
      { key: "createdAt / lastSeenAt / expiresAt", value: "Dates" },
      { key: "revokedAt?", value: "Date" },
    ],
  },
  {
    name: "push_subscriptions",
    purpose: "Web Push endpoints — one row per browser; the row is the opt-in",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "endpoint", value: "https://…", note: "unique; FCM, Mozilla, or Apple push host" },
      {
        key: "keys.p256dh / keys.auth",
        value: "base64",
        note: "required verbatim to encrypt each push payload",
      },
      { key: "deviceId?", value: "device cookie id" },
      { key: "userAgent?", value: "client metadata" },
      { key: "createdAt / lastSeenAt", value: "ISO dates" },
    ],
  },
  {
    name: "reminder_logs",
    purpose: "Dedupes sent event reminders per occurrence and channel (email and push)",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      { key: "eventId", value: "ObjectId" },
      { key: "occurrenceIso", value: "ISO datetime" },
      {
        key: "lead",
        value: '"1d" | "at" | "span"',
        note: "one row per reminder kind — the chosen lead, the always-on at-event send, and multi-day ongoing sends are logged separately",
      },
      { key: "email", value: '"you@mail.com"', note: "account notify address at send time" },
      { key: "channels?", value: '["email","push"]', note: "absent on pre-push rows (email-only)" },
      { key: "sentAt", value: "Date", note: "TTL index (~400 days)" },
    ],
  },
  {
    name: "budget_alert_logs",
    purpose: "Deduplicates budget alert emails (the browser decides when to send an alert)",
    fields: [
      { key: "accountId", value: '"64b6…"', note: "users._id hex (opaque)" },
      {
        key: "userAddress?",
        value: '"0xabc…"',
        note: "legacy ownership key; unset after backfill",
      },
      { key: "walletId / categoryId", value: "ids" },
      { key: "month", value: '"2026-07"' },
      { key: "level", value: '"warning" | "exceeded"' },
      {
        key: "email / channels? / sentAt",
        value: "delivery record",
        note: "TTL index (~400 days) on sentAt",
      },
    ],
  },
  {
    name: "rate_limits",
    purpose: "Shared API rate-limit buckets across serverless instances",
    fields: [
      { key: "_id", value: '"global:1.2.3.4"', note: "prefix + client key" },
      { key: "count", value: "12" },
      { key: "resetAt", value: "Date", note: "TTL index expires the bucket" },
    ],
  },
];

const RELATIONSHIP_CHART = `flowchart TB
  subgraph Client["Browser client"]
    direction TB
    UI["React UI<br/>menu · search"]
    Key["In-memory ledger key<br/>from wallet signature"]
    LS["Browser storage<br/>device settings and local data"]
    UI --> Key
    UI --> LS
  end

  subgraph API["API / MongoDB"]
    direction TB
    Users["users"]
    Profile["ledger_profiles"]
    Wallets["financial_wallets<br/>enc + payload"]
    Cats["category_taxonomies<br/>enc + payload"]
    Exp["expenses<br/>enc + payload"]
    Ev["events<br/>enc + payload"]
    Todos["todo_lists<br/>enc + payload"]
    Caps["capital_plans<br/>enc + payload"]
    Vehicles["vehicles<br/>enc + payload"]
    Fills["vehicle_fills<br/>enc + payload"]
    Routines["daily_routines<br/>enc + payload · quest push text in the clear"]
    Completions["daily_completions<br/>routineId · period · enc + payload"]
    Nudges["nudges<br/>enc + payload · timing and push text in the clear"]
    CheckIns["nudge_check_ins<br/>nudgeId · day · seq · enc + payload"]
    Health["health_records<br/>enc + payload · day and reminder times in the clear"]
    Consent["consent"]
    Auth["auth_nonces · sessions"]
    Push["push_subscriptions"]
    Logs["reminder_logs · budget_alert_logs"]
    RateLimits["rate_limits<br/>infra-scoped, not user-owned"]
    Users --> Profile
    Users --> Wallets
    Users --> Cats
    Users --> Exp
    Users --> Ev
    Users --> Todos
    Users --> Caps
    Users --> Vehicles
    Users --> Fills
    Users --> Routines
    Routines --> Completions
    Users --> Nudges
    Nudges --> CheckIns
    Users --> Health
    Users --> Consent
    Users --> Auth
    Users --> Push
    Vehicles --> Fills
    Fills -.->|"optional link"| Exp
    Ev --> Logs
    Wallets --> Logs
  end

  Client -->|"session cookie"| API
  Key -.->|"AES-256-GCM"| Wallets
  Key -.->|"AES-256-GCM"| Cats
  Key -.->|"AES-256-GCM"| Exp
  Key -.->|"AES-256-GCM"| Ev
  Key -.->|"AES-256-GCM"| Todos
  Key -.->|"AES-256-GCM"| Caps
  Key -.->|"AES-256-GCM"| Vehicles
  Key -.->|"AES-256-GCM"| Fills
  Key -.->|"AES-256-GCM"| Routines
  Key -.->|"AES-256-GCM"| Completions
  Key -.->|"AES-256-GCM"| Nudges
  Key -.->|"AES-256-GCM"| CheckIns
  Key -.->|"AES-256-GCM"| Health
`;

const E2EE_CHART = `flowchart TB
  Private["Private Details<br/>Amounts, Notes, And Wallet Names"]
  Metadata["Readable Details<br/>Dates, Types, And Reminder Settings"]
  Enc["AES-256-GCM encrypt<br/>with ledger key"]
  Doc["Mongo Document<br/>Encrypted Payload And Readable Fields"]
  DB[("MongoDB")]
  DbOut["Fetch document"]
  Decr["AES-256-GCM decrypt<br/>in browser"]
  Ready["UI sees plaintext<br/>E2EE fields stay ciphertext on server"]

  Private --> Enc --> Doc --> DB
  Metadata --> Doc
  DB --> DbOut --> Decr --> Ready
`;

/** Hosting and scheduler roles — free-tier stack (vertical for readability). */
const SYSTEM_CHART = `flowchart TB
  Browser["Browser<br/>unlock · encrypt · PWA cache"]
  Vercel["Vercel Hobby<br/>host SPA + API<br/>Analytics if you opt in"]
  Atlas[("MongoDB Atlas M0<br/>ciphertext + metadata")]
  Cron["cron-job.org<br/>HTTP poll every ~15 min"]
  Resend["Resend<br/>reminder / alert email"]
  PushSvc["FCM · APNs · Mozilla<br/>Web Push delivery"]
  Food["Open Food Facts<br/>food lookups you ask for"]

  Browser -->|"HTTPS session"| Vercel
  Browser -->|"search text or barcode only"| Food
  Vercel -->|"read/write docs"| Atlas
  Cron -->|"GET /api/cron/reminders"| Vercel
  Vercel -->|"send email"| Resend
  Vercel -->|"send push"| PushSvc
`;

/** Show technical text in the active language. */
const tech = (text: string) => (getLocale() === "en" ? text : (TRANSPARENCY_ZH[text] ?? text));

/** Translate the quoted labels inside a Mermaid chart. */
const localizeChart = (chart: string) =>
  chart.replace(/(?<=")[^"\n]+(?=")/g, (label) => label.split("<br/>").map(tech).join("<br/>"));

/** Read the current color theme for Mermaid. */
function readTheme(): "dark" | "neutral" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "neutral";
}

function MermaidDiagram({ chart, label }: { chart: string; label: string }) {
  const t = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    /** Render (or re-render) the Mermaid SVG into the host. */
    const render = async () => {
      try {
        setLoading(true);
        const mermaid = (await import("mermaid")).default;
        if (cancelled) return;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: readTheme(),
          fontFamily: getComputedStyle(document.documentElement)
            .getPropertyValue("--font-body")
            .trim(),
          // mermaid 12 defaults to ELK; dagre keeps the previous flowchart look
          layout: "dagre",
          flowchart: { curve: "basis", htmlLabels: true, padding: 12 },
        });
        const id = `mmd-${reactId}-${Math.random().toString(36).slice(2, 8)}`;
        /* Measured inside the host: text styles differ elsewhere, and labels would be cut off. */
        const { svg } = await mermaid.render(id, chart, host);
        if (cancelled || !hostRef.current) return;
        hostRef.current.innerHTML = svg;
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(errorText(err, t("transparency.diagramFailed")));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void render();

    const obs = new MutationObserver(() => {
      void render();
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      cancelled = true;
      obs.disconnect();
    };
  }, [chart, reactId, t]);

  return (
    <div className="transparency-diagram" role="img" aria-label={label}>
      {loading ? <LoadingBloom label={t("transparency.rendering")} size="sm" /> : null}
      {error ? <p className="transparency-error">{error}</p> : null}
      <div ref={hostRef} className="transparency-mermaid" />
    </div>
  );
}

function CollectionCard({ doc }: { doc: CollectionDoc }) {
  const t = useT();
  return (
    <article className="transparency-card" data-animate="fade-up">
      <header className="transparency-card-head">
        <h3>
          <code>{doc.name}</code>
        </h3>
        {doc.encrypted ? (
          <span className="transparency-badge">{t("transparency.e2ee")}</span>
        ) : null}
      </header>
      <p className="transparency-card-purpose">{tech(doc.purpose)}</p>
      <dl className="transparency-kv">
        {doc.fields.map((f) => (
          <div key={f.key} className="transparency-kv-row">
            <dt>
              <code>{tech(f.key)}</code>
            </dt>
            <dd>
              <code>{tech(f.value)}</code>
              {f.note ? <span className="transparency-note">{tech(f.note)}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

export function Transparency() {
  const t = useT();
  const [showDiagrams, setShowDiagrams] = useState(false);

  return (
    <div className="view transparency-view">
      <section className="panel" data-tour="tour-transparency-intro">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("transparency.private")}</h2>
        </div>
        <p className="panel-sub">{t("transparency.privateBody")}</p>
      </section>

      <section className="panel" data-tour="tour-transparency-infer">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("transparency.visible")}</h2>
        </div>
        <p className="panel-sub">{t("transparency.visibleBody", { ACCOUNT_STALE_DAYS })}</p>
      </section>

      <section className="panel" data-tour="tour-transparency-reminders">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("transparency.reminders")}</h2>
        </div>
        <ul className="transparency-reminders">
          <li>{t("transparency.remindersCalendar")}</li>
          <li>{t("transparency.remindersNudge")}</li>
          <li>{t("transparency.remindersQuest")}</li>
          <li>{t("transparency.remindersHealth")}</li>
          <li>{t("transparency.remindersBudget")}</li>
        </ul>
      </section>

      <Calculations />

      <details
        className="panel editorial-details"
        onToggle={(event) => setShowDiagrams(event.currentTarget.open)}
      >
        <summary>
          {t("transparency.technical")}
          <Icon name="chevD" size={16} />
        </summary>
        <div className="transparency-diagram-stack">
          <section>
            <h2 data-animate="fade-up">{t("transparency.fields")}</h2>
            <p className="panel-sub">{t("transparency.fieldsHint")}</p>
            <div className="transparency-grid">
              {COLLECTIONS.map((doc) => (
                <CollectionCard key={doc.name} doc={doc} />
              ))}
            </div>
          </section>

          <section>
            <h2 data-animate="fade-up">{t("transparency.diagrams")}</h2>
            {showDiagrams && (
              <div className="transparency-diagram-stack">
                <div>
                  <h3 className="transparency-diagram-title" data-animate="fade-up">
                    {t("transparency.hosting")}
                  </h3>
                  <MermaidDiagram
                    chart={localizeChart(SYSTEM_CHART)}
                    label={t("transparency.hostingLabel")}
                  />
                  <p className="panel-sub">{t("transparency.foodLookups")}</p>
                </div>
                <div>
                  <h3 className="transparency-diagram-title" data-animate="fade-up">
                    {t("transparency.relations")}
                  </h3>
                  <MermaidDiagram
                    chart={localizeChart(RELATIONSHIP_CHART)}
                    label={t("transparency.relationsLabel")}
                  />
                </div>
                <div>
                  <h3 className="transparency-diagram-title" data-animate="fade-up">
                    {t("transparency.writePath")}
                  </h3>
                  <MermaidDiagram
                    chart={localizeChart(E2EE_CHART)}
                    label={t("transparency.writePathLabel")}
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}
