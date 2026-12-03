# BDA_Oyuna_Gel

A [Next.js](https://nextjs.org) app with [Payload CMS](https://payloadcms.com) as the backend, backed by Postgres.

## Getting started

1. Create a `.env` file with:

   ```
   PAYLOAD_SECRET=<any random string>
   DATABASE_URL=<postgres connection string>
   # Optional: CDN origin that serves /api/media/*, used in API image URLs
   MEDIA_BASE_URL=https://cdn.example.com
   # Optional: "Continue with Google" (the button is hidden without these)
   GOOGLE_CLIENT_ID=<OAuth client id>
   GOOGLE_CLIENT_SECRET=<OAuth client secret>
   # Optional: emails to players (join confirmation, changed or cancelled games). Without these,
   # emails are only printed to the server log.
   GMAIL_USER=<the Gmail address that sends them>
   GMAIL_APP_PASSWORD=<an App Password for that account, not its normal password>
   # Optional: the site's public address, used in shared links, the sitemap and emails
   NEXT_PUBLIC_SITE_URL=https://bda-next-six.vercel.app
   # On Vercel: any long random string. Vercel Cron sends it to /api/cron/cleanup (vercel.json),
   # the daily job that deletes old logs and phone numbers; without it the job refuses to run.
   CRON_SECRET=<random string>
   # Optional: post every new real game to a Telegram channel (setup: docs/telegram-channel.md)
   TELEGRAM_BOT_TOKEN=<token from @BotFather>
   TELEGRAM_CHANNEL_ID=<@channelname>
   # Optional: phone notifications. Generate once with `npx web-push generate-vapid-keys`; without
   # both keys the profile hides the switch and nothing is sent. The subject is a mailto: or https URL.
   NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public key>
   VAPID_PRIVATE_KEY=<private key>
   VAPID_SUBJECT=mailto:<an address you read>
   ```

   "Oyununuz 2 saata başlayır" (and, after a game, "Oyun bitdi: kimin gəldiyini qeyd edin" to its host)
   needs `/api/cron/reminders` called every 15 minutes with
   `Authorization: Bearer $CRON_SECRET`. Vercel's free plan only runs its cron daily, so use an outside
   scheduler (cron-job.org is free) or a Pro plan.

   The App Password comes from the sending Google account: turn on 2-Step Verification, then
   **Security → App passwords**. The Google sign-in keys above can't send mail. A normal Gmail
   account sends to about 500 recipients a day, plenty for game notifications; use a dedicated
   address (e.g. `oyunagel.bildiris@gmail.com`) rather than a personal one.

   Google sends users back to `/api/auth/google/callback` on the site they signed in from, so every
   origin you use must be listed under **Authorized redirect URIs** in the Google Cloud OAuth client, e.g.
   `http://localhost:3000/api/auth/google/callback` and `https://bda-next-six.vercel.app/api/auth/google/callback`.

2. Install and run:

   ```bash
   npm install
   npm run dev
   ```

- App: [http://localhost:3000](http://localhost:3000)
- Payload admin: [http://localhost:3000/admin](http://localhost:3000/admin)
- Fill the database with sample venues, players and games: `npm run seed`
- Add fresh, labelled example games without resetting data: [safe demo refresh](docs/demo-games.md). `npm run demo:refresh` previews only; `-- --apply` adds examples locally. Never use the destructive seed script against a live database: it refuses to run unless the database is on your machine (or it is a Vercel preview build), and `ALLOW_SEED=1` is the explicit override for a disposable remote one.
- Inspect storage and preview existing retention cleanup: `npm run storage:audit` and `npm run storage:cleanup`. See [storage and retention](docs/storage-and-retention.md) for safe application and cron verification.
- The development seed uses separate sport rosters and marks its games as demos; real ratings exclude those games. See [demo player pools](docs/demo-ratings.md).
- API reference: [docs/api.md](docs/api.md)

## Deploying to Vercel

Admin activity emails: see [central inbox, Gmail forwarding and secure sender setup](docs/admin-email-alerts.md). Alerts are opt-in and have separate credentials from player-facing emails.

Optional Google Analytics: see [setup and consent instructions](docs/analytics.md). Tracking stays off until `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set and visitors accept analytics.

1. Import the repo in Vercel (framework preset: Next.js, no other build settings needed).
2. Add a Blob store under **Storage** and connect it to the project; that sets `BLOB_READ_WRITE_TOKEN`.
   Uploads go to Blob whenever the token is set; without it they are written to `./media`, which
   Vercel's read-only filesystem rejects.
3. Set `PAYLOAD_SECRET`, `DATABASE_URL` and, for Google sign-in, `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET`, and add `https://<your-domain>/api/auth/google/callback` to the OAuth
   client's redirect URIs.

Vercel runs `npm run vercel-build`, which applies pending migrations (`payload migrate`) before
building. Migrations use `DATABASE_URL_UNPOOLED` when it is set (the Neon integration sets it), since
the pooled connection drops the session-level queries a migration needs; the app keeps the pooled one. Preview deployments migrate whatever database their `DATABASE_URL` points at, so give
previews their own database if they shouldn't touch production.

## Structure

| Path                | What it holds                                                   |
| ------------------- | --------------------------------------------------------------- |
| `app/(frontend)`    | Public site: home, `/games`, `/games/past`, `/games/[id]`, `/games/new`, `/games/[id]/edit`, `/teams`, `/teams/[id]`, `/teams/new`, `/teams/join/[code]`, `/leaderboard`, `/venues`, `/venues/[id]`, `/login`, `/profile`, `/users/[id]` |
| `components/`       | Frontend components (CSS Modules); design tokens are in `app/(frontend)/globals.css` |
| `app/(payload)`     | Payload admin panel and its REST/GraphQL routes (generated)       |
| `app/api`           | Custom API routes — games, sports, Google auth                    |
| `collections/`      | Payload collection definitions                                    |
| `lib/`              | Shared server helpers                                             |
| `proxy.ts`          | Sends signed-out visitors from sign-in-only pages to `/login` before they render |
| `scripts/`          | One-off dev scripts (`seed.ts`)                                   |
| `payload.config.ts` | Payload configuration                                             |

## Scripts

| Command                 | Description                                  |
| ----------------------- | -------------------------------------------- |
| `npm run dev`           | Start the dev server                          |
| `npm run build`         | Production build                              |
| `npm start`             | Serve the production build                    |
| `npm run lint`          | Run ESLint                                    |
| `npm test`              | Run the Vitest suite (join tests use `DATABASE_URL`) |
| `npm run seed`          | Reset and fill the database with sample data  |
| `npm run migrate`       | Apply pending database migrations (run it before starting a new version) |
