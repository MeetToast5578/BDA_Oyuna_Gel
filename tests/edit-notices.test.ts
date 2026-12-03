import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'

import { PATCH } from '@/app/api/v1/games/[id]/route'
import { formatBakuDateKey } from '@/lib/game-backend'
import { listNotifications } from '@/lib/notifications'

const HOUR_MS = 60 * 60 * 1000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What a host's edit tells the players already in the game: anything they planned around, not a new title. */
describe.skipIf(!process.env.DATABASE_URL)('notices after editing a game (Postgres)', () => {
  const suffix = Date.now()
  const day = formatBakuDateKey(new Date(Date.now() + 48 * HOUR_MS))
  let payload: Payload
  let arenaId: number
  let hostId: number
  let playerId: number
  let gameId: number
  let token = ''

  const edit = async (changes: Record<string, unknown>) => {
    const response = await PATCH(
      new Request(`http://localhost/api/v1/games/${gameId}`, {
        method: 'PATCH',
        headers: { Cookie: `payload-token=${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Edit notices', sport: 'football', level: 'medium', venueId: arenaId, maxCount: 10,
          scheduledDate: day, scheduledTime: '19:00', hostPhone: '+994502103456', ...changes,
        }),
      }),
      { params: Promise.resolve({ id: String(gameId) }) },
    )
    expect(response?.status).toBe(200)
  }
  const notices = async () => (await listNotifications(payload, playerId)).filter((notice) => notice.kind === 'changed' && notice.gameId === String(gameId)).length

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    payload = await getPayload({ config: (await import('@/payload.config')).default })
    const email = `notices-${suffix}-host@oyunagel.test`
    hostId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email, password: 'notices-test-password', fullName: 'Notices host' } })).id
    playerId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email: `notices-${suffix}-p@oyunagel.test`, password: 'notices-test-password', fullName: 'Notices player' } })).id
    token = (await payload.login({ collection: 'users', data: { email, password: 'notices-test-password' } })).token ?? ''
    arenaId = (await payload.create({ collection: 'arenas', overrideAccess: true, data: { name: `Notices Arena ${suffix}`, location: 'Bakı', city: 'baku' } })).id
    gameId = (
      await payload.create({
        collection: 'games',
        overrideAccess: true,
        data: {
          title: 'Edit notices', sport: 'football', level: 'medium', arena: arenaId, host: hostId, scheduledAt: new Date(`${day}T19:00:00+04:00`).toISOString(),
          maxPlayers: 10, availablePlayers: 8, contactPhone: '+994502103456', status: 'scheduled',
        },
      })
    ).id
    for (const user of [hostId, playerId]) await payload.create({ collection: 'game-participants', overrideAccess: true, data: { game: gameId, user, side: 'home' } })
  })

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'notifications', where: { user: { equals: playerId } }, overrideAccess: true })
    await payload.delete({ collection: 'game-participants', where: { game: { equals: gameId } }, overrideAccess: true })
    await payload.delete({ collection: 'games', where: { id: { equals: gameId } }, overrideAccess: true })
    await payload.delete({ collection: 'arenas', where: { id: { equals: arenaId } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { id: { in: [hostId, playerId] } }, overrideAccess: true })
    await payload.db.destroy?.()
  })

  it('stays quiet for a new title, and tells the players when the level, sport or time changes', async () => {
    await edit({ title: 'A new name' })
    await sleep(600)
    expect(await notices()).toBe(0)

    await edit({ level: 'high' })
    await vi.waitFor(async () => expect(await notices()).toBe(1), { timeout: 4000 })

    await edit({ level: 'high', sport: 'basketball' })
    await vi.waitFor(async () => expect(await notices()).toBe(2), { timeout: 4000 })

    await edit({ level: 'high', sport: 'basketball', scheduledTime: '20:00' })
    await vi.waitFor(async () => expect(await notices()).toBe(3), { timeout: 4000 })
  })
})
