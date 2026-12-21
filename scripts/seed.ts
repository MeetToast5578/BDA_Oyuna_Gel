/**
 * Fills the database with a realistic sample dataset: venues across Baku, players, teams, games in
 * every availability state, the join rows behind each game's player count, and an audit trail.
 *
 * Run with `npm run seed`. Re-running is safe: every game, venue and team is removed first (real ones
 * included), and it is deterministic, so the same run produces the same data. Only user accounts
 * outside the seed domain — your own admin login — are kept. Use a disposable development
 * database only. All generated games are labelled demos and excluded from real ratings.
 *
 * `npm run seed -- --real` is for a preview database: the games are written as ordinary games (no
 * "Nümunə" label, joinable, counted in ratings), and it adds partner venues, attendance, late
 * cancellations and waitlists, so every screen has data. Never on the live database.
 *
 * Preview deploys with SEED_SAMPLE_DATA=1 (set only for preview branches in Vercel) run it with
 * `--if-empty`, which seeds only a database without games, so later deploys keep what testers made.
 * Adding SEED_RESET=1 to that project for one deploy reseeds anyway (old sample games all in the past).
 */
import { randomBytes } from 'node:crypto'
import { getPayload } from 'payload'

import config from '../payload.config'
import { BAKU_UTC_OFFSET, SPORTS, startOfBakuDay } from '../lib/game-backend'
import { demoPeople } from '../lib/demo-players'
import { seedRefusal } from '../lib/seed-guard'

/** Seed accounts are recognised by this email domain; that is how the wipe leaves real users alone. */
const SEED_EMAIL_DOMAIN = 'seed.oyunagel.az'
/** `--real` players move here at the end, so the hero counts them as players (it skips the seed domain). */
const SAMPLE_EMAIL_DOMAIN = 'sample.oyunagel.az'
/** Fixed so a re-run reproduces exactly the same dataset. */
const RANDOM_SEED = 20260917
const AS_REAL = process.argv.includes('--real')

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

type Sport = 'football' | 'basketball' | 'tennis'
type Level = 'beginner' | 'medium' | 'high'
type GameStatus = 'scheduled' | 'live' | 'finished' | 'cancelled'

// ---------------------------------------------------------------------------- random

/** mulberry32: small, seeded and stable, so the dataset does not churn between runs. */
function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const random = createRandom(RANDOM_SEED)
const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]
const pickInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))

function shuffled<T>(items: readonly T[]) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// ---------------------------------------------------------------------------- people

/** Azerbaijani letters have no place in an email local part or a slug. */
function slugify(text: string) {
  return text
    .toLocaleLowerCase('az')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')
}

/** The disjoint authored pools keep development players separate by sport. */
function buildPeople() {
  return demoPeople().map((person, index) => ({ ...person, phoneNumber: `+99450${3100000 + index * 37}` }))
}

// ---------------------------------------------------------------------------- venues

