'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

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

type Ball = { sport: string; r: number; x: number; y: number; vx: number; vy: number; a: number; img: HTMLImageElement }

const GRAVITY = 0.5
const MAX_THROW = 28

/**
 * A small court: grab a ball (mouse or finger), throw it, and score through the hoop. Plain canvas
 * physics with walls, a backboard, the two ends of the rim and ball-to-ball bumps. The loop runs
 * only while the court is on screen.
 */
export function HoopGame() {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [score, setScore] = useState(0)
  const [plus, setPlus] = useState<{ id: number; x: number; y: number }[]>([])

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!host || !canvas || !ctx) return
    let w = 0
    let h = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = host.clientWidth
      h = host.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const balls: Ball[] = (
      [
        ['football', 24],
        ['basketball', 27],
        ['tennis', 17],
      ] as const
    ).map(([sport, r], i) => {
      const img = new window.Image()
      img.src = `/icons/sport-${sport}.webp`
      return { sport, r, x: 60 + i * 70, y: h - r - 4, vx: 0, vy: 0, a: 0, img }
    })
    const hoop = () => ({ x1: w - 124, x2: w - 66, y: Math.min(110, h * 0.35), board: w - 54 })

    let drag: Ball | null = null
    let trail: Array<{ x: number; y: number; t: number }> = []
    let frame = 0
    let running = false

    const step = () => {
      const H = hoop()
      const rimEnds = [
        { x: H.x1, y: H.y },
        { x: H.x2, y: H.y },
      ]
      for (const b of balls) {
        if (b === drag) continue
        const prevY = b.y
        b.vy += GRAVITY
        b.x += b.vx
        b.y += b.vy
        b.a += b.vx / b.r
        if (b.x < b.r) [b.x, b.vx] = [b.r, -b.vx * 0.7]
        if (b.x > w - b.r) [b.x, b.vx] = [w - b.r, -b.vx * 0.7]
        if (b.y < b.r) [b.y, b.vy] = [b.r, -b.vy * 0.6]
        if (b.y > h - b.r) {
          b.y = h - b.r
          b.vy *= -0.6
          b.vx *= 0.96
          if (Math.abs(b.vy) < 1.2) b.vy = 0
        }
        if (b.x + b.r > H.board && b.x < H.board + 8 && b.y > H.y - 56 && b.y < H.y + 36) [b.x, b.vx] = [H.board - b.r, -b.vx * 0.6]
        for (const p of rimEnds) {
          const dx = b.x - p.x
          const dy = b.y - p.y
          const d = Math.hypot(dx, dy)
          if (d > 0 && d < b.r + 3) {
            const nx = dx / d
            const ny = dy / d
            b.x = p.x + nx * (b.r + 3)
            b.y = p.y + ny * (b.r + 3)
            const dot = b.vx * nx + b.vy * ny
            if (dot < 0) {
              b.vx -= 1.6 * dot * nx
              b.vy -= 1.6 * dot * ny
            }
          }
        }
        // Through the hoop: crossing the rim's height going down, between its two ends.
        if (prevY < H.y && b.y >= H.y && b.vy > 0 && b.x > H.x1 + 4 && b.x < H.x2 - 4) {
          setScore((s) => s + 1)
          const id = performance.now()
          setPlus((list) => [...list, { id, x: H.x1 + 8, y: H.y - 44 }])
          setTimeout(() => setPlus((list) => list.filter((p) => p.id !== id)), 900)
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
          if (d > 0 && d < min) {
            const nx = dx / d
            const ny = dy / d
            const push = (min - d) / 2
            a.x -= nx * push
            a.y -= ny * push
            b.x += nx * push
            b.y += ny * push
            const along = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
            if (along < 0) {
              a.vx += along * 0.9 * nx
              a.vy += along * 0.9 * ny
              b.vx -= along * 0.9 * nx
              b.vy -= along * 0.9 * ny
            }
          }
        }
      }
    }

    const draw = () => {
      const H = hoop()
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = '#fff'
      ctx.strokeStyle = 'rgba(53, 37, 205, 0.35)'
      ctx.lineWidth = 2
      ctx.fillRect(H.board, H.y - 56, 8, 92)
      ctx.strokeRect(H.board, H.y - 56, 8, 92)
      ctx.strokeStyle = 'rgba(27, 19, 103, 0.35)'
      ctx.lineWidth = 1.2
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath()
        ctx.moveTo(H.x1 + ((H.x2 - H.x1) * i) / 4, H.y)
        ctx.lineTo(H.x1 + 10 + ((H.x2 - H.x1 - 20) * i) / 4, H.y + 34)
        ctx.stroke()
      }
      ctx.strokeStyle = '#c2410c'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(H.x1, H.y)
      ctx.lineTo(H.board, H.y)
      ctx.stroke()
      for (const b of balls) {
        ctx.save()
        ctx.translate(b.x, b.y)
        ctx.rotate(b.a)
        if (b.img.complete) ctx.drawImage(b.img, -b.r, -b.r, b.r * 2, b.r * 2)
        ctx.restore()
      }
    }

    const loop = () => {
      step()
      draw()
      frame = requestAnimationFrame(loop)
    }
    const visibility = new IntersectionObserver(([entry]) => {
      running = entry.isIntersecting
      cancelAnimationFrame(frame)
      if (running) frame = requestAnimationFrame(loop)
    })
    visibility.observe(host)
    const sizes = new ResizeObserver(resize)
    sizes.observe(host)

    const local = (event: PointerEvent) => {
      const r = host.getBoundingClientRect()
      return { x: event.clientX - r.left, y: event.clientY - r.top, t: performance.now() }
    }
    const onDown = (event: PointerEvent) => {
      const p = local(event)
      drag = balls.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r + 12) ?? null
      if (!drag) return
      host.setPointerCapture(event.pointerId)
      trail = [p]
      event.preventDefault()
    }
    const onMove = (event: PointerEvent) => {
      if (!drag) return
      const p = local(event)
      drag.x = Math.max(drag.r, Math.min(w - drag.r, p.x))
      drag.y = Math.max(drag.r, Math.min(h - drag.r, p.y))
      trail = [...trail.slice(-5), p]
    }
    const onUp = () => {
      if (!drag) return
      const first = trail[0]
      const last = trail[trail.length - 1]
      const dt = Math.max(16, last.t - first.t)
      const clamp = (v: number) => Math.max(-MAX_THROW, Math.min(MAX_THROW, v))
      drag.vx = clamp(((last.x - first.x) / dt) * 16)
      drag.vy = clamp(((last.y - first.y) / dt) * 16)
      drag = null
    }
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    return () => {
      cancelAnimationFrame(frame)
      visibility.disconnect()
      sizes.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
    }
  }, [])

  return (
    <div className={styles.court} ref={hostRef}>
      {/* Court markings that draw themselves when the page opens. */}
      <svg className={styles.lines} viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <rect pathLength={1} style={{ '--d': 0 } as CSSProperties} x="3" y="3" width="594" height="294" rx="6" />
        <path pathLength={1} style={{ '--d': 1 } as CSSProperties} d="M600 70 H470 V230 H600" />
        <path pathLength={1} style={{ '--d': 2 } as CSSProperties} d="M470 110 A40 40 0 0 0 470 190" />
        <path pathLength={1} style={{ '--d': 3 } as CSSProperties} d="M600 20 A220 220 0 0 0 600 280" />
      </svg>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <p className={styles.score} aria-live="polite">
        Səbət: {score}
      </p>
      <p className={styles.hint}>Topu tut və at</p>
      {plus.map((p) => (
        <span key={p.id} className={styles.plus} style={{ left: p.x, top: p.y }} aria-hidden="true">
          +2
        </span>
      ))}
    </div>
  )
}
