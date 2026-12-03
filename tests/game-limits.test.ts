import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Payload } from 'payload'

import { POST } from '@/app/api/v1/games/route'
import { formatBakuDateKey, MAX_UPCOMING_HOSTED } from '@/lib/game-backend'

const HOUR_MS = 60 * 60 * 1000

/** One host can only keep so many upcoming games at once; past and cancelled ones don't count. */
describe.skipIf(!process.env.DATABASE_URL)('how many games one host can have (Postgres)', () => {
  const suffix = Date.now()
  let payload: Payload
  let arenaId: number
  let hostId: number
  let token = ''
  const gameIds: number[] = []

  const makeGame = async (hoursFromNow: number, status: 'scheduled' | 'cancelled' | 'finished' = 'scheduled') => {
    const game = await payload.create({
      collection: 'games',
      overrideAccess: true,
      data: {
        title: `Limit ${suffix}`, sport: 'football', level: 'medium', arena: arenaId, host: hostId,
        scheduledAt: new Date(Date.now() + hoursFromNow * HOUR_MS).toISOString(), maxPlayers: 10, availablePlayers: 9, status,
      },
    })
    gameIds.push(game.id)
  }
  const create = async () => {
    const response = await POST(
      new Request('http://localhost/api/v1/games', {
        method: 'POST',
        headers: { Cookie: `payload-token=${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sport: 'football', level: 'medium', venueId: arenaId, maxCount: 10, currentCount: 1, hostPhone: '+994502103456',
          scheduledDate: formatBakuDateKey(new Date(Date.now() + 48 * HOUR_MS)), scheduledTime: '19:00',
        }),
      }),
    )
    const body = (await response.json()) as { game?: { id: string }; error?: { code: string } }
    if (body.game) gameIds.push(Number(body.game.id))
    return { status: response.status, code: body.error?.code }
  }

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    payload = await getPayload({ config: (await import('@/payload.config')).default })
    const email = `limits-${suffix}@oyunagel.test`
    hostId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email, password: 'limits-test-password', fullName: 'Limits host' } })).id
    token = (await payload.login({ collection: 'users', data: { email, password: 'limits-test-password' } })).token ?? ''
    arenaId = (await payload.create({ collection: 'arenas', overrideAccess: true, data: { name: `Limit Arena ${suffix}`, location: 'Bakı', city: 'baku' } })).id
  })

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'game-participants', where: { game: { in: gameIds } }, overrideAccess: true })
    await payload.delete({ collection: 'games', where: { id: { in: gameIds } }, overrideAccess: true })
    await payload.delete({ collection: 'arenas', where: { id: { equals: arenaId } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { id: { equals: hostId } }, overrideAccess: true })
    await payload.db.destroy?.()
  })

  it('refuses a game past the limit, counting only upcoming ones that are still on', async () => {
    // One short of the limit, plus a cancelled game and one that already happened: neither counts.
    for (let i = 0; i < MAX_UPCOMING_HOSTED - 1; i++) await makeGame(24 + i)
    await makeGame(30, 'cancelled')
    await makeGame(-5, 'finished')

    expect(await create()).toEqual({ status: 201, code: undefined })
    expect(await create()).toEqual({ status: 409, code: 'TOO_MANY_GAMES' })
  })
})