const VENUES: Array<{
  name: string
  district: string
  address: string
  coordinates: string
  sportTypes: Sport[]
  description: string
}> = [
  { name: 'Inter Arena', district: 'Nərimanov', address: 'Ağa Nemətulla küç. 12', coordinates: '40.4093,49.8671', sportTypes: ['football', 'basketball', 'tennis'], description: 'Süni örtüklü açıq meydança, işıqlandırma və soyunub-geyinmə otaqları ilə.' },
  { name: 'Aku Arena', district: 'Nizami', address: 'Qara Qarayev pr. 41', coordinates: '40.4021,49.9245', sportTypes: ['football'], description: 'İki ədəd 5-ə-5 mini-futbol meydançası.' },
  { name: '707 Stadium', district: 'Xətai', address: 'Babək pr. 74', coordinates: '40.3856,49.9012', sportTypes: ['football'], description: 'Tribunalı örtülü stadion, gecə saatlarında da açıqdır.' },
  { name: 'Sahil Sport Mərkəzi', district: 'Səbail', address: 'Neftçilər pr. 18', coordinates: '40.3721,49.8402', sportTypes: ['basketball', 'tennis'], description: 'Dənizkənarı parkda yerləşən açıq basketbol və tennis kortları.' },
  { name: 'Yasamal Idman Kompleksi', district: 'Yasamal', address: 'Şərifzadə küç. 203', coordinates: '40.3948,49.8134', sportTypes: ['football', 'basketball'], description: 'Bələdiyyə idman kompleksi, qapalı zal və açıq meydança.' },
  { name: 'Binəqədi Futbol Parkı', district: 'Binəqədi', address: 'Ə. Naxçıvani küç. 55', coordinates: '40.4587,49.8213', sportTypes: ['football'], description: 'Üç açıq meydança və avtomobil dayanacağı.' },
  { name: 'Nəsimi Arena', district: 'Nəsimi', address: 'Azadlıq pr. 132', coordinates: '40.4012,49.8478', sportTypes: ['football', 'basketball'], description: 'Şəhər mərkəzinə yaxın, metroya 5 dəqiqəlik məsafədə.' },
  { name: 'Xəzər Tennis Klubu', district: 'Xəzər', address: 'Şüvəlan qəs., Sahil küç. 9', coordinates: '40.4712,50.1583', sportTypes: ['tennis'], description: 'Dörd torpaq kort, məşqçi dəstəyi ilə.' },
  { name: 'Sabunçu İdman Meydanı', district: 'Sabunçu', address: 'Bakıxanov qəs., Həzi Aslanov küç. 3', coordinates: '40.4359,49.9471', sportTypes: ['football', 'basketball'], description: 'Məhəllə idman meydanı, həftəsonları daha sıx olur.' },
  { name: 'Qaradağ Sport Hub', district: 'Qaradağ', address: 'Səngəçal qəs., Sahil yolu 2', coordinates: '40.2064,49.4531', sportTypes: ['football', 'tennis'], description: 'Şəhərdən kənarda, geniş dayanacaqlı yeni kompleks.' },
  { name: 'Suraxanı Basket Zalı', district: 'Suraxanı', address: 'Hövsan qəs., Nizami küç. 27', coordinates: '40.4148,50.0074', sportTypes: ['basketball'], description: 'Qapalı parket zal, il boyu istifadəyə uyğundur.' },
  { name: 'Dərnəgül Mini Futbol', district: 'Binəqədi', address: 'Dərnəgül şosesi 91', coordinates: '40.4423,49.8356', sportTypes: ['football'], description: 'Kiçik ölçülü iki meydança, sürətli oyunlar üçün.' },
]

// ---------------------------------------------------------------------------- teams

const TEAMS: Array<{ name: string; shortName: string; sport: Sport }> = [
  { name: 'Xəzər United', shortName: 'XZU', sport: 'football' },
  { name: 'Abşeron FC', shortName: 'ABS', sport: 'football' },
  { name: 'Neftçilər Pickup', shortName: 'NFT', sport: 'football' },
  { name: 'Odlar Yurdu FC', shortName: 'ODY', sport: 'football' },
  { name: 'Baku Ballers', shortName: 'BKB', sport: 'basketball' },
  { name: 'Nizami Hoops', shortName: 'NZH', sport: 'basketball' },
  { name: 'Sahil Streetball', shortName: 'SHS', sport: 'basketball' },
  { name: 'Xəzər Racket Club', shortName: 'XRC', sport: 'tennis' },
  { name: 'Baku Tennis Academy', shortName: 'BTA', sport: 'tennis' },
]

// ---------------------------------------------------------------------------- games

/** Sport-neutral names, safe at any time and for any size. */
const NEUTRAL_TITLES = ['Dostluq oyunu', 'Məhəllə oyunu', 'Yoldaşlıq oyunu']
/** How hosts actually name games: casual, sport-specific, still true at any time and size. */
const CASUAL_TITLES: Record<Sport, string[]> = {
  football: ['Mini futbol', 'Dostlarla futbol', 'Həvəskar futbol', 'Futbol, oyunçu axtarırıq'],
  basketball: ['Streetball', 'Dostlarla basketbol', 'Həvəskar basketbol'],
  tennis: ['Tennis partnyoru axtarıram', 'Həvəskar tennis', 'Tennis məşqi'],
}
/** The Azerbaijani suffix in "5-ə-5" follows the number: beş → ə, altı → ya, yeddi → yə. */
const SIDE_SUFFIX: Record<number, string> = { 3: 'ə', 4: 'ə', 5: 'ə', 6: 'ya', 7: 'yə' }

const LEVELS: Level[] = ['beginner', 'medium', 'high']
const MAX_PLAYERS: Record<Sport, number[]> = {
  // Even and within SPORT_META's maxPlayers, as the create-game API requires.
  football: [10, 12, 14],
  basketball: [6, 8, 10],
  tennis: [2, 4],
}
/** Baku local kick-off times; mornings and evenings are the busy ones. */
const SLOT_HOURS = [9, 11, 13, 15, 17, 18, 19, 20, 21, 22]

