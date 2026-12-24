# Handoff: teams, fixes and UX work on `Branch-1`

> **Update, 24 December 2026 (player cards and polish).** The newest state; where it disagrees with the text
> below, this wins. Plan and decisions: `docs/cards-and-polish-plan.md`, stages 1–4 built.
> - **Live:** commit `4f214be` is on https://oyunagel.vercel.app (Vercel project `bda-next`, production).
>   CI was green (494 tests, build included). Draft PR for `Branch-1`: #33.
> - **How to deploy (owner's instruction, 24 December):** work only on `Branch-1` and deploy it to `bda-next`.
>   Pushing doesn't deploy. Wait for the `check` job, then create a **production** deployment of that exact
>   commit from Git (1–4 minutes). Never a preview there: previews carry `SEED_SAMPLE_DATA` and `SEED_RESET`.
> - **Stages 1–2:** one drawing for the card on the page and as an image (`components/profile/CardFace.tsx`,
>   `/api/v1/users/{id}/card`), live preview, sharing, level bar.
> - **Stage 3:** cards on the leaderboard, home, profiles, game players and clubs. Lists use `cardsFor` in
>   `lib/cards.ts`; never call `getPublicProfile` per player in a list. A game's MVP is public for games from
>   25 December (`MVP_PUBLIC_FROM` in `lib/mvp.ts`), so the first shows about 1 January 2027.
> - **Stage 4:** `components/create/GameForm.tsx` has two columns, a live `GameCard` (`context="preview"`) and
>   one-tap answers (`QuickPicks`; the host's venues from `recentVenueIds`). The date and time format switches
>   stay (owner's request). "Host" is "Təşkilatçı" in all user text. Club crests and faces: `clubLooks` in
>   `lib/teams.ts`, `components/teams/ClubCrest.tsx`. Link previews: `lib/share-image.tsx`.
> - **Default pictures were wrong:** football showed a tennis court and tennis showed padel. Fixed in
>   `SPORT_META`; the football default is now `/images/arenas/inter-arena.png`.
> - **Not checked:** signed-in pages on the live site (creating and editing a real game included), real phones,
>   iOS Safari, a screen reader. The new pages were looked at with sample data only.
> - **Next:**
>   1. The owner tries "Oyun yarat" signed in, on a phone.
>   2. A native speaker reads the new Azerbaijani text (listed in the commit messages of `fca8945` and `4f214be`).
>   3. Stage 5 (check and measure) waits for the owner's go-ahead; its analytics events need the GA4 ID.
>   4. PR #31 (mobile menu dialog) is open and untested on iOS Safari.
> - **Gotchas:** a cloud container's `DATABASE_URL` can point at a hosted database, so run local commands with
>   `env -u DATABASE_URL` and let CI run the database tests. Quick repeated requests to the live site get a 403
>   "Security Checkpoint" from Vercel (`x-vercel-mitigated: challenge`): that is bot protection, not an outage.

> **Update, 22 October 2026 (review fixes):** a full review (security, backend, UI/UX, database) led to:
> - **Security:** Next 16.4.2 and Payload 3.91 (published advisories; migration
>   `20261022_081608_payload_3_91_reset_password_requested_at`). Payload's own API: venues and user
>   rows are admin-only writes. Google sign-in matches on the Google id. The sign-in redirect compares
>   origins. Security headers are set in `next.config.ts`.
> - **Abuse:** atomic rate limits in `lib/rate-limit.ts` (table `rate_limits`, migration
>   `20261022_082941_rate_limits`) on join/leave/waitlist, create game, create club, uploads and user
>   lookups. Only the host can list players by `gameId`. Deletes lock the game rows.
> - **Club records** take only scores the other side confirmed. The 48h auto-confirm needs someone with
>   an account on the other side (owner's decision).
> - **UX:** the notice badge on the phone menu, readable level badges, the filter reset, the publish
>   button always enabled, a branded 404, a `/teams` skeleton, one-step join, side names and a confirm
>   step on the score, a docked waitlist button, Azerbaijani ordinals, focus after join/confirm.
> - **Since then:** database guards (CHECK constraints, delete rules, unique membership, a
>   `scheduled_at` index, a required venue city), a daily cleanup job (`/api/cron/cleanup`, needs
>   `CRON_SECRET` on Vercel), uncapped profile counts, CI (`.github/workflows/ci.yml`), new uploads kept
>   out of git, one confirmation dialog everywhere, a clearer create form (the date/time format
>   switches stay, at the owner's request), and phone filters behind "Filtr".
> - **Frontend, 29 October:** compact game cards on phones, waitlist on full cards, quiet back links,
>   venues in the laptop header, football defaulting to 10 players; profile charts (`components/profile/StatCharts.tsx`:
>   win/draw/loss bar, goals, last six months from `monthlyPlayed`), a "Forma" column in the standings,
>   and page crossfades via React's `<ViewTransition>` in `app/(frontend)/layout.tsx`. Results use
>   `--color-win/draw/loss` (indigo/grey/orange: green and red fail the colour-blindness check).
> - **Leaderboard:** `/leaderboard?sport=&view=teams` ranks players (`playerStandings` in `lib/records.ts`,
>   the profile's counting rule) or clubs (a club's record is every game it was named on a side of, only
>   scores the other side confirmed) by points, goal difference, goals; `components/teams/Standings.tsx`
>   is the table for it and `/teams`. The header moves to the menu below 1024px to fit "Reytinq".
> - **Features (29 October):** `docs/features-plan.md`, all six stages built (see its status line): page fixes,
>   `/notifications` with a header bell, repeat a game and group links, attendance and reliability, phone
>   notifications and 2-hour reminders, the venue map, venue suggestions and the home page's top 3.
> - **Elo and history (29 October):** `lib/elo.ts` (`replayElo`: per sport, start 1000, K 32, a side is its
>   players' average) replays the counted games on each profile load (`playerElo` in `lib/records.ts`;
>   shortcut noted there). Both profiles show the same stats, an Elo chart per sport and the last 30
>   played games (`playedHistory` in `lib/profile-queries.ts`).
> - **Left out on purpose:** a trigger tying `available_players` to the participant rows (it would turn
>   joins into errors on any game whose counters already drifted; 5 test fixtures would need fixing first).
> - **Before deploying:** `npm run migrate` runs automatically in `vercel-build`; set `CRON_SECRET`. For phone
>   notifications set the three `VAPID_*` variables (README) and call `/api/cron/reminders` every 15 minutes
>   from an outside scheduler (Vercel's free cron is daily only).

> **Update:** PR #14 (everything in §2 below) was merged into `main`. `Branch-1` was restarted from `main`
> and carries the teams phases 3–7 in draft PR #15; §3 says what each added. The game-setup phases 8–10
> (`docs/game-setup-teams-and-players-plan.md`: clubs on the form, remove a player, side links, invites by
> name) are on it too, with migration `20261019_185819_game_invites`. The waitlist for full games (stage 5) is built too, in-app:
> migration `20261019_192039_game_waitlist`, `lib/waitlist.ts`, `promoteWaiting` in `lib/join-game.ts`.

Written at the end of the session of 14 October 2026, so the next session can pick up without
re-deriving anything. Read this first, then `AGENTS.md` (Next 16 with `cacheComponents`; read
`node_modules/next/dist/docs/` before using a Next API).

---

## 1. Ground rules from the owner

- **Work only on `Branch-1`.** Never push to `main`, merge, or rebase it. The owner merges when ready.
- PR [MeetToast5578/BDA_Oyuna_Gel#14](https://github.com/MeetToast5578/BDA_Oyuna_Gel/pull/14) is the
  draft PR for `Branch-1`. Keep it a draft and its description current.
- **Nothing on this branch may touch the live database.** See §5: the live database URL is shared
  with Vercel previews today, so don't add it anywhere new.
- **Never commit secrets.** The owner shared a `.env` with the live values in the previous session;
  don't copy them into files, commits, PR text or logs. `.env*` is git-ignored.
- **Gmail is on hold** until the product owner approves it (§4). Don't ask for or add Gmail
  credentials.
- Each change gets a test that fails on the old code, then passes; and the full check in §6 runs
  before every push.
- Azerbaijani UI strings need a native speaker's read. List new ones in the commit or plan.

---

## 2. What's on the branch (ahead of `main` at `07828b2`)

| Commit | What |
| --- | --- |
| `7e60647` | Teams plan (`docs/teams-and-stats-plan.md`) and the pure team rules (`lib/team-logic.ts`) |
| `e7754b3` | **Security:** Payload's own `/api/games` and `/api/teams` take writes from admins only (hosts could set `status`, `availablePlayers`, a past date). Test: `tests/collection-access.test.ts` |
| `4c2a3fc` | Deeper team rules: `checkSides` (the one invariant every side change must pass), parsers, club hand-over. Plan §5: every existing path the feature touches, with its guard |
| `0d8fe4e` | `docs/fixes-and-ux-plan.md`: staged plan for fixes and UX (its status block is current) |
| `5691543` | **Bug A1:** editing a game resizes it on the locked row, so a join or leave during an edit isn't lost; an edit after kick-off is refused. Test: `tests/edit-game.test.ts` |
| `0072945` | **Bug A2:** deleting an account keeps the past games that person hosted (host becomes null, contact phone cleared). Migration `20261014_093046_keep_past_games_of_deleted_hosts` |
| `b79f259` | Share button and WhatsApp link, link-preview images (`opengraph-image.tsx`), calendar file with a 2-hour reminder (`/api/v1/games/{id}/calendar`, `lib/calendar.ts`) |
| `22efd06` | `sitemap.xml`, `robots.txt`, web app manifest and icons |
| `c295457` | `/games` filters: `date=today|tomorrow|weekend`, `level`, `venue` (API and page) |
| `51b4bd6` | `/venues` and `/venues/{id}` with "Xəritədə aç" and the venue's games |
| `e579069` | Plan status update |
| `49b4908` | Email notifications through Gmail SMTP, **dormant** until configured (§4). Migration `20261014_111042_user_email_notifications` |
| `772faae` | **Rate limits:** join and leave answer 429 `RATE_LIMITED` after 10 requests a minute per user or IP, counted from `join-attempts`. Test: `tests/rate-limit.test.ts` |
| `2c236f5` | **Teams phases 1–2:** migrations `20261014_114826_teams_sides_and_results` (sides backfilled and proved with `checkSides`; scores and games' clubs emptied) and `20261014_115147_join_outcome_side_codes`; sides picked in `claimSpot`; `SIDE_FULL` on edit; side picker and two-column players list |
| `b6814be` | Polish: level/venue filters on the past list, "Silinmiş istifadəçi" for a deleted host, `/api/v1/me/games` no longer logs the prerender bail-out |

**Tests:** 313 passing across 27 files on the latest `Branch-1` (`npx vitest run` against a local
Postgres; see §6).

---

## 3. What to do next

Items 1–3 of the previous list (rate limits, teams phases 1–2, polish) are built. Next:

1. **Teams phases 3–7** are built:
   - phase 3: `lib/sides.ts`, `PATCH /api/v1/games/{id}/sides`, the host's buttons in
     `components/games/PlayersButton.tsx`;
   - phase 4: `lib/results.ts`, the two `/result` routes, `components/games/ResultPanel.tsx`;
   - phase 5: `lib/teams.ts`, `/api/v1/teams/**`, the `/teams` pages;
   - phase 6: clubs on a game (`homeTeamId`, `awayTeamId` in `parseGameForm`, `createGame` and
     `updateGame`, `clubOptions` for the form, `matchupLabel` for the cards).
   - phase 7: `lib/records.ts` (`playerRecords`, `teamRecords`, `recentTeamResults`), `record` and `clubs` on
     the profiles, the standings on `/teams?sport=`, the club's record, `components/profile/RecordPanel.tsx`.
   - phases 8–10 (game setup): `decline-club`, `players/{userId}` (remove) and `invites` routes,
     `lib/invites.ts`, `components/games/{PlayerSearch,HostInvites,DeclineClub}.tsx`,
     `components/profile/PendingInvites.tsx`, the badge in `components/site/Header.tsx`.
2. Nothing is left of the teams plan. Open items are below and in `tasks.md`.
3. `hostSide` on create (the host picks the side they play on) is built too, in the same change as phase 6.
4. **Blocked on the owner:**
   - (the waitlist, stage 5, is built: it tells people in the app, and its email starts going out
     once email is on);
   - turning email on: a dedicated Gmail account with an App Password, `GMAIL_USER` and
     `GMAIL_APP_PASSWORD` in Vercel (never ask for them);
   - Russian and English (stage 7) need D5 (which languages, which URLs); then `lib/i18n/az.ts`, a
     `[locale]` segment, a switcher, `hreflang`;
   - a native-speaker read of the new Azerbaijani strings (listed in each commit and in PR #15);
   - teams plan decisions D1–D12: the code assumes the recommended options.
5. **Owner / ops:**
   - add `https://bda-oyuna-gel.vercel.app/api/auth/google/callback` as a redirect URI in Google Cloud;
   - rotate the database password and the Google client secret (pasted into an earlier chat);
   - confirm stage 0 (Vercel preview fix) and update `docs/fixes-and-ux-plan.md`, which says "Not started";
   - add a Blob token if uploads should work on `bda-oyuna-gel`;
   - run `npm run migrate` before the profile-picture version serves traffic (`20260925_065346`);
   - review and merge draft PR #15; test it on `bda-oyuna-gel`, not a `bda-next` preview (shared live DB).
6. **Optional / unverified:**
   - browser-check the server error text under "Balansla" (server tests cover every refusal, the UI
     message was never looked at);
   - cache `getPublicProfile`; a "starts in 2 hours" email (needs cron and `remindedAt`); a
     `(user_id, created_at)` index on `join-attempts`;
   - club names aren't unique, and the away-club picker lists every club of the sport;
   - the `authorizeHost` comment says 404 for strangers, the code returns 403;
   - not planned: Elo, per-player goals and assists, seasons, club chat, club logos.

---

## 4. Email (built, on hold)

- **How it's wired:**
  - `payload.config.ts` uses `@payloadcms/email-nodemailer` (3.89.0) with Gmail SMTP **only when**
    `GMAIL_USER` and `GMAIL_APP_PASSWORD` are both set. Otherwise Payload just logs
    "Email attempted without being configured".
  - `lib/emails.ts` holds the texts (titles escaped).
  - `lib/notify.ts` has `notify`, which skips users who opted out and never throws; `afterResponse`,
    which uses `after()` and runs the task immediately outside a request; and `participantIds`.
- **What sends:**
  - a join confirmation, with the `.ics` file;
  - when a host changes the time or venue, an email to everyone in the game;
  - when a host deletes an upcoming game, or deletes their account, an email to everyone who joined.
- **Users** have `emailNotifications` (default on) and a switch under "Hesab" on `/profile`.
- **To turn it on later:** use a dedicated free Gmail account. Turn on 2-Step Verification, create an
  App Password, and set both variables in Vercel. The Google sign-in keys can't send mail. A free
  account sends to about 500 people a day.

---

## 5. Vercel and the database

- **`bda-next`** (`prj_0jNsSRGI6zJYapdyk6MSLjkbxnhn`, team `redoze`) is the live site.
  - Pushes never build there: it is deployed by hand.
  - Its `DATABASE_URL` and other variables target production and preview, so a `bda-next` preview
    would still use the live database. Since 24 December `Branch-1` is deployed there, as
    **production only** (see the update at the top).
- **`bda-oyuna-gel`** (`prj_XhiPU2mjlB97OjJ5GYlGPgfHJ799`, same team) is the **public copy of
  `Branch-1`**, at https://bda-oyuna-gel.vercel.app:
  - connected to GitHub, with Branch Tracking set to `Branch-1`: every push to `Branch-1` updates
    that address;
  - `DATABASE_URL` and `PAYLOAD_SECRET` (production and preview) point at the Neon `preview`
    branch (`ep-old-haze-aeykpqkm`), never the live database. The first build ran every
    migration from the baseline (it was empty), and one build ran the seed (48 players, 12 venues,
    137 games); the build command is back to the default;
  - Vercel Authentication is off for this project only, so the link can be shared;
  - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are the live site's OAuth client; Google sign-in
    works once `https://bda-oyuna-gel.vercel.app/api/auth/google/callback` is an authorized
    redirect URI on that client (the owner adds it in Google Cloud);
  - no Blob token, so uploads don't work there.
- The owner was advised to rotate the database password and the Google client secret at some
  point, since they were pasted into an earlier chat.
- `lib/site-url.ts` points previews at their branch URL and production at
  `VERCEL_PROJECT_PRODUCTION_URL`. `NEXT_PUBLIC_SITE_URL` overrides both.

---

## 6. Working setup in a fresh container

```bash
npm ci                                   # works again: the lock file was fixed in 49b4908
pg_ctlcluster 16 main start              # Postgres 16 is installed; start it in every new container
su postgres -c "psql -c \"CREATE USER oyuna WITH PASSWORD 'oyuna' SUPERUSER;\" -c 'CREATE DATABASE oyuna OWNER oyuna;'"   # first time only
export DATABASE_URL=postgres://oyuna:oyuna@localhost:5432/oyuna PAYLOAD_SECRET=local-test-secret
npx payload migrate
npm run seed                             # sample data, local database only
npx tsc --noEmit && npx eslint . && npx vitest run && npm run vercel-build
```

- **Lint:** `npx eslint .` shows 0 errors. The ~20 warnings are unused `payload`/`req` arguments in
  Payload-generated migrations; leave them as generated.
- **Browser checks:**
  - Start the build with `npx next start -p 3100`.
  - Playwright lives at `/opt/node22/lib/node_modules/playwright`. Use
    `chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })`. Don't run
    `playwright install`.
  - To sign in, `POST /api/users/login` with a local test user; the site accepts `payload-token`.

**Gotchas that cost time in the last session:**

- **Stopping servers.** `pkill -f "next start"` (or any pattern that also appears in the same command
  line) kills your own shell. Stop servers in a separate command:
  `ps -eo pid,cmd | awk '$2 ~ /^next-server/ {print $1}' | xargs -r kill`. Then confirm none are
  left before starting a new one. An old server on port 3100 makes the new one fail with
  `EADDRINUSE`, and you end up testing the old build: stale CSS returns 500s, and new routes are
  missing.
- **Turbopack and symlinks.** It refuses a symlinked `node_modules`, so a `git worktree` with a
  linked `node_modules` can't build. To build an older commit: `git stash -u`, build, then
  `git stash pop`.
- **Next's cache in tests.** Functions with `'use cache'` (`findGames`, `findVenues`, …) can't run in
  Vitest. Check them against the running build with `curl` instead.
- **Hidden pages in the DOM.** Next 16 keeps the previous page hidden in the DOM after client
  navigation. In Playwright, count `article:visible`, not `article`, and wait for a heading unique to
  the new page.
- **One-off scripts.** Scripts that need Payload must live inside the repo and run with
  `npx payload run scripts/<file>.ts`. Delete the file afterwards.
- **`after()` outside a request.** It throws when a test calls a route handler directly; use
  `afterResponse` from `lib/notify.ts`.

---

## 7. Map of the new code

| Area | Files |
| --- | --- |
| Team rules (pure) | `lib/team-logic.ts`, `tests/team-logic.test.ts` |
| Edit race fix | `lib/game-queries.ts` (`updateGame`, `editRejection`), `app/api/v1/games/[id]/route.ts` |
| Account deletion | `lib/profile-queries.ts` (`deleteMyAccount`), `components/profile/DeleteAccount.tsx`, `collections/Games.ts` (`host` optional) |
| Sharing and calendar | `components/games/ShareButton.tsx`, `lib/calendar.ts`, `app/api/v1/games/[id]/calendar/route.ts`, `lib/game-backend.ts` (`shareText`), `app/(frontend)/**/opengraph-image.tsx`, `lib/site-url.ts` |
| SEO and app | `app/sitemap.ts`, `app/robots.ts`, `app/manifest.ts`, `public/icons/`, `app/apple-icon.png` |
| Filters | `lib/game-backend.ts` (`parseGameListParams`, `datePresetWindow`), `lib/page-data.ts` (`listFiltersFromSearchParams`), `components/games/GamesFilters.tsx`, `SportTabs.tsx`, `GamesSection.tsx` |
| Venues | `app/(frontend)/venues/`, `lib/game-queries.ts` (`listVenuePages`, `getVenuePage`), `lib/game-backend.ts` (`mapsUrl`, `venueImageUrl`) |
| Email | `payload.config.ts`, `lib/emails.ts`, `lib/notify.ts`, `components/profile/EmailNotifications.tsx`, `collections/Users.ts` |
| Docs | `docs/teams-and-stats-plan.md`, `docs/fixes-and-ux-plan.md`, `docs/api.md`, `README.md` |
