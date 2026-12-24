import { NextResponse } from 'next/server'

import { apiError } from '@/lib/api-response'
import { clientIp, isRateLimited, rateLimitedResponse } from '@/lib/rate-limit'
import { parseId, requireUser } from '@/lib/team-routes'

const REASONS = ['name', 'photo', 'other'] as const

/**
 * "Şikayət et" on a player's card: signed in, one report per player, ten a day. An admin reads it in
 * the admin panel (Card reports) and switches the card off if it is right. Reporting twice answers ok.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const reportedId = parseId((await params).id)
  if (!reportedId) return apiError('INVALID_USER_ID', 'İstifadəçi ID-si yanlışdır.', 400)

  try {
    const auth = await requireUser(request)
    if ('error' in auth) return auth.error
    if (auth.userId === reportedId) return apiError('OWN_CARD', 'Öz kartınızı şikayət edə bilməzsiniz.', 400)
    if (await isRateLimited(auth.payload, 'reportCard', { userId: auth.userId, ip: clientIp(request) })) return rateLimitedResponse()

    const body = (await request.json().catch(() => null)) as { reason?: unknown } | null
    const reason = REASONS.find((value) => value === body?.reason)
    if (!reason) return apiError('INVALID_REASON', 'Səbəbi seçin: ad, şəkil və ya digər.', 400)

    const target = await auth.payload.count({
      collection: 'users',
      where: { and: [{ id: { equals: reportedId } }, { cardEnabled: { equals: true } }] },
      overrideAccess: true,
    })
    if (target.totalDocs === 0) return apiError('CARD_NOT_FOUND', 'Kart tapılmadı.', 404)

    // The unique (player, reporter) index makes a second report a no-op.
    await auth.payload
      .create({ collection: 'card-reports', data: { reportedUser: reportedId, reporter: auth.userId, reason, status: 'pending' }, overrideAccess: true })
      .catch((error: unknown) => {
        if (!/unique|duplicate/i.test(String((error as Error)?.message) + String((error as { cause?: Error })?.cause?.message))) throw error
      })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (error) {
    console.error(error)
    return apiError('INTERNAL_ERROR', 'Şikayəti göndərmək mümkün olmadı.', 500)
  }
}
