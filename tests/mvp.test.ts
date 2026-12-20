import { describe, expect, it } from 'vitest'

import { mvpOpen, voteError } from '@/lib/mvp'

const ok = { gameFound: true, open: true, voterPlays: true, candidatePlays: true, voterId: 1, candidateId: 2 }

describe('voteError', () => {
  it('lets a player of the game vote for another player of it', () => {
    expect(voteError(ok)).toBeNull()
  })

  it('names the first rule that fails', () => {
    expect(voteError({ ...ok, gameFound: false })).toBe('GAME_NOT_FOUND')
    expect(voteError({ ...ok, open: false })).toBe('VOTING_CLOSED')
    expect(voteError({ ...ok, voterPlays: false })).toBe('NOT_A_PLAYER')
    expect(voteError({ ...ok, candidatePlays: false })).toBe('INVALID_CANDIDATE')
  })

  it('refuses a vote for oneself even though one plays in the game', () => {
    expect(voteError({ ...ok, candidateId: 1 })).toBe('OWN_VOTE')
  })
})

describe('mvpOpen', () => {
  const game = { status: 'scheduled', scheduledAt: '2026-12-10T18:00:00Z' }

  it('opens at kick-off and closes a week later', () => {
    expect(mvpOpen(game, new Date('2026-12-10T17:59:00Z'))).toBe(false)
    expect(mvpOpen(game, new Date('2026-12-10T18:00:00Z'))).toBe(true)
    expect(mvpOpen(game, new Date('2026-12-17T18:00:00Z'))).toBe(true)
    expect(mvpOpen(game, new Date('2026-12-17T18:01:00Z'))).toBe(false)
  })

  it('never opens for a cancelled game', () => {
    expect(mvpOpen({ ...game, status: 'cancelled' }, new Date('2026-12-11T18:00:00Z'))).toBe(false)
  })
})
