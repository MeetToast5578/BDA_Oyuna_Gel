import { NextResponse } from 'next/server'

import { getPayloadClient } from '@/lib/game-queries'

/**
 * Ends the Google session. Payload's own `POST /api/users/logout` ends password sessions but doesn't
 * know about the `google_session` cookie, so the frontend calls both.
 *
 * The session is a signed token with no record on the server, so deleting the cookie only forgets this
 * browser's copy. Every session of the person issued before now is ended too (`sessionsValidFrom`, checked
 * by the `google` strategy in collections/Users.ts), so a copied cookie stops working. That includes their
 * other devices: they sign in again with one tap.
 */
export const POST = async (request: Request) => {
  try {
    const payload = await getPayloadClient()
    const { user } = await payload.auth({ headers: request.headers })
    // Whole seconds, like the token's `iat`, so signing in again right after still counts as a newer session.
    if (user) {
      await payload.update({
        collection: 'users',
        id: user.id,
        data: { sessionsValidFrom: new Date(Math.floor(Date.now() / 1000) * 1000).toISOString() },
        overrideAccess: true,
      })
    }
  } catch (error) {
    // Signing out must not fail over this: the cookie is cleared either way.
    console.error('logout', error)
  }

  const response = NextResponse.json({ ok: true })
  response.cookies.set('google_session', '', {
    httpOnly: true,
    maxAge: 0,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
  return response
}