/** A kick-off time in Baku local hours, `dayOffset` days from today. */
function bakuSlot(dayOffset: number, hour: number, minute: number) {
  return new Date(startOfBakuDay(new Date(), dayOffset).getTime() + hour * HOUR_MS + minute * MINUTE_MS)
}

function bakuHour(date = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baku', hour: '2-digit', hourCycle: 'h23' }).format(date))
}

/**
 * Named after when and how the game is played, so a title never contradicts its own date, time or
 * size: "Axşam 5-ə-5" is an evening game of five a side, "Cümə axşamı …" really is on a Thursday.
 */
function titleFor(game: Pick<PlannedGame, 'sport' | 'maxPlayers' | 'scheduledAt'>) {
  if (random() < 0.4) return pick([...NEUTRAL_TITLES, ...CASUAL_TITLES[game.sport]])
  const side = game.maxPlayers / 2
  const format =
    game.sport === 'tennis' ? (side === 1 ? 'tək oyun' : 'cütlük oyunu') : `${side}-${SIDE_SUFFIX[side]}-${side}`
  const hour = bakuHour(game.scheduledAt)
  const dayPart = hour < 12 ? 'Səhər' : hour < 16 ? 'Günorta' : hour < 22 ? 'Axşam' : 'Gecə'
  const weekday = new Intl.DateTimeFormat('az', { timeZone: 'Asia/Baku', weekday: 'long' }).format(game.scheduledAt)
  return `${pick([dayPart, weekday.charAt(0).toLocaleUpperCase('az') + weekday.slice(1)])} ${format}`
}

type PlannedGame = {
  title: string
  sport: Sport
  level: Level
  venueIndex: number
  scheduledAt: Date
  maxPlayers: number
  /** Players already in, the host included (so always at least 1); the game gets one participant row per player but the host. */
  currentCount: number
  status: GameStatus
  homeScore: number
  awayScore: number
}

/**
 * Spreads games over the past three weeks and the next month, busiest in the next few days and
 * thinning out further ahead (as real bookings do), so the site stays populated for weeks after a
 * run. Past games are finished or cancelled,
 * upcoming ones are scheduled with a mix of availability, so every UI state has real data behind it:
 * plenty of free spots, a single spot left, and full.
 */
function planGames(): PlannedGame[] {
  const games: PlannedGame[] = []
  const nowHour = bakuHour()

  for (let dayOffset = -21; dayOffset <= 30; dayOffset++) {
    // Today can only host slots that have not started yet; the next two days are the busiest.
    const slots = SLOT_HOURS.filter((hour) => dayOffset !== 0 || hour >= nowHour + 2)
    const perDay = dayOffset < 0 ? 3 : dayOffset <= 2 ? 5 : dayOffset <= 9 ? 4 : dayOffset <= 20 ? 2 : 1
    const hours = shuffled(slots).slice(0, Math.min(perDay, slots.length))
    const booked = new Map<number, number[]>()

    for (const hour of hours) {
      // A venue hosts one game at a time: skip any that already has one within two hours (a game runs up to 90 minutes).
      let venueIndex: number
      do venueIndex = pickInt(0, VENUES.length - 1)
      while (booked.get(venueIndex)?.some((other) => Math.abs(other - hour) < 2))
      booked.set(venueIndex, [...(booked.get(venueIndex) ?? []), hour])
      const venue = VENUES[venueIndex]
      const sport = pick(venue.sportTypes)
      const maxPlayers = pick(MAX_PLAYERS[sport])

      let status: GameStatus = 'scheduled'
      let homeScore = 0
      let awayScore = 0
      // The host is always the first player, so no game is ever empty; a 2-player tennis game is 1 (open) or 2 (full).
      const fewest = Math.min(2, maxPlayers - 1)
      let currentCount = pickInt(fewest, Math.max(fewest, maxPlayers - 3))

      if (dayOffset < 0) {
        // One in five past games fell through; the rest were played to the end.
        status = random() < 0.2 ? 'cancelled' : 'finished'
        if (status === 'finished') {
          currentCount = maxPlayers
          homeScore = pickInt(0, sport === 'basketball' ? 98 : 6)
          awayScore = pickInt(0, sport === 'basketball' ? 98 : 6)
        }
      } else {
        const roll = random()
        if (roll < 0.15) currentCount = maxPlayers // full
        else if (roll < 0.4) currentCount = Math.max(1, maxPlayers - pickInt(1, 2)) // almost gone
      }

      games.push({
        title: '', // set below, once the live game has its final time
        sport,
        level: pick(LEVELS),
        venueIndex,
        scheduledAt: bakuSlot(dayOffset, hour, pick([0, 0, 30])),
        maxPlayers,
        currentCount,
        status,
        homeScore,
        awayScore,
      })
    }
  }

  // One game kicked off half an hour ago, so the "live" status is represented too.
  const live = games.find((game) => game.status === 'finished')
  if (live) {
    live.status = 'live'
    live.scheduledAt = new Date(Date.now() - 30 * MINUTE_MS)
    live.currentCount = live.maxPlayers
  }

  for (const game of games) game.title = titleFor(game)
  return games
}

