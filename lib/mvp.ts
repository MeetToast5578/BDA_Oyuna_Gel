import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { attendanceOpen } from '@/lib/attendance'
import { initialsOf, userAvatarUrl } from '@/lib/game-backend'
import type { Db } from '@/lib/join-game'

/** Voting for a game's best player runs over the same window as marking who came: kick-off to a week later. */
export const mvpOpen = attendanceOpen

export type VoteError = 'GAME_NOT_FOUND' | 'VOTING_CLOSED' | 'NOT_A_PLAYER' | 'INVALID_CANDIDATE' | 'OWN_VOTE'

/** Why a vote is refused, or null. Pure, so the rules read in one place and the tests need no database. */
export function voteError(vote: { gameFound: boolean; open: boolean; voterPlays: boolean; candidatePlays: boolean; voterId: number; candidateId: number }): VoteError | null {
  if (!vote.gameFound) return 'GAME_NOT_FOUND'
  if (!vote.open) return 'VOTING_CLOSED'
  if (!vote.voterPlays) return 'NOT_A_PLAYER'
  if (vote.voterId === vote.candidateId) return 'OWN_VOTE'
  return vote.candidatePlays ? null : 'INVALID_CANDIDATE'
}

type GameRow = { status: string; scheduled_at: string; is_demo: boolean | null }

/**
 * The people who played a game, with an account: those who joined and were not marked absent, and the host.
 * (The host has no participant row of their own unless they joined as a player.)
 */
async function players(db: Db, gameId: number) {
  const { rows } = await db.execute<{ id: number }>(sql`
    SELECT user_id AS id FROM game_participants
      WHERE game_id = ${gameId} AND user_id IS NOT NULL AND attendance IS DISTINCT FROM 'absent'
    UNION
    SELECT host_id AS id FROM games WHERE id = ${gameId} AND host_id IS NOT NULL`)
  return rows.map((row) => Number(row.id))
}

async function readGame(db: Db, gameId: number) {
  const { rows } = await db.execute<GameRow>(sql`SELECT status, scheduled_at, is_demo FROM games WHERE id = ${gameId}`)
  const game = rows[0]
  // An example game has no real players, so it takes no votes.
  return game && !game.is_demo ? game : null
}

const isOpen = (game: GameRow, now: Date) => mvpOpen({ status: game.status, scheduledAt: game.scheduled_at }, now)

/**
 * What the voter sees: who they can vote for and whom they chose. Null when voting does not concern
 * them (no such game, not a player of it); `open` is false once the week is over, and then the
 * ballot is only a record.
 */
export async function getMvpBallot(payload: Payload, gameId: number, voterId: number, now = new Date()) {
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  const game = await readGame(db, gameId)
  if (!game) return null
  const ids = await players(db, gameId)
  if (!ids.includes(voterId)) return null

  const [{ rows }, { docs }] = await Promise.all([
    db.execute<{ candidate_id: number }>(sql`SELECT candidate_id FROM mvp_votes WHERE game_id = ${gameId} AND voter_id = ${voterId}`),
    payload.find({
      collection: 'users',
      where: { id: { in: ids.filter((id) => id !== voterId) } },
      select: { fullName: true, profilePicture: true, avatarUrl: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  return {
    open: isOpen(game, now),
    myVote: rows[0] ? Number(rows[0].candidate_id) : null,
    candidates: docs
      .map((user) => {
        const name = user.fullName?.trim() || 'OyunaGəl istifadəçisi'
        return { id: user.id, name, initials: initialsOf(name), avatarUrl: userAvatarUrl(user) }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'az')),
  }
}

export type MvpBallot = NonNullable<Awaited<ReturnType<typeof getMvpBallot>>>

/** Records, or changes, the voter's one vote for the game. */
export async function castMvpVote(payload: Payload, gameId: number, voterId: number, candidateId: number, now = new Date()): Promise<{ ok: true } | { ok: false; code: VoteError }> {
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  const game = await readGame(db, gameId)
  const ids = game ? await players(db, gameId) : []
  const code = voteError({
    gameFound: game !== null,
    open: game !== null && isOpen(game, now),
    voterPlays: ids.includes(voterId),
    candidatePlays: ids.includes(candidateId),
    voterId,
    candidateId,
  })
  if (code) return { ok: false, code }
  await db.execute(sql`
    INSERT INTO mvp_votes (game_id, voter_id, candidate_id, updated_at, created_at)
    VALUES (${gameId}, ${voterId}, ${candidateId}, now(), now())
    ON CONFLICT (game_id, voter_id) DO UPDATE SET candidate_id = EXCLUDED.candidate_id, updated_at = now()`)
  return { ok: true }
}

/** How many votes a player has received across real games that were played. */
export async function mvpVotesFor(db: Db, userId: number) {
  const { rows } = await db.execute<{ count: string }>(sql`
    SELECT count(*) AS count FROM mvp_votes v JOIN games g ON g.id = v.game_id
    WHERE v.candidate_id = ${userId} AND v.voter_id IS NOT NULL AND g.is_demo IS NOT TRUE AND g.status <> 'cancelled'`)
  return Number(rows[0]?.count ?? 0)
}
