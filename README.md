# Hushkeibo

![Hushkeibo](src/frontend/assets/logo.png)

A private app for money, plans, habits and health. Your records are encrypted on your device. You sign in with a key you hold, so no email or password is needed.

**[Website](https://hushkeibo.nightfuryequinn.app/)** · **[Open the app](https://hushkeiboapp.nightfuryequinn.app)**

> Formerly **Custos**. Some encryption text keeps the old name on purpose. Changing it would lock every existing ledger.

## Features

- **Money**: wallets in 29 currencies, budgets, recurring payments, savings, big-expense plans, insights and a tax-aware calculator.
- **Plans**: calendar, bills with reserved budget, to-do lists, and reminders by email or push.
- **Habits**: daily routines, nudges, reflections and a life level.
- **Health** (off until you turn it on): meals, saved foods, water, exercise, body profile with BMI or measures for people who lift, and progress over any dates.
- **Vehicles**: fuel, charging and service records.
- **Private**: end-to-end encryption, encrypted backup, CSV export, and full account deletion.
- **Everywhere**: installable, works offline, light and dark, English and Simplified Chinese.

More in [docs/features.md](docs/features.md).

## Quick start

You need [Bun](https://bun.sh), Node.js 24.22.1 (see `.nvmrc`) and MongoDB.

```bash
bun install
```

```bash
cp .env.example .env
```

Set `MONGODB_URI` in `.env`, for example `mongodb://127.0.0.1:27017`. Then create the indexes and start:

```bash
bun run db:indexes
```

```bash
bun dev
```

Open [http://localhost:3000](http://localhost:3000). The app and API share this address.

> Nudge check-ins use transactions, so they need a MongoDB replica set or Atlas.

## Commands

| Command             | What it does                               |
| ------------------- | ------------------------------------------ |
| `bun dev`           | Start the app and API with reload          |
| `bun run check`     | Lint, format, types, unused code and tests |
| `bun test`          | Tests only                                 |
| `bun run build`     | Build the app and API                      |
| `bun run typecheck` | Types only                                 |

## Built with

Bun, Hono, MongoDB, React 19, TanStack Query, Zod, ethers, anime.js. Hosted on Vercel.

## Docs

| File                                 | Read it for                                        |
| ------------------------------------ | -------------------------------------------------- |
| [Features](docs/features.md)         | How each page behaves                              |
| [Architecture](docs/architecture.md) | Folders, sign-in, encryption, database, API        |
| [Deploy](docs/deploy.md)             | Settings, Vercel, scheduled jobs, scripts, release |
| [Website](docs/website.md)           | Public site, translations, fonts, motion           |
| [Design](DESIGN.md)                  | Colors, type, spacing, wording                     |

## Support

The hosted app is free with every feature. Tips are welcome through **Account → Support Hushkeibo** or the [Support page](https://hushkeibo.nightfuryequinn.app/offers.html). A tip unlocks nothing.

## License

Hushkeibo is proprietary. The code is public so you can inspect it.

- **Free**: using the official hosted app, under the [Terms](https://hushkeibo.nightfuryequinn.app/terms.html) and [Privacy Policy](https://hushkeibo.nightfuryequinn.app/privacy.html).
- **Needs a written agreement**: self-hosting, rebranding, or offering it as your own service. See [Commercial and self-hosting](https://hushkeibo.nightfuryequinn.app/services.html).

Full terms are in [LICENSE](LICENSE). Data sources are credited in [NOTICE](NOTICE). Contact: [xianzyip8@gmail.com](mailto:xianzyip8@gmail.com).
