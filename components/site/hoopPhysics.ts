/**
 * Physics for the 404 page's basketball court. Plain functions, no DOM, so the tests run them directly.
 * Units are pixels and seconds. The world is stepped in small fixed slices, and a slice never moves a ball
 * further than a third of its radius, so a fast ball cannot jump over a rim, the backboard or another ball.
 */

export type Hoop = {
  /** The rim's front tip and its back (at the backboard), and the height of the rim. */
  x1: number
  x2: number
  y: number
  /** The backboard's face, and how far it reaches up and down. */
  boardX: number
  boardTop: number
  boardBottom: number
  netH: number
}

export type Court = {
  w: number
  h: number
  /** Ball radius. */
  r: number
  /** Where the floor starts on screen, and the line the balls' bottoms rest on (a bit lower, in perspective). */
  floorTop: number
  ground: number
  hoop: Hoop
}

export type Ball = {
  r: number
  x: number
  y: number
  vx: number
  vy: number
  /** Spin (rad/s) and how far it has turned. */
  w: number
  a: number
  /** Squash: how flat the ball is along (nx, ny), the surface normal it last hit, and how fast that is changing. */
  sq: number
  sqv: number
  nx: number
  ny: number
  /** A hard hit presses the ball against what it hit for a moment: the time left, in total, and how flat it gets. */
  dwell: number
  dwellT: number
  peak: number
  /** Seconds since it appeared (for the pop-in) and the pause after a basket, so one ball scores once. */
  age: number
  cool: number
  /** Went up through the hoop from below: falling back in must not count. */
  up: boolean
  /** Held by the pointer: it glides to (tx, ty) and pushes the others instead of being pushed. */
  held: boolean
  tx: number
  ty: number
  /** Where it was at the start of the slice, for crossing checks. */
  py: number
}

export type Hit = { kind: 'floor' | 'wall' | 'board' | 'rim' | 'ball' | 'basket'; speed: number; x: number; y: number; nx: number; ny: number }

export const MAX_BALLS = 10
export const GRAVITY = 1800
export const MAX_THROW = 1900
const MAX_SPEED = 2600
/** The fixed step the game feeds to stepCourt. */
export const TICK = 1 / 120
/** Below this impact speed a contact does not bounce at all, or resting balls would shiver forever. */
const REST = 70
/** Impacts quieter than this make no event. */
const HIT_MIN = 140
const E_FLOOR = 0.84
const E_WALL = 0.78
const E_BOARD = 0.82
const E_RIM = 0.66
const E_BALL = 0.86
/** A held ball nudges others rather than batting them. */
const E_HELD = 0.25
const FRICTION = 0.45
const ROLLING = 34
const RIM_R = 3.5
/** After a ball lets go it springs back, about 7 wobbles a second. Ball against ball squashes by `PUNCH` per px/s of impact. */
const SPRING = 1930
const DAMPING = 26
const PUNCH = 0.0085
/** Only impacts faster than this press a ball against a surface. */
const PRESS_MIN = 160

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function layoutCourt(w: number, h: number): Court {
  const r = clamp(w / 20, 20, 28)
  const floorH = clamp(h * 0.26, 78, 118)
  const floorTop = h - floorH
  const boardX = w - 26
  const x2 = boardX - 3
  // A real rim is about 1.9 balls wide; this one is wider, because the pointer is clumsier than a hand.
  const y = Math.max(h * 0.34, 96)
  return {
    w,
    h,
    r,
    floorTop,
    ground: floorTop + floorH * 0.5,
    hoop: { x1: x2 - r * 2 * 2.25, x2, y, boardX, boardTop: y - 64, boardBottom: y + 26, netH: r * 1.5 },
  }
}

export function newBall(court: Court, x: number, y: number, vx = 0, vy = 0): Ball {
  return { r: court.r, x, y, vx, vy, w: 0, a: 0, sq: 0, sqv: 0, nx: 0, ny: -1, dwell: 0, dwellT: 0, peak: 0, age: 0, cool: 0, up: false, held: false, tx: x, ty: y, py: y }
}

/** The speed to throw at, from the last few pointer samples (px and ms): about the last 90 ms of movement. */
export function releaseVelocity(trail: { x: number; y: number; t: number }[]) {
  const last = trail[trail.length - 1]
  if (!last) return { vx: 0, vy: 0 }
  const first = trail.find((p) => last.t - p.t <= 90) ?? last
  const dt = Math.max(16, last.t - first.t)
  let vx = ((last.x - first.x) / dt) * 1000
  let vy = ((last.y - first.y) / dt) * 1000
  const speed = Math.hypot(vx, vy)
  if (speed > MAX_THROW) [vx, vy] = [(vx / speed) * MAX_THROW, (vy / speed) * MAX_THROW]
  return { vx, vy }
}