// ---------------------------------------------------------------------------- run

// The seed wipes games, venues and teams; it must never reach the live site (lib/seed-guard.ts).
const refusal = seedRefusal(process.env)
if (refusal) throw new Error(`seed: ${refusal}`)

const payload = await getPayload({ config })
const log = (message: string) => payload.logger.info(message)

// SEED_RESET=1 (set by hand on one Vercel project, then removed) reseeds a preview database whose sample games went stale.
if (process.argv.includes('--if-empty') && process.env.SEED_RESET !== '1') {
  const existing = await payload.db.pool.query('SELECT 1 FROM games LIMIT 1')
  if (existing.rowCount) {
    log('Games already exist; leaving the database as it is (--if-empty).')
    process.exit(0)
  }
}

/**
 * Payload's bulk delete removes documents one at a time, which against a remote database turns a
 * re-run into a ten-minute wait. These tables hold seed data only, so one TRUNCATE clears them:
 * CASCADE takes the relationship tables (teams_rels, arenas_sport_types) with them, and RESTART
 * IDENTITY puts ids back to 1 so re-running really does reproduce the same rows.
 */
log('Clearing previous seed data…')
const SEEDED_TABLES = ['game_participants', 'join_attempts', 'mvp_votes', 'card_reports', 'games', 'teams', 'arenas']
await payload.db.pool.query(`TRUNCATE TABLE ${SEEDED_TABLES.join(', ')} RESTART IDENTITY CASCADE`)

// Users are the exception: real accounts share the table, so only seed addresses are removed.
const removed = await payload.db.pool.query('DELETE FROM users WHERE email LIKE $1 OR email LIKE $2', [`%@${SEED_EMAIL_DOMAIN}`, `%@${SAMPLE_EMAIL_DOMAIN}`])
log(`Removed ${removed.rowCount ?? 0} seed accounts; anything outside @${SEED_EMAIL_DOMAIN} and @${SAMPLE_EMAIL_DOMAIN} was left alone.`)

/** Postgres collections use numeric ids, as `payload-types.ts` reflects. */
type Id = number
type SeedUser = { id: Id; fullName: string; phoneNumber: string; sport: Sport }

const PLAYER_COUNT = demoPeople().length
log(`Creating ${PLAYER_COUNT} players…`)
const users: SeedUser[] = []
for (const person of buildPeople()) {
  const created = await payload.create({
    collection: 'users',
    overrideAccess: true,
    data: {
      email: person.email,
      // Random and never printed: fixtures must not expose a shared sign-in password.
      password: randomBytes(24).toString('base64url'),
      fullName: person.fullName,
      phoneNumber: person.phoneNumber,
      role: 'user',
    },
  })
  users.push({ id: created.id, fullName: person.fullName, phoneNumber: person.phoneNumber, sport: person.sport })
}
// Profiles show "Qeydiyyat: <month>"; signed up one to nine months ago, so no player appears to have
// joined this month yet hosted games weeks before it.
await payload.db.pool.query(
  `UPDATE users SET created_at = now() - ((id * 37) % 240 + 30) * interval '1 day' WHERE email LIKE $1`,
  [`%@${SEED_EMAIL_DOMAIN}`],
)

log(`Creating ${VENUES.length} venues…`)
const arenaIds: Id[] = []
for (const venue of VENUES) {
  const created = await payload.create({
    collection: 'arenas',
    overrideAccess: true,
    data: {
      name: venue.name,
      location: `${venue.district}, Bakı`,
      city: 'baku',
      district: venue.district,
      address: venue.address,
      coordinates: venue.coordinates,
      // Each venue's photo ships in public/images/arenas, named after the venue.
      imagePath: `/images/arenas/${slugify(venue.name).replace(/\./g, '-')}.png`,
      sportTypes: venue.sportTypes,
      description: venue.description,
    },
  })
  arenaIds.push(created.id)
}

