# Deploy

The app runs on Vercel. The website runs on GitHub Pages. [cron-job.org](https://cron-job.org) starts the scheduled jobs.

> **Previews use the live database.** Production and Preview share the same settings, so any change in a preview is real. To separate them, give Preview its own `MONGODB_DB`.

## Settings

| Variable                                                 | Needed for      | Notes                                                             |
| -------------------------------------------------------- | --------------- | ----------------------------------------------------------------- |
| `MONGODB_URI`                                            | Everything      | Local or Atlas address                                            |
| `MONGODB_DB`                                             | Optional        | Default `ledger`                                                  |
| `APP_ORIGIN`                                             | Production      | `https://hushkeiboapp.nightfuryequinn.app`. Shown when signing in |
| `NODE_ENV`                                               | Production      | `production` makes cookies secure. Vercel sets it                 |
| `APP_TIMEZONE`                                           | Optional        | Default `Asia/Kuala_Lumpur`                                       |
| `CRON_SECRET`                                            | Scheduled jobs  | Any long random text                                              |
| `RESEND_API_KEY`                                         | Email           | Needs the templates `we-got-you-covered` and `reminder-now`       |
| `EMAIL_FROM`                                             | Optional        | A sender verified in Resend                                       |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Push            | Make keys with `npx web-push generate-vapid-keys`                 |
| `EXCHANGE_RATE_API_KEY`                                  | Currency change | From [ExchangeRate-API](https://www.exchangerate-api.com)         |

Do not add `engines.node` to `package.json`. It moves the API from Bun to Node and breaks it.

## Vercel

1. Import the repo at [vercel.com/new](https://vercel.com/new). Choose the **Other** preset.
2. Add the settings above.
3. In Atlas, allow `0.0.0.0/0`, because Vercel addresses change.
4. Deploy.

The API runs in Singapore, beside the database (`regions` in [`vercel.json`](../vercel.json)). If the database moves, change the region too. Also change the location named in the health notice, Terms, Transparency page and website.

## Scheduled jobs

Create one job at cron-job.org:

- **URL**: `https://hushkeiboapp.nightfuryequinn.app/api/cron/reminders`
- **Every**: 15 minutes
- **Method**: `GET`
- **Header**: `Authorization` with the value `Bearer <CRON_SECRET>`

It sends reminders and adds recurring expenses. An event reminder goes out within 15 minutes of its time. Test it:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" "https://hushkeiboapp.nightfuryequinn.app/api/cron/reminders"
```

Expect `"ok": true`. A `401` means the header is wrong. In development, the server runs the same job itself when `CRON_SECRET` is set.

## Update push

After each production deploy, `notify-release.yml` tells every subscribed device about the new version.

1. In Vercel, turn on **Settings → Git → `deployment_status` Events**.
2. In GitHub, add `CRON_SECRET` to the **Production** environment.
3. If Vercel Deployment Protection covers the live address, also add `VERCEL_AUTOMATION_BYPASS_SECRET`.

Keep the VAPID keys the same. If they change, a device gets no pushes until the app is next opened on it.

## Database scripts

These change the database in `.env`. Check which one it points to first.

| Command                                               | What it does                                   |
| ----------------------------------------------------- | ---------------------------------------------- |
| `bun run db:indexes`                                  | Create or update indexes, and fill old records |
| `bun run db:prune-stale --dry-run`                    | Count accounts unused for over 90 days         |
| `bun run db:prune-stale --yes`                        | **Delete** them and their data                 |
| `bun run db:wipe-account --account-id <id> --dry-run` | Count one account's data                       |
| `bun run db:wipe-account --account-id <id> --yes`     | **Delete** one account's data                  |
| `bun run db:grant-supporter <address>`                | Show the Supporter chip. `--revoke` removes it |

Two run once, only when upgrading an old database:

- **From before 6.6.1**: deploy the API, run `bun run db:migrate-nudge-at`, then ship the app. Old check-ins lose their exact time.
- **From 7.0.0**: run `bun run db:remove-personalization` to clear the old Suggestions data.

## Release a version

1. Change the version in `src/lib/version.ts` and `package.json`.
2. Add notes at the top of `release-notes.ts` and `release-notes-zh.ts` in `src/frontend/lib/whats-new/`.
3. On the website, change `softwareVersion` in `index.html`, the footers of `index`, `offers`, `services` and `legal.html`, and `footer.legal` in `zh-hans.ts`.
4. Update `<lastmod>` in `public/sitemap.xml` and `website/sitemap.xml`.
5. Search for the old version number. Nothing checks this for you.
6. Run `bun run check` and `bun run build`.

Each device shows the notes once per version. To see them again, open **Account → What's New**.

## Check after deploy

Use a throwaway account.

- [ ] `/api/health` returns `ok`.
- [ ] Sign in. Add an expense and an event. Reload, and both are still there.
- [ ] A second wallet keeps its transactions separate.
- [ ] A bill with a hold shows **Reserved**. **Log payment** releases it.
- [ ] Push turns on in Preferences. On iOS, add the app to the Home Screen first.
- [ ] Download a backup and restore it.
- [ ] Health shows only its notice until both boxes are ticked. Turning it off leaves no `health_records`.
- [ ] Sign out. That device gets no more pushes.
- [ ] A routine reminder sends one push, and none if the routine is already ticked.
- [ ] With Face ID on, clear only the session cookie and reload. The prompt opens by itself.
- [ ] Delete account refuses a wrong passphrase or phrase. Afterwards no rows remain.

## GitHub actions

Each one is fixed to an exact commit, with its version beside it. Dependabot opens a pull request once a month when there is a newer one. Check its notes, then merge.

## Run it yourself

Self-hosting needs a [written agreement](https://hushkeibo.nightfuryequinn.app/services.html).

```bash
bun run build
```

```bash
NODE_ENV=production bun src/index.ts
```
