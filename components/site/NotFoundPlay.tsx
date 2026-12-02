'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import { type Ball, type Hit, GRAVITY, MAX_BALLS, TICK, layoutCourt, newBall, releaseVelocity, stepCourt } from './hoopPhysics'
import { paintScene } from './hoopScene'
import styles from './NotFoundPlay.module.css'

const LINES = ['Bu səhifə yoxdur. Amma top atmaq olar!', 'Topu tut və səbətə at.', 'Bir də cəhd et!', 'Komanda yığırıq, sən də gəl.']

/** The basketball with eyes: they follow the pointer anywhere on the page; a tap makes it bounce and talk. */
export function BallMascot() {
  const pupils = useRef<Array<HTMLElement | null>>([])
  const ball = useRef<HTMLButtonElement>(null)
  const [line, setLine] = useState(0)

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      for (const pupil of pupils.current) {
        const eye = pupil?.parentElement
        if (!pupil || !eye) continue
        const r = eye.getBoundingClientRect()
        const dx = event.clientX - (r.left + r.width / 2)
        const dy = event.clientY - (r.top + r.height / 2)
        const d = Math.hypot(dx, dy) || 1
        const k = Math.min(1, d / 160) * 5
        pupil.style.translate = `${((dx / d) * k).toFixed(1)}px ${((dy / d) * k).toFixed(1)}px`
      }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  return (
    <div className={styles.mascot}>
      <button
        type="button"
        ref={ball}
        className={styles.ball}
        onClick={() => {
          setLine((n) => (n + 1) % LINES.length)
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
          // A bounce and a blink, restarted on every tap.
          ball.current?.animate(
            [{ transform: 'none' }, { transform: 'translateY(-22px) scaleY(1.05)', offset: 0.3 }, { transform: 'scale(1.08, .9)', offset: 0.6 }, { transform: 'none' }],
            { duration: 600, easing: 'cubic-bezier(.34,1.56,.64,1)' },
          )
          ball.current?.querySelectorAll(`.${styles.eye}`).forEach((eye) => eye.animate([{ transform: 'none' }, { transform: 'scaleY(.1)' }, { transform: 'none' }], { duration: 240, delay: 60 }))
        }}
        aria-label="Topa toxun"
      >
        <Image src="/icons/sport-basketball.webp" alt="" width={112} height={112} unoptimized priority />
        <span className={styles.eyes} aria-hidden="true">
          {[0, 1].map((index) => (
            <span key={index} className={styles.eye}>
              <span
                className={styles.pupil}
                ref={(el) => {
                  pupils.current[index] = el
                }}
              />
            </span>
          ))}
        </span>
      </button>
      <p className={styles.bubble} aria-live="polite">
        {LINES[line]}
      </p>
    </div>
  )
}

type Fx = { k: 'dust' | 'spark' | 'conf' | 'ring'; x: number; y: number; vx: number; vy: number; t: number; life: number; s: number; c: string; rot: number; vr: number }
type Floater = { x: number; y: number; text: string; color: string; size: number; t: number }

const START_BALLS = 3
const CONFETTI = ['#e8a33d', '#7b6cff', '#f26b4f', '#ffffff', '#ffd27f', '#22c55e']
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const easeOutBack = (p: number) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2

/**
 * A small basketball court: grab a ball (mouse or finger), throw it, and score through the hoop. The
 * physics lives in hoopPhysics (fixed steps, so a fast ball cannot pass through anything, and real bounce
 * and spin); the court's scenery is painted once by hoopScene; this draws the moving parts, squashing
 * each ball flat against whatever it hits. The loop runs only while the court is on screen.
 */
