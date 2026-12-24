import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { cacheLife, cacheTag } from 'next/cache'

import { GAMES_CACHE_TAG } from '@/lib/cache-tags'
import { smallCardFacts, type SmallCardFacts } from '@/lib/card-facts'
import { SPORT_META, toPlayer } from '@/lib/game-backend'
import { getPayloadClient } from '@/lib/game-queries'
import type { Db } from '@/lib/join-game'
import { positionOf } from '@/lib/player-card'
import { cachedPlayersElo } from '@/lib/records-cached'
import { cardClubsOf } from '@/lib/teams'

/**
 * The games that set each player's card level: played, not cancelled, leaving out games the player was
 * marked absent from and games nobody else came to, so hosting empty games earns no level. Players with
 * none are absent from the map.
 */
export async function cardGamesOf(db: Db, userIds: number[], now = new Date()) {
  if (userIds.length === 0) return new Map<number, number>()
  const { rows } = await db.execute<{ id: number; games: string }>(sql`
    SELECT p.user_id AS id, count(*) AS games
    FROM game_participants p
    JOIN games g ON g.id = p.game_id
    WHERE p.user_id IN (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})
      AND p.attendance IS DISTINCT FROM 'absent'
      AND g.scheduled_at <= ${now.toISOString()} AND g.status <> 'cancelled'
      AND EXISTS (SELECT 1 FROM game_participants o WHERE o.game_id = g.id AND o.user_id IS DISTINCT FROM p.user_id AND o.attendance IS DISTINCT FROM 'absent')
    GROUP BY p.user_id
  `)
  return new Map(rows.map((row) => [Number(row.id), Number(row.games)]))
}

/** A player in a list: `card` is null for one who has not switched their card on. */
export type ListedPlayer = { id: string; name: string; initials: string; avatarUrl: string | null; card: SmallCardFacts | null }

/**
 * The players of a list by id, each with the facts of their card in the list's sport. The same few reads
 * however many players there are, cached like the game lists: use it wherever cards stand side by side, never
 * `getPublicProfile`, which reads far more for each player.
 */
export async function cardsFor(userIds: number[], sport: string): Promise<Record<string, ListedPlayer | undefined>> {
  'use cache'
  cacheLife('minutes')
  cacheTag(GAMES_CACHE_TAG)
  if (userIds.length === 0) return {}

  const payload = await getPayloadClient()
  const [{ docs }, games, ratings, clubs] = await Promise.all([
    payload.find({
      collection: 'users',
      where: { id: { in: userIds } },
      select: { fullName: true, profilePicture: true, avatarUrl: true, cardEnabled: true, cardPosition: true, cardNumber: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
    cardGamesOf((payload.db as unknown as PostgresAdapter).drizzle, userIds),
    cachedPlayersElo(userIds),
    cardClubsOf(payload, userIds),
  ])
  return Object.fromEntries(
    docs.map((user) => {
      const { name, initials, avatarUrl } = toPlayer({ user })
      const card = user.cardEnabled ? { position: positionOf(user.cardPosition), number: user.cardNumber ?? null, arena: null } : null
      const rating = ratings.get(user.id)?.bySport.find((elo) => elo.sport === sport)?.rating ?? null
      const main = { sport, sportLabel: SPORT_META[sport]?.label ?? sport, rating }
      return [user.id, { id: String(user.id), name, initials, avatarUrl, card: smallCardFacts({ fullName: name, initials, card }, games.get(user.id) ?? 0, main, clubs.get(user.id) ?? null) }]
    }),
  )
}