log(`Creating ${TEAMS.length} teams…`)
for (const team of TEAMS) {
  const members = shuffled(users.filter((user) => user.sport === team.sport)).slice(0, pickInt(5, 9)).map((user) => user.id)
  await payload.create({
    collection: 'teams',
    overrideAccess: true,
    data: { name: team.name, shortName: team.shortName, sport: team.sport, members, captain: members[0] },
  })
}

const planned = planGames()
log(`Creating ${planned.length} games and their participants…`)
let participantCount = 0
const createdGames: Array<{ id: Id; players: Id[] }> = []

for (const [index, game] of planned.entries()) {
  // Round-robin, so the (at most five) games of one day all have different hosts.
  const pool = users.filter((user) => user.sport === game.sport)
  const host = pool[index % pool.length]
  // The host is the game itself and has no participant row; the rest of `currentCount` are joined players.
  const roster = shuffled(pool.filter((user) => user.id !== host.id)).slice(0, game.currentCount - 1)

  const created = await payload.create({
    collection: 'games',
    overrideAccess: true,
    data: {
      title: AS_REAL ? game.title : `Nümunə · ${game.title}`,
      isDemo: !AS_REAL,
      sport: game.sport,
      level: game.level,
      arena: arenaIds[game.venueIndex],
      host: host.id,
      contactPhone: host.phoneNumber,
      scheduledAt: game.scheduledAt.toISOString(),
      maxPlayers: game.maxPlayers,
      // The join endpoint keeps these two in step; the seed has to do the same (the host takes a spot).
      availablePlayers: game.maxPlayers - game.currentCount,
      status: game.status,
      // Only games played to the end have a score, entered and confirmed. Sides stay open (no clubs):
      // the random roster below isn't made of any club's members.
      ...(game.status === 'finished'
        ? { homeScore: game.homeScore, awayScore: game.awayScore, resultStatus: 'confirmed' as const, resultReportedAt: game.scheduledAt.toISOString() }
        : {}),
    },
  })

  // The host counts as a guest on the home side, so the roster starts away and alternates.
  for (const [position, player] of roster.entries()) {
    await payload.create({
      collection: 'game-participants',
      overrideAccess: true,
      data: { game: created.id, user: player.id, phone: player.phoneNumber, side: position % 2 === 0 ? 'away' : 'home' },
    })
    participantCount++
  }

  createdGames.push({ id: created.id, players: roster.map((player) => player.id) })
}

// A believable audit trail: successful joins plus the rejections the endpoint records.
log('Writing join attempts…')
const REJECTIONS = ['GAME_FULL', 'ALREADY_JOINED', 'GAME_NOT_JOINABLE', 'UNAUTHENTICATED'] as const
let attempts = 0
for (const game of shuffled(createdGames).slice(0, 18)) {
  const outcome = random() < 0.55 ? 'JOINED' : pick(REJECTIONS)
  await payload.create({
    collection: 'join-attempts',
    overrideAccess: true,
    data: {
      outcome,
      gameId: Number(game.id),
      user: outcome === 'UNAUTHENTICATED' ? undefined : pick(game.players.length ? game.players : users.map((user) => user.id)),
      remainingSpots: outcome === 'JOINED' ? pickInt(0, 4) : undefined,
      ip: `94.20.${pickInt(0, 255)}.${pickInt(1, 254)}`,
    },
  })
  attempts++
}