export function HoopGame() {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const api = useRef<{ add: () => void; remove: () => void } | null>(null)
  const [score, setScore] = useState(0)
  const [count, setCount] = useState(START_BALLS)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    const scene = document.createElement('canvas')
    const sceneCtx = scene.getContext('2d')
    if (!host || !canvas || !ctx || !sceneCtx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const font = getComputedStyle(host).fontFamily
    const sprite = new window.Image()
    sprite.src = '/icons/sport-basketball.webp'

    let court = layoutCourt(host.clientWidth, host.clientHeight)
    let dpr = 1
    const balls: Ball[] = []
    const trails = new Map<Ball, { x: number; y: number }[]>()
    let fx: Fx[] = []
    let floaters: Floater[] = []
    let shake = 0
    let flash = 0
    let boardFlash = 0
    const rim = { dip: 0, v: 0 }
    const net = { sway: 0, swayV: 0, drop: 0, dropV: 0 }
    let streak = 0
    let lastBasket = -1e9

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      court = layoutCourt(host.clientWidth, host.clientHeight)
      canvas.width = scene.width = court.w * dpr
      canvas.height = scene.height = court.h * dpr
      sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintScene(sceneCtx, court, font)
      for (const b of balls) {
        b.r = court.r
        b.x = clamp(b.x, b.r, court.w - b.r)
        b.y = Math.min(b.y, court.ground - b.r)
      }
    }
    resize()
    for (let i = 0; i < START_BALLS; i++) balls.push(newBall(court, 70 + i * (2 * court.r + 16), court.ground - court.r))
    // The ad board's lettering needs the site font; paint again once it is ready.
    void document.fonts.ready.then(() => paintScene(sceneCtx, court, font))

    // ---- effects
    const puff = (k: Fx['k'], x: number, y: number, n: number, o: { speed: number; life: number; size: number; dir?: number; spread?: number; colors: string[] }) => {
      if (reduced) return
      for (let i = 0; i < n; i++) {
        const a = (o.dir ?? -Math.PI / 2) + ((Math.random() - 0.5) * (o.spread ?? Math.PI * 2))
        const sp = o.speed * (0.4 + Math.random() * 0.8)
        fx.push({ k, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: o.life * (0.7 + Math.random() * 0.6), s: o.size * (0.6 + Math.random() * 0.8), c: o.colors[i % o.colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 })
      }
    }
    const mid = () => (court.hoop.x1 + court.hoop.x2) / 2
    const scored = () => {
      const { hoop } = court
      const now = performance.now()
      streak = now - lastBasket < 7000 ? streak + 1 : 1
      lastBasket = now
      setScore((n) => n + 1)
      flash = 1
      net.swayV += (Math.random() - 0.5) * 14
      net.dropV += 5
      floaters.push({ x: mid(), y: hoop.y - 30, text: '+1', color: '#ffd27f', size: 32, t: 0 })
      if (streak > 1) floaters.push({ x: mid(), y: hoop.y - 66, text: `Seriya ×${streak}`, color: '#ffffff', size: 18, t: 0 })
      puff('conf', mid(), hoop.y, 24 + 12 * Math.min(streak - 1, 3), { speed: 600, life: 1.5, size: 9, spread: 2.2, colors: CONFETTI })
      if (!reduced) shake = Math.max(shake, 0.5)
    }
    const onHit = (hit: Hit) => {
      if (hit.kind === 'basket') return scored()
      const k = Math.min(1, hit.speed / 1500)
      const dir = Math.atan2(hit.ny, hit.nx)
      if (hit.kind === 'rim') rim.v += 40 + 140 * k
      if (hit.kind === 'board') boardFlash = 1
      if (hit.kind === 'floor') {
        puff('dust', hit.x, court.ground, 2 + Math.round(k * 7), { speed: 70 + 220 * k, life: 0.55, size: 3 + 4 * k, dir: -Math.PI / 2, spread: 2.6, colors: ['#f5e6c8', '#ffffff'] })
        if (hit.speed > 420) puff('ring', hit.x, court.ground + 2, 1, { speed: 0, life: 0.45, size: 26 + 50 * k, colors: ['#ffffff'] })
        if (hit.speed > 1000 && !reduced) shake = Math.min(1, shake + k * 0.35)
      } else if (hit.kind === 'rim' || hit.kind === 'board') {
        puff('spark', hit.x, hit.y, 7, { speed: 260 + 300 * k, life: 0.4, size: 2, dir, spread: 1.6, colors: ['#ffd27f', '#ffffff', '#f26b1d'] })
      } else if (hit.kind === 'ball') {
        puff('spark', hit.x, hit.y, 4, { speed: 200 + 200 * k, life: 0.3, size: 2, dir, spread: 2.4, colors: ['#ffffff'] })
      } else {
        puff('dust', hit.x, hit.y, 3, { speed: 90, life: 0.4, size: 3, dir, spread: 2, colors: ['#f5e6c8'] })
      }
    }

    api.current = {
      add: () => {
        if (balls.length >= MAX_BALLS) return
        const b = newBall(court, court.r * 2 + Math.random() * court.w * 0.45, court.r + 6, (Math.random() - 0.5) * 500, 0)
        b.w = (Math.random() - 0.5) * 10
        balls.push(b)
        puff('spark', b.x, b.y, 8, { speed: 220, life: 0.35, size: 2, colors: ['#ffffff', '#ffd27f'] })
        setCount(balls.length)
      },
      remove: () => {
        if (balls.length <= 1) return
        let i = balls.length - 1
        while (i > 0 && balls[i].held) i--
        const [b] = balls.splice(i, 1)
        trails.delete(b)
        puff('spark', b.x, b.y, 12, { speed: 300, life: 0.4, size: 2, colors: ['#ffffff', '#ffd27f', '#f26b1d'] })
        puff('dust', b.x, b.y, 6, { speed: 120, life: 0.5, size: 6, colors: ['#ffffff'] })
        setCount(balls.length)
      },
    }

    // ---- drawing
    const spring = (o: { v: number; x: number }, dt: number, k: number, c: number) => {
      o.v += (-k * o.x - c * o.v) * dt
      o.x += o.v * dt
    }
    const drawBall = (b: Ball) => {
      const grow = easeOutBack(Math.min(1, b.age / 0.35))
      // A squashed ball keeps its flat side on what it hit, instead of sinking into it.
      const press = Math.max(0, b.sq) * b.r
      const cx = b.x - b.nx * press
      const cy = b.y - b.ny * press
      const speed = Math.hypot(b.vx, b.vy)
      const air = !b.held && b.y < court.ground - b.r - 4
      const stretch = air && Math.abs(b.sq) < 0.05 ? Math.min(0.15, speed / 11000) : 0
      ctx.save()
      ctx.translate(cx, cy)
      if (stretch) {
        const heading = Math.atan2(b.vy, b.vx)
        ctx.rotate(heading)
        ctx.scale(1 + stretch, 1 - stretch * 0.6)
        ctx.rotate(-heading)
      }
      const axis = Math.atan2(b.ny, b.nx)
      ctx.rotate(axis)
      ctx.scale(1 - b.sq, 1 + 0.7 * b.sq)
      ctx.rotate(-axis + b.a)
      const size = b.r * grow * (b.held ? 1.08 : 1)
      if (sprite.complete && sprite.naturalWidth) ctx.drawImage(sprite, -size, -size, size * 2, size * 2)
      else {
        ctx.fillStyle = '#f07c2a'
        ctx.beginPath()
        ctx.arc(0, 0, size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    const drawNet = () => {
      const { x1, x2, y, netH } = court.hoop
      const bottom = y + netH * (1 + clamp(net.drop, 0, 0.6) * 0.5)
      const sway = net.sway * 12
      const at = (i: number, f: number) => {
        const top = x1 + 4 + ((x2 - x1 - 8) * i) / 5
        const low = top + ((x1 + x2) / 2 - top) * 0.38 + sway
        return [top + (low - top) * f, y + (bottom - y) * f] as const
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.88)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      for (let i = 0; i < 5; i++) {
        for (let l = 0; l < 3; l++) {
          const [ax, ay] = at(i, l / 3)
          const [bx, by] = at(i + 1, (l + 1) / 3)
          const [cx, cy] = at(i + 1, l / 3)
          const [dx, dy] = at(i, (l + 1) / 3)
          ctx.moveTo(ax, ay)
          ctx.lineTo(bx, by)
          ctx.moveTo(cx, cy)
          ctx.lineTo(dx, dy)
        }
      }
      ctx.stroke()
    }
    const drawAim = (drag: Ball, trail: { x: number; y: number; t: number }[]) => {
      if (trail.length < 2) return
      const v = releaseVelocity(trail)
      if (Math.hypot(v.vx, v.vy) < 220) return
      const { hoop, ground } = court
      let through = false
      let prevY = drag.y
      for (let i = 1; i <= 18; i++) {
        const t = i * 0.07
        const x = drag.x + v.vx * t
        const y = drag.y + v.vy * t + 0.5 * GRAVITY * t * t
        if (y > ground - drag.r || x < 0 || x > court.w) break
        if (prevY < hoop.y && y >= hoop.y && x > hoop.x1 && x < hoop.x2) through = true
        prevY = y
        ctx.globalAlpha = 0.85 * (1 - i / 20)
        ctx.fillStyle = through ? '#ffd27f' : '#ffffff'
        ctx.beginPath()
        ctx.arc(x, y, 3.4 - i * 0.07, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const render = (dt: number) => {
      const { hoop, ground, w } = court
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, court.h)
      ctx.save()
      if (shake > 0.01) ctx.translate((Math.random() - 0.5) * shake * 8, (Math.random() - 0.5) * shake * 5)
      ctx.drawImage(scene, 0, 0, w, court.h)
      if (boardFlash > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${boardFlash * 0.7})`
        ctx.fillRect(hoop.boardX, hoop.boardTop, 10, hoop.boardBottom - hoop.boardTop)
      }
      if (flash > 0.01) {
        const g = ctx.createRadialGradient(mid(), hoop.y, 0, mid(), hoop.y, 130)
        g.addColorStop(0, `rgba(255,200,100,${flash * 0.55})`)
        g.addColorStop(1, 'rgba(255,200,100,0)')
        ctx.fillStyle = g
        ctx.fillRect(mid() - 130, hoop.y - 130, 260, 260)
      }
      // Shadows on the floor: smaller and fainter the higher the ball is, wider when it is squashed flat on it.
      for (const b of balls) {
        const height = clamp((ground - b.r - b.y) / (court.h * 0.7), 0, 1)
        ctx.fillStyle = `rgba(40,15,0,${0.36 * (1 - 0.7 * height)})`
        ctx.beginPath()
        ctx.ellipse(b.x, ground + 3, b.r * (1 - 0.45 * height) * (1 + Math.max(0, b.sq) * 0.5), b.r * 0.24 * (1 - 0.4 * height), 0, 0, Math.PI * 2)
        ctx.fill()
      }
      if (!reduced) {
        for (const b of balls) {
          const trail = trails.get(b) ?? []
          for (const [i, p] of trail.entries()) {
            ctx.fillStyle = `rgba(255,190,110,${(i / trail.length) * 0.22})`
            ctx.beginPath()
            ctx.arc(p.x, p.y, b.r * (0.5 + (0.45 * i) / trail.length), 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      if (drag) drawAim(drag, trail)
      for (const b of [...balls].sort((a, c) => Number(a.held) - Number(c.held))) {
        if (b.held) {
          const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.8, b.x, b.y, b.r * 1.9)
          g.addColorStop(0, 'rgba(255,210,127,0.55)')
          g.addColorStop(1, 'rgba(255,210,127,0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(b.x, b.y, b.r * 1.9, 0, Math.PI * 2)
          ctx.fill()
        }
        drawBall(b)
      }
      drawNet()
      ctx.lineCap = 'round'
      ctx.lineWidth = 5
      ctx.strokeStyle = '#f26b1d'
      if (flash > 0.01) [ctx.shadowColor, ctx.shadowBlur] = ['rgba(255,190,90,0.9)', 22 * flash]
      ctx.beginPath()
      ctx.moveTo(hoop.x1, hoop.y + rim.dip)
      ctx.lineTo(hoop.x2 + 3, hoop.y + rim.dip)
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.fillStyle = '#ff8a3d'
      ctx.beginPath()
      ctx.arc(hoop.x1, hoop.y + rim.dip, 4.5, 0, Math.PI * 2)
      ctx.fill()
      for (const f of fx) {
        const p = f.t / f.life
        ctx.globalAlpha = 1 - p
        if (f.k === 'dust') {
          ctx.fillStyle = f.c
          ctx.globalAlpha = (1 - p) * 0.55
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.s * (1 + p * 1.6), 0, Math.PI * 2)
          ctx.fill()
        } else if (f.k === 'spark') {
          ctx.strokeStyle = f.c
          ctx.lineWidth = f.s
          ctx.beginPath()
          ctx.moveTo(f.x, f.y)
          ctx.lineTo(f.x - f.vx * 0.035, f.y - f.vy * 0.035)
          ctx.stroke()
        } else if (f.k === 'conf') {
          ctx.save()
          ctx.translate(f.x, f.y)
          ctx.rotate(f.rot)
          ctx.fillStyle = f.c
          ctx.fillRect(-f.s / 2, -f.s / 4, f.s, f.s / 2)
          ctx.restore()
        } else {
          ctx.strokeStyle = f.c
          ctx.lineWidth = 2.5 * (1 - p)
          const r = f.s * (1 - (1 - p) ** 3)
          ctx.beginPath()
          ctx.ellipse(f.x, f.y, r, r * 0.3, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      for (const f of floaters) {
        const p = f.t / 1.1
        const scale = p < 0.15 ? 0.4 + 0.6 * easeOutBack(p / 0.15) : 1
        ctx.globalAlpha = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1
        ctx.font = `700 ${f.size * scale}px ${font}`
        ctx.lineWidth = 5
        ctx.strokeStyle = '#150e57'
        ctx.strokeText(f.text, f.x, f.y - 44 * (1 - (1 - p) ** 3))
        ctx.fillStyle = f.color
        ctx.fillText(f.text, f.x, f.y - 44 * (1 - (1 - p) ** 3))
      }
      ctx.globalAlpha = 1
      ctx.restore()

      // ---- things that change with time
      for (const f of fx) {
        f.t += dt
        f.x += f.vx * dt
        f.y += f.vy * dt
        if (f.k === 'spark') f.vy += 900 * dt
        if (f.k === 'conf') [f.vy, f.vx, f.rot] = [f.vy + 1100 * dt, f.vx * Math.exp(-1.2 * dt), f.rot + f.vr * dt]
        if (f.k === 'dust') [f.vx, f.vy] = [f.vx * Math.exp(-3 * dt), f.vy * Math.exp(-3 * dt)]
      }
      fx = fx.filter((f) => f.t < f.life)
      for (const f of floaters) f.t += dt
      floaters = floaters.filter((f) => f.t < 1.1)
      shake *= Math.exp(-9 * dt)
      flash = Math.max(0, flash - dt * 1.6)
      boardFlash = Math.max(0, boardFlash - dt * 4)
      const dip = { v: rim.v, x: rim.dip }
      spring(dip, dt, 900, 22)
      ;[rim.v, rim.dip] = [dip.v, clamp(dip.x, 0, 7)]
      const sway = { v: net.swayV, x: net.sway }
      spring(sway, dt, 420, 7)
      ;[net.swayV, net.sway] = [sway.v, sway.x]
      const drop = { v: net.dropV, x: net.drop }
      spring(drop, dt, 420, 8)
      ;[net.dropV, net.drop] = [drop.v, drop.x]
      for (const b of balls) {
        if (b.x > hoop.x1 && b.x < hoop.x2 && b.y > hoop.y && b.y < hoop.y + hoop.netH) {
          net.swayV += b.vx * dt * 0.06
          net.dropV += b.vy * dt * 0.02
        }
        const trail = trails.get(b) ?? []
        if (!reduced && Math.hypot(b.vx, b.vy) > 650) trail.push({ x: b.x, y: b.y })
        else trail.shift()
        if (trail.length > 8) trail.shift()
        trails.set(b, trail)
      }
    }

    // ---- loop
    let drag: Ball | null = null
    let trail: { x: number; y: number; t: number }[] = []
    let frame = 0
    let last = 0
    let spare = 0
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
      last = now
      // Fixed physics steps, whatever the screen's refresh rate.
      spare += dt
      while (spare >= TICK) {
        stepCourt(court, balls, TICK, onHit)
        spare -= TICK
      }
      render(dt)
      frame = requestAnimationFrame(loop)
    }
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      last = 0
      if (entry.isIntersecting) frame = requestAnimationFrame(loop)
    })
    visibility.observe(host)
    const sizes = new ResizeObserver(resize)
    sizes.observe(host)

    // ---- pointer
    const local = (event: PointerEvent) => {
      const r = host.getBoundingClientRect()
      return { x: event.clientX - r.left, y: event.clientY - r.top, t: performance.now() }
    }
    const onDown = (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest('button')) return
      const p = local(event)
      let near = court.r + 14
      for (const b of balls) {
        const d = Math.hypot(b.x - p.x, b.y - p.y)
        if (d < near) [drag, near] = [b, d]
      }
      if (!drag) return
      drag.held = true
      drag.tx = drag.x
      drag.ty = drag.y
      host.setPointerCapture(event.pointerId)
      trail = [p]
      event.preventDefault()
    }
    const onMove = (event: PointerEvent) => {
      if (!drag) return
      const p = local(event)
      drag.tx = clamp(p.x, drag.r, court.w - drag.r)
      drag.ty = clamp(p.y, drag.r, court.ground - drag.r)
      trail = [...trail.filter((q) => p.t - q.t < 150).slice(-7), p]
    }
    const release = (throwIt: boolean) => {
      if (!drag) return
      const v = throwIt ? releaseVelocity(trail) : { vx: 0, vy: 0 }
      drag.held = false
      ;[drag.vx, drag.vy] = [v.vx, v.vy]
      drag.w = clamp((v.vx / drag.r) * 0.12, -9, 9)
      drag = null
      trail = []
    }
    const onUp = () => release(true)
    const onCancel = () => release(false)
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onCancel)
    return () => {
      api.current = null
      cancelAnimationFrame(frame)
      visibility.disconnect()
      sizes.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onCancel)
    }
  }, [])

  return (
    <div className={styles.court} ref={hostRef}>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <p className={styles.score} aria-live="polite">
        Səbət: <span key={score} className={styles.pop}>{score}</span>
      </p>
      <div className={styles.balls} role="group" aria-label="Topların sayı">
        <button type="button" className={styles.step} aria-label="Top çıxar" disabled={count <= 1} onClick={() => api.current?.remove()}>
          −
        </button>
        <output className={styles.count} aria-live="polite">
          {count} top
        </output>
        <button type="button" className={styles.step} aria-label="Top əlavə et" disabled={count >= MAX_BALLS} onClick={() => api.current?.add()}>
          +
        </button>
      </div>
      {score === 0 && <p className={styles.hint}>Topu tut və səbətə at</p>}
    </div>
  )
}
