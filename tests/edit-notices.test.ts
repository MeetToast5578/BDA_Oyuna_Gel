import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'

import { DELETE, PATCH } from '@/app/api/v1/games/[id]/route'
import { DELETE as deleteMe } from '@/app/api/v1/me/route'
import { formatBakuDateKey } from '@/lib/game-backend'
import { listNotifications } from '@/lib/notifications'
import { RATE_LIMITS } from '@/lib/rate-limit'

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

  const patch = async (changes: Record<string, unknown>, id = gameId) =>
    (await PATCH(
      new Request(`http://localhost/api/v1/games/${id}`, {
        method: 'PATCH',
        headers: { Cookie: `payload-token=${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Edit notices', sport: 'football', level: 'medium', venueId: arenaId, maxCount: 10,
          scheduledDate: day, scheduledTime: '19:00', hostPhone: '+994502103456', ...changes,
        }),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    )) as Response
  const edit = async (changes: Record<string, unknown>, id = gameId) => expect((await patch(changes, id)).status).toBe(200)
  const notices = async () => (await listNotifications(payload, playerId)).filter((notice) => notice.kind === 'changed' && notice.gameId === String(gameId)).length

  /** A full game with one player, someone waiting (and invited), someone invited, and someone who declined. */
  const watchers = {} as Record<'waiting' | 'invited' | 'declined', number>
  const watchedIds: number[] = []
  const watchedGame = async () => {
    const id = (
      await payload.create({
        collection: 'games',
        overrideAccess: true,
        data: {
          title: 'Edit notices', sport: 'football', level: 'medium', arena: arenaId, host: hostId, scheduledAt: new Date(`${day}T19:00:00+04:00`).toISOString(),
          maxPlayers: 10, availablePlayers: 0, contactPhone: '+994502103456', status: 'scheduled',
        },
      })
    ).id
    watchedIds.push(id)
    for (const user of [hostId, playerId]) await payload.create({ collection: 'game-participants', overrideAccess: true, data: { game: id, user, side: 'home' } })
    // Waiting and invited at once: told once, not twice.
    await payload.create({ collection: 'game-waitlist', overrideAccess: true, data: { game: id, user: watchers.waiting, name: 'W', phone: '+994501234567' } })
    for (const [user, status] of [[watchers.waiting, 'pending'], [watchers.invited, 'pending'], [watchers.declined, 'declined']] as const) {
      await payload.create({ collection: 'game-invites', overrideAccess: true, data: { game: id, user, side: 'home', status } })
    }
    return id
  }
  const told = async (kind: string) => {
    const ids = [playerId, watchers.waiting, watchers.invited, watchers.declined]
    const { docs } = await payload.find({ collection: 'notifications', where: { and: [{ user: { in: ids } }, { kind: { equals: kind } }] }, depth: 0, pagination: false, overrideAccess: true })
    return ids.map((id) => docs.filter((doc) => doc.user === id).length)
  }
  const clearNotices = () => payload.delete({ collection: 'notifications', where: { user: { in: [playerId, ...Object.values(watchers)] } }, overrideAccess: true })

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    payload = await getPayload({ config: (await import('@/payload.config')).default })
    const email = `notices-${suffix}-host@oyunagel.test`
    hostId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email, password: 'notices-test-password', fullName: 'Notices host' } })).id
    playerId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email: `notices-${suffix}-p@oyunagel.test`, password: 'notices-test-password', fullName: 'Notices player' } })).id
    for (const key of ['waiting', 'invited', 'declined'] as const) {
      watchers[key] = (await payload.create({ collection: 'users', overrideAccess: true, data: { email: `notices-${suffix}-${key}@oyunagel.test`, password: 'notices-test-password', fullName: `Notices ${key}` } })).id
    }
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
    await clearNotices()
    await payload.delete({ collection: 'rate-limits', where: { key: { like: `:user:${hostId}` } }, overrideAccess: true })
    await payload.delete({ collection: 'game-participants', where: { game: { in: [gameId, ...watchedIds] } }, overrideAccess: true })
    await payload.delete({ collection: 'games', where: { id: { in: [gameId, ...watchedIds] } }, overrideAccess: true })
    await payload.delete({ collection: 'arenas', where: { id: { equals: arenaId } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { id: { in: [hostId, playerId, ...Object.values(watchers)] } }, overrideAccess: true })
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
  it('tells the people waiting and invited too, once each, when the game changes or is deleted', async () => {
    await clearNotices()
    const id = await watchedGame()
    await edit({ level: 'high' }, id)
    await vi.waitFor(async () => expect(await told('changed')).toEqual([1, 1, 1, 0]), { timeout: 4000 })

    const response = (await DELETE(new Request(`http://localhost/api/v1/games/${id}`, { method: 'DELETE', headers: { Cookie: `payload-token=${token}` } }), { params: Promise.resolve({ id: String(id) }) })) as Response
    expect(response.status).toBe(200)
    await vi.waitFor(async () => expect(await told('cancelled')).toEqual([1, 1, 1, 0]), { timeout: 4000 })
  })

  it('stops a host who keeps editing, and leaves the game as it was', async () => {
    await payload.delete({ collection: 'rate-limits', where: { key: { like: `editGame:user:${hostId}` } }, overrideAccess: true })
    // A form that is refused anyway doesn't use up the host's edits.
    expect((await patch({ level: 'nope' })).status).toBe(400)
    for (let i = 0; i < RATE_LIMITS.editGame.limit; i++) await edit({ title: `Edit ${i}` })
    const response = await patch({ title: 'One too many' })
    expect(response.status).toBe(429)
    expect((await response.json()).error.code).toBe('RATE_LIMITED')
    expect((await payload.findByID({ collection: 'games', id: gameId, depth: 0, overrideAccess: true })).title).not.toBe('One too many')
  })

  // Last: it takes the host's account with it.
  it('tells them too when the host deletes their account', async () => {
    await clearNotices()
    await watchedGame()
    const response = await deleteMe(new Request('http://localhost/api/v1/me', { method: 'DELETE', headers: { Cookie: `payload-token=${token}` } }))
    expect(response?.status).toBe(200)
    // The player was in both of the host's games.
    await vi.waitFor(async () => expect(await told('cancelled')).toEqual([2, 1, 1, 0]), { timeout: 4000 })
  })
})
