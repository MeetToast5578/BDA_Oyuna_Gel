'use client'

import { useEffect, useRef } from 'react'

/** Grid size in px; the footer's background grid lines use the same step (Footer.module.css). */
export const CELL = 24
const LIFE_MS = 950
const HOLD_MS = 140
const COLORS = ['#e8a33d', '#22c55e', '#fb923c', '#c6e83a', '#ffffff', '#7b6cff']

/** The grid cells a pointer passes through between two points, so a fast swipe leaves no gaps. */
export function cellsAlong(from: { x: number; y: number } | null, to: { x: number; y: number }) {
  const out: Array<[number, number]> = []
  const seen = new Set<string>()
  const add = (x: number, y: number) => {
    const cell: [number, number] = [Math.floor(x / CELL), Math.floor(y / CELL)]
    const key = cell.join(',')
    if (!seen.has(key)) {
      seen.add(key)
      out.push(cell)
    }
  }
  if (!from) {
    add(to.x, to.y)
    return out
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (CELL / 2)))
  for (let i = 1; i <= steps; i++) add(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
  return out
}

/**
 * The footer's pixel trail: grid squares light up in the brand and sport colours behind the mouse
 * and fade out. One canvas behind the footer content; it only draws while squares are fading, and
 * stays off for touch, coarse pointers and reduced motion.
 */
export function PixelTrail() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const host = canvas?.parentElement
    if (!canvas || !host) return
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = host.clientWidth
      height = host.clientHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)

    const lit = new Map<string, { color: string; at: number }>()
    let last: { x: number; y: number } | null = null
    let frame = 0
    const light = (cx: number, cy: number, now: number) => {
      if (cx < 0 || cy < 0 || cx * CELL > width || cy * CELL > height) return
      lit.set(`${cx},${cy}`, { color: COLORS[Math.floor(Math.random() * COLORS.length)], at: now })
    }
    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height)
      for (const [key, cell] of lit) {
        const age = now - cell.at
        if (age > LIFE_MS) {
          lit.delete(key)
          continue
        }
        const [cx, cy] = key.split(',').map(Number)
        ctx.globalAlpha = age < HOLD_MS ? 0.9 : 0.9 * (1 - (age - HOLD_MS) / (LIFE_MS - HOLD_MS))
        ctx.fillStyle = cell.color
        ctx.fillRect(cx * CELL + 1, cy * CELL + 1, CELL - 1, CELL - 1)
      }
      ctx.globalAlpha = 1
      frame = lit.size ? requestAnimationFrame(draw) : 0
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !fine.matches || reduced.matches) return
      const r = host.getBoundingClientRect()
      const point = { x: event.clientX - r.left, y: event.clientY - r.top }
      const now = performance.now()
      for (const [cx, cy] of cellsAlong(last, point)) {
        light(cx, cy, now)
        // A neighbour now and then, so the trail looks scattered rather than a ruler-straight line.
        if (Math.random() < 0.45) light(cx + (Math.random() < 0.5 ? -1 : 1), cy + Math.floor(Math.random() * 3) - 1, now)
      }
      last = point
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const onLeave = () => {
      last = null
    }
    host.addEventListener('pointermove', onMove, { passive: true })
    host.addEventListener('pointerleave', onLeave)
    return () => {
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
}
