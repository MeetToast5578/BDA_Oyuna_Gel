import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { cardGamesOf, cardsFor } from '@/lib/cards'
import { getGamePlayers } from '@/lib/game-queries'
import { castMvpVote, getMvpBallot, getMvpWinners } from '@/lib/mvp'

const DAY_MS = 24 * 3600_000

/** The cards of a whole list in one read, the players list that shows them, and a game's MVP. */
describe.skipIf(!process.env.DATABASE_URL)('cards in lists (Postgres)', () => {
  const suffix = Date.now()
  let payload: Payload
  let arenaId: number
  let on: number
  let off: number
  let third: number
  let clubId: number
  let played: number
  let voted: number
  const gameIds: number[] = []
  const db = () => (payload.db as unknown as PostgresAdapter).drizzle

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    payload = await getPayload({ config: (await import('@/payload.config')).default })
    const user = async (key: string, name: string, card: object = {}) =>
      (await payload.create({ collection: 'users', overrideAccess: true, data: { email: `cards-${suffix}-${key}@oyunagel.test`, password: 'cards-test-password', fullName: `${name} Kartlı`, ...card } })).id
    on = await user('on', 'Açıq', { cardEnabled: true, cardPosition: 'fwd', cardNumber: 10 })
    off = await user('off', 'Bağlı', { cardNumber: 7 })
    third = await user('third', 'Üçüncü')
    arenaId = (await payload.create({ collection: 'arenas', overrideAccess: true, data: { name: `Cards Arena ${suffix}`, location: 'Bakı', city: 'baku' } })).id
    clubId = (await payload.create({ collection: 'teams', overrideAccess: true, data: { name: `Cards Club ${suffix}`, sport: 'football', members: [on, off], cardColor: '#0b5d3b' } })).id

    const game = async (sport: 'football' | 'tennis', scheduledAt: string, sides: [number, 'home' | 'away'][]) => {
      const { id } = await payload.create({
        collection: 'games',
        overrideAccess: true,
        data: { title: `Cards ${suffix}`, sport, level: 'medium', arena: arenaId, host: on, scheduledAt, maxPlayers: 4, availablePlayers: 4 - sides.length, status: 'scheduled' },
      })
      gameIds.push(id)
      for (const [player, side] of sides) await payload.create({ collection: 'game-participants', overrideAccess: true, data: { game: id, user: player, side } })
      return id
    }
    const past = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()
    played = await game('football', past(3), [[on, 'home'], [off, 'away']])
    await db().execute(sql`UPDATE games SET home_score = 3, away_score = 1, result_status = 'confirmed' WHERE id = ${played}`)
    await game('tennis', past(4), [[on, 'home']]) // nobody else came
    voted = await game('football', '2027-03-01T15:00:00.000Z', [[on, 'home'], [off, 'away'], [third, 'away']])
  })

  afterAll(async () => {
    if (!payload) return
    await db().execute(sql`DELETE FROM mvp_votes WHERE game_id = ${voted}`)
    await db().execute(sql`DELETE FROM games WHERE id IN (${sql.join(gameIds.map((id) => sql`${id}`), sql`, `)})`)
    await payload.delete({ collection: 'teams', where: { id: { equals: clubId } }, overrideAccess: true })
    await payload.delete({ collection: 'arenas', where: { id: { equals: arenaId } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { id: { in: [on, off, third] } }, overrideAccess: true })
    await payload.db.destroy?.()
  })

  it("gives each player their card in the list's sport, and only a name and picture while the card is off", async () => {
    const players = await cardsFor([on, off], 'football')
    expect(players[on]).toMatchObject({ id: String(on), name: 'Açıq Kartlı', card: { rating: 1016, number: 10, subline: 'Hücumçu', level: { key: 'bronze' }, club: { color: '#0b5d3b' } } })
    expect(players[off]).toEqual({ id: String(off), name: 'Bağlı Kartlı', initials: 'BK', avatarUrl: null, card: null })
    // A rating belongs to its sport: nothing confirmed in tennis yet.
    expect((await cardsFor([on], 'tennis'))[on]?.card).toMatchObject({ rating: null, subline: 'Tennis' })
    expect(await cardsFor([], 'football')).toEqual({})
  })

  it('counts level games per player, leaving out the one nobody else came to', async () => {
    const games = await cardGamesOf(db(), [on, off, third])
    expect([on, off, third].map((id) => games.get(id))).toEqual([1, 1, undefined])
  })

  it('shows level, number and position in the players list for those with a card', async () => {
    const list = await getGamePlayers(played, null)
    expect(list?.host.card).toMatchObject({ level: { key: 'bronze' }, number: 10, position: 'Hücumçu' })
    expect(list?.players.map((player) => player.card)).toEqual([null])
  })

  it('names the MVP once voting has closed, and nobody marked absent', async () => {
    const during = new Date('2027-03-02T15:00:00Z')
    const after = new Date('2027-03-09T15:00:00Z')
    for (const [voter, candidate] of [[on, off], [third, off], [off, on]]) expect(await castMvpVote(payload, voted, voter, candidate, during)).toEqual({ ok: true })
    expect((await getMvpBallot(payload, voted, on, during))?.resultPublic).toBe(true)
    expect(await getMvpWinners(payload, voted, during)).toEqual([])
    expect(await getMvpWinners(payload, voted, after)).toEqual([off])
    await db().execute(sql`UPDATE game_participants SET attendance = 'absent' WHERE game_id = ${voted} AND user_id = ${off}`)
    expect(await getMvpWinners(payload, voted, after)).toEqual([])
  })
})
