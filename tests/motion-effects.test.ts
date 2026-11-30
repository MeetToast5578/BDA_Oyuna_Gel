import { describe, expect, it } from 'vitest'

import { kickoffState } from '@/components/games/KickoffRing'
import { flipNoise } from '@/components/home/FlipText'
import { pushStrength } from '@/components/site/DotField'
import { nextHidden } from '@/components/site/MotionLayer'
import { CELL, cellsAlong } from '@/components/site/PixelTrail'
import { burstParticles, firstVisible, initialsOf } from '@/lib/celebrate'

const MIN = 60_000
const start = Date.UTC(2026, 11, 1, 16, 0)

describe('kick-off ring', () => {
  it('stays hidden more than a day out and when the time is unknown', () => {
    expect(kickoffState(start, start - 25 * 60 * MIN)).toBeNull()
    expect(kickoffState(Number.NaN, start)).toBeNull()
  })

  it('counts hours and minutes, then turns "soon" in the last hour and "live" at kick-off', () => {
    expect(kickoffState(start, start - (3 * 60 + 20) * MIN)).toMatchObject({ kind: 'later', label: '3 saat 20 dəq qalıb' })
    expect(kickoffState(start, start - 2 * 60 * MIN)).toMatchObject({ label: '2 saat qalıb' })
    expect(kickoffState(start, start - 45 * MIN)).toMatchObject({ kind: 'soon', label: 'Tezliklə · 45 dəq qalıb' })
    expect(kickoffState(start, start - 30_000)).toMatchObject({ kind: 'soon', label: 'Tezliklə · 1 dəq qalıb' })
    expect(kickoffState(start, start + MIN)).toMatchObject({ kind: 'live', fraction: 0, label: 'Oyun başladı' })
  })

  it('keeps the ring full until the last six hours, then empties it', () => {
    expect(kickoffState(start, start - 10 * 60 * MIN)?.fraction).toBe(1)
    expect(kickoffState(start, start - 3 * 60 * MIN)?.fraction).toBeCloseTo(0.5)
  })
})

describe('pixel trail', () => {
  it('lights every cell on the way, so a fast swipe leaves no gap', () => {
    const cells = cellsAlong({ x: 0, y: 5 }, { x: CELL * 5 + 2, y: 5 })
    expect(cells.map(([x]) => x)).toEqual([0, 1, 2, 3, 4, 5])
    expect(new Set(cells.map((c) => c.join())).size).toBe(cells.length)
  })

  it('lights one cell for the first point', () => {
    expect(cellsAlong(null, { x: CELL * 2 + 1, y: CELL + 1 })).toEqual([[2, 1]])
  })
})

describe('flip board', () => {
  it('flips digits through digits and letters through letters of the same case, and leaves the rest', () => {
    const r = () => 0.5
    expect(flipNoise('7', r)).toMatch(/^\d$/)
    expect(flipNoise('B', r)).toMatch(/^\p{Lu}$/u)
    expect(flipNoise('ü', r)).toMatch(/^\p{Ll}$/u)
    expect(flipNoise('·')).toBe('·')
    expect(flipNoise(':')).toBe(':')
  })
})

describe('join celebration', () => {
  it('starts confetti at the tick, upward, with the game\'s own ball leading the balls', () => {
    const parts = burstParticles(100, 200, 'tennis', () => 0.5, 10)
    expect(parts).toHaveLength(14)
    expect(parts.every((p) => p.x === 100 && p.y === 200)).toBe(true)
    expect(parts.slice(0, 10).every((p) => p.vy < 0 && p.color)).toBe(true)
    expect(parts.slice(10).every((p) => !p.color && p.vy < 0)).toBe(true)
  })

  it('takes initials from the first two names, Azerbaijani capitals included', () => {
    expect(initialsOf('rəşad əliyev')).toBe('RƏ')
    expect(initialsOf('  İlkin  ')).toBe('İ')
    expect(initialsOf('ilkin quliyev məmməd')).toBe('İQ')
  })
})

describe('avatar flight target', () => {
  const at = (top: number, bottom: number, width = 100) => ({ getBoundingClientRect: () => ({ top, bottom, width }) }) as unknown as Element

  it('takes the players list when it is on screen, else the next visible target', () => {
    const list = at(900, 960)
    const chip = at(10, 50)
    expect(firstVisible([list, chip], 800)).toBe(chip)
    expect(firstVisible([at(300, 360), chip], 800)).not.toBe(chip)
    expect(firstVisible([null, at(-80, -20)], 800)).toBeUndefined()
    expect(firstVisible([at(100, 140, 0)], 800)).toBeUndefined()
    // Peeking in at the bottom edge is not enough.
    expect(firstVisible([at(790, 840), chip], 800)).toBe(chip)
  })
})

describe('dot field', () => {
  it('pushes hardest at the pointer and not at all beyond its reach', () => {
    expect(pushStrength(0)).toBe(1)
    expect(pushStrength(55)).toBeCloseTo(0.25)
    expect(pushStrength(200)).toBe(0)
  })
})

describe('header auto-hide', () => {
  it('always shows near the top of the page', () => {
    expect(nextHidden(true, 40, 30)).toBe(false)
  })

  it('hides when scrolling down, shows again on the way up, and ignores small jitters', () => {
    expect(nextHidden(false, 600, 24)).toBe(true)
    expect(nextHidden(true, 580, -20)).toBe(false)
    expect(nextHidden(true, 600, 3)).toBe(true)
    expect(nextHidden(false, 600, -3)).toBe(false)
  })
})
