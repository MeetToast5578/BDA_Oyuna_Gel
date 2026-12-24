import { describe, expect, it } from 'vitest'

import { mvpOpen, mvpShown, mvpWinners, voteError } from '@/lib/mvp'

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

describe('mvpWinners', () => {
  const votes = (...counts: number[]) => counts.map((count, index) => ({ id: index + 1, votes: count }))

  it('names whoever has the most votes, and everyone level on a tie', () => {
    expect(mvpWinners(votes(1, 3, 2))).toEqual([2])
    expect(mvpWinners(votes(2, 2, 1))).toEqual([1, 2])
  })

  it('names nobody under three votes, or when each vote went to someone else', () => {
    expect(mvpWinners([])).toEqual([])
    expect(mvpWinners(votes(2))).toEqual([])
    expect(mvpWinners(votes(1, 1, 1))).toEqual([])
  })
})

describe('mvpShown', () => {
  const game = { status: 'scheduled', scheduledAt: '2026-12-26T15:00:00Z' }

  it('waits for the week of voting to end', () => {
    expect(mvpShown(game, new Date('2026-12-26T14:00:00Z'))).toBe(false)
    expect(mvpShown(game, new Date('2027-01-02T15:00:00Z'))).toBe(false)
    expect(mvpShown(game, new Date('2027-01-02T15:01:00Z'))).toBe(true)
  })

  it('never shows a cancelled game, or one whose voters were told the result stays private', () => {
    const later = new Date('2027-02-01T00:00:00Z')
    expect(mvpShown({ ...game, status: 'cancelled' }, later)).toBe(false)
    expect(mvpShown({ ...game, scheduledAt: '2026-12-24T19:59:00Z' }, later)).toBe(false)
    expect(mvpShown({ ...game, scheduledAt: '2026-12-24T20:00:00Z' }, later)).toBe(true)
  })
})
