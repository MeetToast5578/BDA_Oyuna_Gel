import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { cacheLife, cacheTag } from 'next/cache'

import { GAMES_CACHE_TAG } from '@/lib/cache-tags'
import { getPayloadClient } from '@/lib/game-queries'
import { allEloChanges, eloOf, playerStandings } from '@/lib/records'

/*
 * Standings and ratings read every counted game of a sport, which a profile, the leaderboard and the home
 * page would otherwise each do on every view. Cached like the game lists: refreshed at least every minute,
 * and expired at once when a game, a player or a score changes (`invalidateGamesCache`). The plain functions
 * in records.ts stay for callers inside a transaction and for the tests.
 */

const database = async () => ((await getPayloadClient()).db as unknown as PostgresAdapter).drizzle

/** `playerStandings`, cached per sport and period (`sinceIso` is a stable string such as the start of the month). */
export async function cachedPlayerStandings(sport: string, sinceIso: string | null) {
  'use cache'
  cacheLife('minutes')
  cacheTag(GAMES_CACHE_TAG)
  return playerStandings(await database(), sport, sinceIso ? new Date(sinceIso) : null)
}

async function cachedEloChanges() {
  'use cache'
  cacheLife('minutes')
  cacheTag(GAMES_CACHE_TAG)
  return allEloChanges(await database())
}

/** One player's ratings, from the shared replay of every game (one read for all profiles, not one each). */
export async function cachedPlayerElo(userId: number) {
  return eloOf(await cachedEloChanges(), userId)
}

/** Several players' ratings by id, from the same one read. */
export async function cachedPlayersElo(userIds: number[]) {
  const all = await cachedEloChanges()
  return new Map(userIds.map((id) => [id, eloOf(all, id)]))
}
