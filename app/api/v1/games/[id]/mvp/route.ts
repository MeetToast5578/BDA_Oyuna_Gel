import { NextResponse } from 'next/server'

import { apiError } from '@/lib/api-response'
import { castMvpVote, getMvpBallot, type VoteError } from '@/lib/mvp'
import { clientIp, isRateLimited, rateLimitedResponse } from '@/lib/rate-limit'
import { parseId, requireUser } from '@/lib/team-routes'

const VOTE_ERRORS: Record<VoteError, { status: number; message: string }> = {
  GAME_NOT_FOUND: { status: 404, message: 'Oyun tapılmadı.' },
  VOTING_CLOSED: { status: 409, message: 'Səsvermə oyun başlayandan sonra bir həftə açıq olur.' },
  NOT_A_PLAYER: { status: 403, message: 'Yalnız oyunda iştirak edənlər səs verə bilər.' },
  INVALID_CANDIDATE: { status: 409, message: 'Bu oyunçu həmin oyunda iştirak etməyib.' },
  OWN_VOTE: { status: 400, message: 'Özünüzə səs verə bilməzsiniz.' },
}

/** The ballot of a game: who the signed-in player can vote for and whom they chose. 404 for anyone who did not play. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gameId = parseId((await params).id)
  if (!gameId) return apiError('GAME_NOT_FOUND', 'Oyun tapılmadı.', 404)
  try {
    const auth = await requireUser(request)
    if ('error' in auth) return auth.error
    const ballot = await getMvpBallot(auth.payload, gameId, auth.userId)
    return ballot ? NextResponse.json(ballot) : apiError('NOT_A_PLAYER', 'Yalnız oyunda iştirak edənlər səs verə bilər.', 403)
  } catch (error) {
    console.error(error)
    return apiError('INTERNAL_ERROR', 'Səsvermə yüklənmədi.', 500)
  }
}

/**
 * "MVP seç": `{ candidateId }`, one vote per player per game that can be changed until the week after
 * kick-off ends. Players of the game only, never for oneself. Answers with the ballot.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gameId = parseId((await params).id)
  if (!gameId) return apiError('GAME_NOT_FOUND', 'Oyun tapılmadı.', 404)
  try {
    const auth = await requireUser(request)
    if ('error' in auth) return auth.error
    if (await isRateLimited(auth.payload, 'mvpVote', { userId: auth.userId, ip: clientIp(request) })) return rateLimitedResponse()

    const body = (await request.json().catch(() => null)) as { candidateId?: unknown } | null
    const candidateId = parseId(String(body?.candidateId ?? ''))
    if (!candidateId) return apiError('INVALID_CANDIDATE', 'Oyunçunu seçin.', 400)

    const result = await castMvpVote(auth.payload, gameId, auth.userId, candidateId)
    if (!result.ok) return apiError(result.code, VOTE_ERRORS[result.code].message, VOTE_ERRORS[result.code].status)

    return NextResponse.json(await getMvpBallot(auth.payload, gameId, auth.userId))
  } catch (error) {
    console.error(error)
    return apiError('INTERNAL_ERROR', 'Səsi yadda saxlamaq mümkün olmadı.', 500)
  }
}