if (AS_REAL) {
  log('Adding partner venues, attendance, late cancellations and waitlists…')
  const sql = (text: string, values: unknown[] = []) => payload.db.pool.query(text, values)
  // Three partners with contact details; no booking link, since there is no real booking page.
  const partners: Array<[number, string, string, string]> = [
    [0, '+994124401212', '40–60 ₼/saat', '09:00–24:00'],
    [3, '+994125550707', '20–30 ₼/saat', '08:00–23:00'],
    [7, '+994124209090', '25 ₼/saat', '07:00–22:00'],
  ]
  for (const [index, phone, price, hours] of partners) {
    await sql('UPDATE arenas SET partner = true, phone = $1, price_note = $2, hours = $3 WHERE id = $4', [phone, price, hours, arenaIds[index]])
  }
  // Hosts mark who came to finished games: most did, about one in eight did not.
  await sql(`UPDATE game_participants p SET attendance = CASE WHEN random() < 0.12 THEN 'absent' ELSE 'came' END::enum_game_participants_attendance
    FROM games g WHERE g.id = p.game_id AND g.status = 'finished'`)
  // A few players who tend to drop out late, so reliability scores vary.
  await sql(`UPDATE users SET late_cancellations = (id % 4) WHERE email LIKE $1 AND id % 5 = 0`, [`%@${SEED_EMAIL_DOMAIN}`])
  // Full upcoming games get a short waitlist of players not already in them.
  const full = await sql(`SELECT id, sport::text AS sport, host_id FROM games WHERE status = 'scheduled' AND available_players = 0 AND scheduled_at > now()`)
  for (const game of full.rows as Array<{ id: number; sport: Sport; host_id: number }>) {
    const inGame = new Set((await sql('SELECT user_id FROM game_participants WHERE game_id = $1', [game.id])).rows.map((row) => row.user_id))
    const waiting = shuffled(users.filter((user) => user.sport === game.sport && user.id !== game.host_id && !inGame.has(user.id))).slice(0, pickInt(1, 3))
    for (const user of waiting) {
      await sql('INSERT INTO game_waitlist (game_id, user_id, name, phone, updated_at, created_at) VALUES ($1, $2, $3, $4, now(), now())', [game.id, user.id, user.fullName, user.phoneNumber])
    }
  }
  log('Adding player cards, MVP votes, a club-branded card and card reports…')
  // Two in three players turn their card on; footballers also pick a position, number and pitch.
  const positions = ['gk', 'def', 'mid', 'fwd']
  const carded = users.filter((_, index) => index % 3 !== 2)
  for (const [index, user] of carded.entries()) {
    const football = user.sport === 'football'
    await sql('UPDATE users SET card_enabled = true, card_position = $1, card_number = $2, card_arena_id = $3 WHERE id = $4', [
      football ? positions[index % 4] : null,
      football ? ((index * 7) % 99) + 1 : null,
      arenaIds[football ? index % 3 : 3],
      user.id,
    ])
  }
  // One partner club in its own colours, so its members' cards show the club branding.
  await sql('UPDATE teams SET card_color = $1, card_accent = $2 WHERE name = $3', ['#0b5d3b', '#f4c430', 'Xəzər United'])
  // Most players of each played game vote for another player of it (absent players left out, host in, as in lib/mvp.ts).
  const played = await sql(`SELECT g.id, array_remove(array_agg(DISTINCT p.user_id) FILTER (WHERE p.attendance IS DISTINCT FROM 'absent'), NULL) || g.host_id AS ids
    FROM games g LEFT JOIN game_participants p ON p.game_id = g.id WHERE g.status = 'finished' GROUP BY g.id`)
  for (const game of played.rows as Array<{ id: number; ids: number[] }>) {
    for (const voter of game.ids) {
      const others = game.ids.filter((id) => id !== voter)
      if (!others.length || random() < 0.3) continue
      await sql('INSERT INTO mvp_votes (game_id, voter_id, candidate_id, updated_at, created_at) VALUES ($1, $2, $3, now(), now()) ON CONFLICT DO NOTHING', [game.id, voter, pick(others)])
    }
  }
  // Two pending reports, so the admin's "Card reports" list has something to handle.
  for (const [reported, reporter, reason] of [[carded[0], carded[1], 'name'], [carded[2], carded[3], 'photo']] as const) {
    await sql('INSERT INTO card_reports (reported_user_id, reporter_id, reason, status, updated_at, created_at) VALUES ($1, $2, $3, $4, now(), now())', [reported.id, reporter.id, reason, 'pending'])
  }
  await sql('UPDATE users SET email = replace(email, $1, $2) WHERE email LIKE $3', [`@${SEED_EMAIL_DOMAIN}`, `@${SAMPLE_EMAIL_DOMAIN}`, `%@${SEED_EMAIL_DOMAIN}`])
}

const upcoming = planned.filter((game) => game.status === 'scheduled').length
const open = planned.filter((game) => game.status === 'scheduled' && game.currentCount < game.maxPlayers).length
log('─'.repeat(52))
log(`Seed complete — ${users.length} players, ${arenaIds.length} venues, ${TEAMS.length} teams,`)
log(`${planned.length} games (${upcoming} upcoming, ${open} with open spots), ${participantCount} participants, ${attempts} join attempts.`)
log(`Sports covered: ${SPORTS.join(', ')} · times are Baku local (UTC${BAKU_UTC_OFFSET})`)
