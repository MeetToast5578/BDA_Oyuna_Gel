import 'dotenv/config'
import { SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Payload } from 'payload'

import { POST as logout } from '@/app/api/auth/logout/route'

/**
 * The Google session is a signed token with no record on the server, so signing out has to end earlier
 * tokens another way: the person's `sessionsValidFrom`, checked by the `google` strategy in collections/Users.ts.
 */
describe.skipIf(!process.env.DATABASE_URL)('signing out ends the session (Postgres)', () => {
  const suffix = Date.now()
  const googleId = `revoke-${suffix}`
  let payload: Payload
  let userId: number

  /** A session token as the Google callback makes it; `issuedAt` in seconds. */
  const mint = (issuedAt?: number) =>
    new SignJWT({ userId: String(userId) })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(googleId)
      .setIssuedAt(issuedAt)
      .setExpirationTime('7d')
      .sign(new TextEncoder().encode(process.env.PAYLOAD_SECRET))
  const whoIs = async (token: string) => (await payload.auth({ headers: new Headers({ cookie: `google_session=${token}` }) })).user?.id ?? null
  const signOut = (cookie?: string) => logout(new Request('http://localhost/api/auth/logout', { method: 'POST', headers: cookie ? { cookie } : {} }))

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    payload = await getPayload({ config: (await import('@/payload.config')).default })
    userId = (await payload.create({ collection: 'users', overrideAccess: true, data: { email: `revoke-${suffix}@oyunagel.test`, password: 'revoke-test-password', fullName: 'Revoke', googleId } })).id
  })

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'users', where: { id: { equals: userId } }, overrideAccess: true })
    await payload.db.destroy?.()
  })

  it('stops a copied cookie working after sign-out, and lets a new sign-in through', async () => {
    const now = Math.floor(Date.now() / 1000)
    const mine = await mint(now - 30)
    const copy = await mint(now - 20)
    expect(await whoIs(mine)).toBe(userId)
    expect(await whoIs(copy)).toBe(userId)

    const response = await signOut(`google_session=${mine}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toMatch(/google_session=;/)
    expect(await whoIs(mine)).toBeNull()
    expect(await whoIs(copy)).toBeNull()

    // Signing in again straight afterwards is a new session, even within the same second.
    expect(await whoIs(await mint())).toBe(userId)
  })

  it('signing out never fails, with no session or a broken one', async () => {
    expect((await signOut()).status).toBe(200)
    expect((await signOut('google_session=not-a-token')).status).toBe(200)
  })
})
