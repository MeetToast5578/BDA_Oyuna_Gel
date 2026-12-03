import { describe, expect, it } from 'vitest'

import { type Ball, type Hit, TICK, layoutCourt, newBall, releaseVelocity, stepCourt } from '@/components/site/hoopPhysics'

const court = layoutCourt(700, 440)
const { ground, hoop, r } = court

function run(balls: Ball[], seconds: number, each?: (t: number) => void, hits: Hit[] = []) {
  for (let t = 0; t < seconds; t += TICK) {
    stepCourt(court, balls, TICK, (hit) => hits.push(hit))
    each?.(t)
  }
  return hits
}

describe('hoop court: bounce', () => {
  it('a dropped ball rebounds to about 70% of its height, then settles on the floor', () => {
    const b = newBall(court, 200, 60)
    const startGap = ground - r - b.y
    let apex = Infinity
    let rising = false
    run([b], 1.6, () => {
      if (b.vy < 0) rising = true
      if (rising) apex = Math.min(apex, b.y)
    })
    const rebound = (ground - r - apex) / startGap
    expect(rebound).toBeGreaterThan(0.6)
    expect(rebound).toBeLessThan(0.8)
    run([b], 14)
    expect(b.y).toBeCloseTo(ground - r, 0)
    expect(Math.hypot(b.vx, b.vy)).toBeLessThan(1)
  })

  it('squashes flat against the floor on impact, then springs back', () => {
    const b = newBall(court, 200, ground - r - 300)
    let peak = 0
    run([b], 1.2, () => (peak = Math.max(peak, b.sq)))
    expect(peak).toBeGreaterThan(0.15)
    expect(peak).toBeLessThanOrEqual(0.4)
    const calm = newBall(court, 200, ground - r - 300)
    run([calm], 8)
    expect(Math.abs(calm.sq)).toBeLessThan(0.02)
  })

  it('presses flat against the floor for a moment, then lets go and stretches on the way out', () => {
    const b = newBall(court, 200, ground - r - 300)
    let pressed = 0
    let flattest = 0
    let stretchiest = 0
    run([b], 1.2, () => {
      if (b.dwell > 0) {
        pressed += TICK
        // Pinned to the floor while it is flat.
        expect(b.y).toBeCloseTo(ground - r, 3)
        flattest = Math.max(flattest, b.sq)
      } else stretchiest = Math.min(stretchiest, b.sq)
    })
    expect(pressed).toBeGreaterThan(0.02)
    expect(pressed).toBeLessThan(0.07)
    expect(flattest).toBeGreaterThan(0.2)
    expect(stretchiest).toBeLessThan(-0.05)
  })

  it('a rolling ball spins with the roll', () => {
    const b = newBall(court, 100, ground - r, 300, 0)
    run([b], 0.5)
    expect(b.w * b.r).toBeGreaterThan(b.vx * 0.8)
  })
})

describe('hoop court: nothing passes through anything', () => {
  it('a ball fired flat out at the backboard never gets into it', () => {
    for (const vy of [-600, 0, 400]) {
      const b = newBall(court, 100, hoop.y + 4, 2600, vy)
      run([b], 1.5, () => {
        // Distance from the ball's centre to the backboard's box (its face to the wall, top to bottom).
        const nearX = Math.max(hoop.boardX, Math.min(b.x, court.w))
        const nearY = Math.max(hoop.boardTop, Math.min(b.y, hoop.boardBottom))
        expect(Math.hypot(b.x - nearX, b.y - nearY)).toBeGreaterThan(r - 0.6)
      })
    }
  })

  it('a ball fired at a resting one never swaps sides with it', () => {
    const still = newBall(court, 300, ground - r)
    const fast = newBall(court, 100, ground - r, 2600, 0)
    const balls = [still, fast]
    // Through the first impact (it lands about 0.08 s in) they stay in order; after it they may bounce back
    // off the wall and meet again, but they are never inside each other.
    run(balls, 1, (t) => {
      if (t < 0.25) expect(fast.x).toBeLessThan(still.x)
      expect(Math.hypot(fast.x - still.x, fast.y - still.y)).toBeGreaterThan(2 * r - 1.5)
    })
  })

  it('ten balls dropped in a heap end up apart, on the floor and inside the court', () => {
    const balls = Array.from({ length: 10 }, (_, i) => newBall(court, 100 + (i % 3) * 5, 40 + i * 30, (i - 5) * 80, 0))
    run(balls, 8)
    for (const [i, a] of balls.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(r - 0.01)
      expect(a.y).toBeLessThanOrEqual(ground - r + 0.01)
      for (const b of balls.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * r - 2)
    }
  })

  it('a held ball dragged through another pushes it ahead instead of passing through', () => {
    const held = newBall(court, 100, ground - r)
    const other = newBall(court, 220, ground - r)
    held.held = true
    held.tx = 520
    held.ty = ground - r
    run([held, other], 1.5, (t) => {
      if (t < 0.2) expect(held.x).toBeLessThan(other.x)
      expect(Math.hypot(held.x - other.x, held.y - other.y)).toBeGreaterThan(2 * r - 1.5)
    })
    expect(held.x).toBeCloseTo(520, 0)
  })
})

describe('hoop court: scoring', () => {
  const fall = (x: number, y: number, vx = 0, vy = 0) => {
    const b = newBall(court, x, y, vx, vy)
    return run([b], 2.5).filter((hit) => hit.kind === 'basket')
  }
  const mid = (hoop.x1 + hoop.x2) / 2

  it('a ball dropped through the middle of the hoop scores exactly once', () => {
    expect(fall(mid, hoop.y - 120)).toHaveLength(1)
  })

  it('a ball that misses the rim does not score', () => {
    expect(fall(hoop.x1 - 90, hoop.y - 120)).toHaveLength(0)
  })

  it('a ball thrown up through the hoop from below, then falling back in, does not score', () => {
    expect(fall(mid, hoop.y + 150, 0, -1350)).toHaveLength(0)
  })
})

describe('hoop court: throwing', () => {
  it('reads the throw from the last 90 ms of the pointer and caps it', () => {
    const slow = releaseVelocity([
      { x: 0, y: 0, t: 0 },
      { x: 10, y: -5, t: 100 },
      { x: 20, y: -10, t: 150 },
    ])
    expect(slow.vx).toBeCloseTo(((20 - 10) / 50) * 1000, 0)
    const wild = releaseVelocity([
      { x: 0, y: 0, t: 0 },
      { x: 400, y: -300, t: 16 },
    ])
    expect(Math.hypot(wild.vx, wild.vy)).toBeCloseTo(1900, 0)
    expect(releaseVelocity([])).toEqual({ vx: 0, vy: 0 })
  })
})
