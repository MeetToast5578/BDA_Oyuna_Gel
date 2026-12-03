'use client'

import { useEffect, useRef } from 'react'

import { SportIcon } from '@/components/games/bits'
import styles from './Hero.module.css'

const SPORTS = ['football', 'basketball', 'tennis'] as const

/** A ball's offset from its resting spot (px) and its velocity (px per frame). */
export type Body = { hx: number; hy: number; r: number; x: number; y: number; vx: number; vy: number; held?: boolean }
export type Bounds = { top: number; right: number; bottom: number; left: number }

const SPRING = 0.004
const FRICTION = 0.965
const WALL_BOUNCE = 0.8
const SHOCK_RADIUS = 380
const SHOCK_POWER = 22

/**
 * One frame for the floating balls: no gravity, a weak spring back to each resting spot, walls at
 * the hero's edges and ball-to-ball bumps. A held ball is moved by the pointer, not here.
 * Returns whether anything is still moving.
 */
export function stepBodies(bodies: Body[], bounds: Bounds) {
  let moving = false
  for (const b of bodies) {
    if (b.held) {
      moving = true
      continue
    }
    b.vx = (b.vx - b.x * SPRING) * FRICTION
    b.vy = (b.vy - b.y * SPRING) * FRICTION
    b.x += b.vx
    b.y += b.vy
    const cx = b.hx + b.x
    const cy = b.hy + b.y
    if (cx - b.r < bounds.left) [b.x, b.vx] = [bounds.left + b.r - b.hx, Math.abs(b.vx) * WALL_BOUNCE]
    if (cx + b.r > bounds.right) [b.x, b.vx] = [bounds.right - b.r - b.hx, -Math.abs(b.vx) * WALL_BOUNCE]
    if (cy - b.r < bounds.top) [b.y, b.vy] = [bounds.top + b.r - b.hy, Math.abs(b.vy) * WALL_BOUNCE]
    if (cy + b.r > bounds.bottom) [b.y, b.vy] = [bounds.bottom - b.r - b.hy, -Math.abs(b.vy) * WALL_BOUNCE]
    if (Math.abs(b.vx) + Math.abs(b.vy) > 0.04 || Math.abs(b.x) + Math.abs(b.y) > 0.4) moving = true
    else [b.x, b.y, b.vx, b.vy] = [0, 0, 0, 0]
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const b = bodies[j]
      const dx = b.hx + b.x - (a.hx + a.x)
      const dy = b.hy + b.y - (a.hy + a.y)
      const d = Math.hypot(dx, dy)
      const min = a.r + b.r
      if (d === 0 || d >= min) continue
      const nx = dx / d
      const ny = dy / d
      // Split the overlap, or give all of it to the free ball when the other is held.
      const push = (min - d) / (a.held || b.held ? 1 : 2)
      if (!a.held) [a.x, a.y] = [a.x - nx * push, a.y - ny * push]
      if (!b.held) [b.x, b.y] = [b.x + nx * push, b.y + ny * push]
      const along = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (along < 0) {
        if (!a.held) [a.vx, a.vy] = [a.vx + along * nx, a.vy + along * ny]
        if (!b.held) [b.vx, b.vy] = [b.vx - along * nx, b.vy - along * ny]
      }
      moving = true
    }
  }
  return moving
}

/** The push a shockwave at (px, py) gives a ball centred at (cx, cy): strongest close by, none past the radius. */
export function shockImpulse(px: number, py: number, cx: number, cy: number) {
  const dx = cx - px
  const dy = cy - py
  const d = Math.hypot(dx, dy)
  if (d >= SHOCK_RADIUS) return { vx: 0, vy: 0 }
  const power = SHOCK_POWER * (1 - d / SHOCK_RADIUS)
  // Straight on top of a ball: pop it upward.
  return d < 1 ? { vx: 0, vy: -power } : { vx: (dx / d) * power, vy: (dy / d) * power }
}