/** Ball against ball: an impact at `speed` along the normal (nx, ny) squashes the ball; the spring brings it back. */
function deform(b: Ball, nx: number, ny: number, speed: number) {
  if (speed < 90) return
  // A hit from a new direction while still wobbling from the last one: start over, gently.
  if (Math.abs(b.sq) > 0.04 && b.nx * nx + b.ny * ny < 0.85) [b.sq, b.sqv] = [b.sq * 0.3, b.sqv * 0.3]
  ;[b.nx, b.ny] = [nx, ny]
  b.sqv += Math.min(speed, 2200) * PUNCH
}

/**
 * The ball meets something solid. (nx, ny) points from the surface to the ball. The bounce keeps `e` of the
 * speed; friction grips the ball's surface, so it picks up spin, or loses it, the way a real one does.
 */
function contact(b: Ball, nx: number, ny: number, e: number, kind: Hit['kind'], emit?: (hit: Hit) => void) {
  const vn = b.vx * nx + b.vy * ny
  if (vn >= 0) return
  const speed = -vn
  const jn = -(1 + (speed < REST ? 0 : e)) * vn
  b.vx += jn * nx
  b.vy += jn * ny
  // Hollow ball: its surface slips against the contact by (vt - w r); 2.5 is 1 + r^2 / (2/3 r^2).
  const tx = -ny
  const ty = nx
  const slip = b.vx * tx + b.vy * ty - b.w * b.r
  const jt = clamp(-slip / 2.5, -FRICTION * jn, FRICTION * jn)
  b.vx += jt * tx
  b.vy += jt * ty
  b.w -= (1.5 * jt) / b.r
  if (speed > PRESS_MIN) {
    // The ball presses flat against the surface (25 to 55 ms, more the harder it came), then lets go
    // and, springing back, stretches along the way out. Frozen in place meanwhile: it is touching.
    b.dwellT = b.dwell = 0.025 + 0.03 * Math.min(1, speed / 1500)
    b.peak = clamp(0.06 + speed * 0.00019, 0, 0.4)
    ;[b.nx, b.ny, b.sq, b.sqv] = [nx, ny, 0, 0]
  }
  if (speed > HIT_MIN) emit?.({ kind, speed, x: b.x - nx * b.r, y: b.y - ny * b.r, nx, ny })
}

function collideRim(b: Ball, px: number, py: number, emit?: (hit: Hit) => void) {
  const dx = b.x - px
  const dy = b.y - py
  const d = Math.hypot(dx, dy)
  const min = b.r + RIM_R
  if (d === 0 || d >= min) return
  b.x = px + (dx / d) * min
  b.y = py + (dy / d) * min
  contact(b, dx / d, dy / d, E_RIM, 'rim', emit)
}

function collideStatics(court: Court, b: Ball, h: number, emit?: (hit: Hit) => void) {
  const { w, ground, hoop } = court
  // The backboard is a box from its face to the wall, so its top and bottom corners bounce a ball too.
  const ex = b.x - clamp(b.x, hoop.boardX, w)
  const ey = b.y - clamp(b.y, hoop.boardTop, hoop.boardBottom)
  const d = Math.hypot(ex, ey)
  if (d < b.r) {
    // d is 0 when the centre is inside the box (a ball pushed against it): out through the face.
    const [nx, ny] = d === 0 ? [-1, 0] : [ex / d, ey / d]
    if (d === 0) b.x = hoop.boardX - b.r
    else [b.x, b.y] = [b.x + nx * (b.r - d), b.y + ny * (b.r - d)]
    contact(b, nx, ny, E_BOARD, 'board', emit)
  }
  if (b.x < b.r) {
    b.x = b.r
    contact(b, 1, 0, E_WALL, 'wall', emit)
  }
  if (b.x > w - b.r) {
    b.x = w - b.r
    contact(b, -1, 0, E_WALL, 'wall', emit)
  }
  if (b.y < b.r) {
    b.y = b.r
    contact(b, 0, 1, E_WALL, 'wall', emit)
  }
  collideRim(b, hoop.x1, hoop.y, emit)
  collideRim(b, hoop.x2, hoop.y, emit)
  if (b.y > ground - b.r) {
    b.y = ground - b.r
    contact(b, 0, -1, E_FLOOR, 'floor', emit)
    if (Math.abs(b.vy) < 30) {
      // Resting on the floor: it rolls to a stop, and its spin follows the roll.
      b.vy = 0
      const slow = ROLLING * h
      b.vx = Math.abs(b.vx) <= slow ? 0 : b.vx - Math.sign(b.vx) * slow
      b.w += (b.vx / b.r - b.w) * Math.min(1, 12 * h)
    }
  }
}

/** Advance the court by `dt` seconds (call it with TICK). Fires `emit` for impacts and baskets. */
export function stepCourt(court: Court, balls: Ball[], dt: number, emit?: (hit: Hit) => void) {
  const { hoop } = court
  let fastest = 0
  for (const b of balls) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy))
  const n = Math.max(4, Math.ceil((fastest * dt) / (court.r * 0.33)))
  const h = dt / n
  for (let s = 0; s < n; s++) {
    for (const b of balls) {
      b.py = b.y
      b.age += h
      b.cool -= h
      if (b.dwell > 0 && !b.held) {
        b.dwell -= h
        b.sq = b.peak * Math.sin((Math.PI * (b.dwellT - b.dwell)) / b.dwellT)
        // Let go: flat no more, and already springing out the other way.
        if (b.dwell <= 0) [b.sq, b.sqv] = [0, -b.peak * 28]
        continue
      }
      if (b.held) {
        // Glide to the pointer, at most as fast as a throw and a third of a radius per slice.
        const dx = b.tx - b.x
        const dy = b.ty - b.y
        const d = Math.hypot(dx, dy)
        const move = Math.min(d, b.r * 0.33, MAX_THROW * h)
        const [ox, oy] = [b.x, b.y]
        if (d > 0) [b.x, b.y] = [b.x + (dx / d) * move, b.y + (dy / d) * move]
        ;[b.vx, b.vy] = [(b.x - ox) / h, (b.y - oy) / h]
        continue
      }
      b.vy += GRAVITY * h
      const speed = Math.hypot(b.vx, b.vy)
      if (speed > MAX_SPEED) [b.vx, b.vy] = [(b.vx / speed) * MAX_SPEED, (b.vy / speed) * MAX_SPEED]
      b.x += b.vx * h
      b.y += b.vy * h
      b.a += b.w * h
      b.w *= 1 - 0.25 * h
      // The net slows a ball that drops through it.
      if (b.x > hoop.x1 && b.x < hoop.x2 && b.y > hoop.y && b.y < hoop.y + hoop.netH) {
        b.vx -= b.vx * Math.min(1, 7 * h)
        b.vy -= b.vy * Math.min(1, 1.1 * h)
      }
    }
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i]
        const b = balls[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        const min = a.r + b.r
        if (d === 0 || d >= min) continue
        const nx = dx / d
        const ny = dy / d
        // A held ball has infinite mass: the other one takes the whole push.
        const ia = a.held ? 0 : 1
        const ib = b.held ? 0 : 1
        if (ia + ib === 0) continue
        const share = (min - d) / (ia + ib)
        a.x -= nx * share * ia
        a.y -= ny * share * ia
        b.x += nx * share * ib
        b.y += ny * share * ib
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (vn >= 0) continue
        const jn = (-(1 + (-vn < REST ? 0 : a.held || b.held ? E_HELD : E_BALL)) * vn) / (ia + ib)
        a.vx -= jn * ia * nx
        a.vy -= jn * ia * ny
        b.vx += jn * ib * nx
        b.vy += jn * ib * ny
        deform(a, -nx, -ny, -vn)
        deform(b, nx, ny, -vn)
        if (-vn > HIT_MIN) emit?.({ kind: 'ball', speed: -vn, x: a.x + nx * a.r, y: a.y + ny * a.r, nx, ny })
      }
    }
    for (const b of balls) {
      if (b.dwell > 0 && !b.held) continue
      // Twice: the rim can push a ball back into the backboard, and the second pass settles that.
      if (!b.held) for (let pass = 0; pass < 2; pass++) collideStatics(court, b, h, emit)
      b.sqv += (-SPRING * b.sq - DAMPING * b.sqv) * h
      b.sq = clamp(b.sq + b.sqv * h, -0.2, 0.4)
      // Through the hoop: down across the rim's height, between its two ends. From below, it never counts.
      if (b.x > hoop.x1 && b.x < hoop.x2) {
        if (b.py < hoop.y && b.y >= hoop.y && b.vy > 0 && !b.up && b.cool <= 0) {
          b.cool = 0.8
          emit?.({ kind: 'basket', speed: b.vy, x: b.x, y: hoop.y, nx: 0, ny: 1 })
        }
        if (b.py > hoop.y && b.y <= hoop.y && b.vy < 0) b.up = true
      }
      if (b.up && b.y > hoop.y + hoop.netH + b.r) b.up = false
    }
  }
}