/**
 * The hero's playground. The three sport balls float in the margins; grab and throw them, swipe
 * through them or tap one to kick it, and they bounce off the hero's edges and each other before
 * drifting home. A click on the empty background sends out a shockwave, and the grid lights up
 * around the mouse. Balls show on wide screens only; everything stops for reduced motion.
 */
export function HeroPlay() {
  const wrap = useRef<HTMLDivElement>(null)
  const ballRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    const hero = wrap.current?.parentElement
    // A copy: on unmount React empties `ballRefs.current` before this effect's cleanup runs, and the cleanup needs the balls.
    const els = [...ballRefs.current]
    if (!hero || els.some((el) => !el)) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    // The balls are hidden on narrow screens (CSS); then only the rings and the grid light play.
    const showing = () => wrap.current?.offsetParent != null

    const bodies: Body[] = els.map(() => ({ hx: 0, hy: 0, r: 0, x: 0, y: 0, vx: 0, vy: 0 }))
    const spin = els.map(() => 0)
    let bounds: Bounds = { top: 0, right: 0, bottom: 0, left: 0 }
    const measure = () => {
      els.forEach((el, i) => {
        const b = bodies[i]
        b.r = el!.offsetWidth / 2
        b.hx = el!.offsetLeft + b.r
        b.hy = el!.offsetTop + b.r
      })
      // The floating header covers the top of the hero; the balls bounce off its bottom edge.
      const header = parseFloat(getComputedStyle(hero).getPropertyValue('--header-height')) || 80
      bounds = { top: header, right: hero.clientWidth, bottom: hero.clientHeight, left: 0 }
    }
    measure()
    // Measured while hidden, everything is 0; measure again when the balls come back.
    const sizes = new ResizeObserver(measure)
    sizes.observe(hero)

    let frame = 0
    const paint = () => {
      bodies.forEach((b, i) => {
        spin[i] += (b.vx / Math.max(b.r, 1)) * (180 / Math.PI)
        const el = els[i]!
        el.style.translate = b.x || b.y ? `${b.x.toFixed(1)}px ${b.y.toFixed(1)}px` : ''
        el.style.rotate = `${(spin[i] % 360).toFixed(1)}deg`
      })
    }
    const loop = () => {
      const moving = stepBodies(bodies, bounds)
      paint()
      frame = moving ? requestAnimationFrame(loop) : 0
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(loop)
    }

    const local = (event: PointerEvent) => {
      const r = hero.getBoundingClientRect()
      return { x: event.clientX - r.left, y: event.clientY - r.top, t: performance.now() }
    }

    // Grab and throw.
    let held: { body: Body; el: HTMLElement; dx: number; dy: number; trail: Array<{ x: number; y: number; t: number }> } | null = null
    const onDown = (event: PointerEvent) => {
      if (reduced.matches || event.button !== 0) return
      const index = els.findIndex((el) => el === event.currentTarget)
      const body = bodies[index]
      const p = local(event)
      held = { body, el: els[index]!, dx: p.x - (body.hx + body.x), dy: p.y - (body.hy + body.y), trail: [p] }
      body.held = true
      body.vx = body.vy = 0
      held.el.dataset.held = ''
      held.el.setPointerCapture(event.pointerId)
      event.preventDefault()
      wake()
    }
    const onDrag = (event: PointerEvent) => {
      if (!held) return
      const p = local(event)
      const { body } = held
      const x = Math.max(bounds.left + body.r, Math.min(bounds.right - body.r, p.x - held.dx))
      const y = Math.max(bounds.top + body.r, Math.min(bounds.bottom - body.r, p.y - held.dy))
      body.x = x - body.hx
      body.y = y - body.hy
      held.trail = [...held.trail.slice(-5), p]
    }
    const onUp = () => {
      if (!held) return
      const { body, el, trail } = held
      const first = trail[0]
      const last = trail[trail.length - 1]
      const dt = Math.max(16, last.t - first.t)
      const distance = Math.hypot(last.x - first.x, last.y - first.y)
      if (distance < 6) {
        // A tap, not a throw: kick it up and to a random side.
        body.vx = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6)
        body.vy = -16 - Math.random() * 6
      } else {
        const clamp = (v: number) => Math.max(-40, Math.min(40, v))
        body.vx = clamp(((last.x - first.x) / dt) * 16)
        body.vy = clamp(((last.y - first.y) / dt) * 16)
      }
      body.held = false
      delete el.dataset.held
      held = null
      wake()
    }
    for (const el of els) {
      el!.addEventListener('pointerdown', onDown)
      el!.addEventListener('pointermove', onDrag)
      el!.addEventListener('pointerup', onUp)
      el!.addEventListener('pointercancel', onUp)
    }

    // The mouse: lights the grid, and a quick swipe through a ball flicks it along.
    let last: { x: number; y: number; t: number } | null = null
    const onMove = (event: PointerEvent) => {
      const p = local(event)
      hero.style.setProperty('--mx', `${p.x}px`)
      hero.style.setProperty('--my', `${p.y}px`)
      if (!held && last && !reduced.matches && event.pointerType === 'mouse' && showing()) {
        const dt = Math.max(8, p.t - last.t)
        const vx = ((p.x - last.x) / dt) * 16
        const vy = ((p.y - last.y) / dt) * 16
        if (Math.hypot(vx, vy) > 6) {
          for (const b of bodies) {
            if (Math.hypot(p.x - (b.hx + b.x), p.y - (b.hy + b.y)) < b.r + 4) {
              b.vx += vx * 0.5
              b.vy += vy * 0.5
              wake()
            }
          }
        }
      }
      last = p
    }
    const onLeave = () => {
      last = null
    }

    // A click on the background: a ring spreads from the point and shoves the balls near it.
    const onBackground = (event: PointerEvent) => {
      if (reduced.matches || event.button !== 0) return
      const target = event.target as Element
      if (target.closest('a, button, input, select, textarea, label, [data-ball], [data-tilt]')) return
      // Text in the hero stays selectable; only the empty areas around it make waves.
      if (target.closest('h1, p, li')) return
      const p = local(event)
      const ring = document.createElement('span')
      ring.className = styles.shock
      ring.setAttribute('aria-hidden', 'true')
      ring.style.left = `${p.x}px`
      ring.style.top = `${p.y}px`
      hero.append(ring)
      ring.addEventListener('animationend', () => ring.remove(), { once: true })
      if (!showing()) return
      for (const b of bodies) {
        const kick = shockImpulse(p.x, p.y, b.hx + b.x, b.hy + b.y)
        b.vx += kick.vx
        b.vy += kick.vy
      }
      wake()
    }

    hero.addEventListener('pointermove', onMove, { passive: true })
    hero.addEventListener('pointerleave', onLeave)
    hero.addEventListener('pointerdown', onBackground)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      hero.removeEventListener('pointermove', onMove)
      hero.removeEventListener('pointerleave', onLeave)
      hero.removeEventListener('pointerdown', onBackground)
      for (const el of els) {
        el!.removeEventListener('pointerdown', onDown)
        el!.removeEventListener('pointermove', onDrag)
        el!.removeEventListener('pointerup', onUp)
        el!.removeEventListener('pointercancel', onUp)
      }
    }
  }, [])

  return (
    <div ref={wrap} className={styles.balls} aria-hidden="true">
      {SPORTS.map((sport, index) => (
        <span
          key={sport}
          data-sport={sport}
          data-ball=""
          className={styles.ball}
          ref={(el) => {
            ballRefs.current[index] = el
          }}
        >
          <SportIcon sport={sport} size={44} />
        </span>
      ))}
    </div>
  )
}
