'use client'

import { useEffect, useRef } from 'react'

const GAP = 22
const REACH = 110
const PUSH = 16

/** How far a dot at distance `d` from the pointer is pushed, from 1 at the pointer to 0 at REACH. */
export function pushStrength(d: number) {
  return d < REACH ? (1 - d / REACH) ** 2 : 0
}

/**
 * A calm field of dots behind a dark band that bulges away from the mouse and warms from white to
 * amber near it. It draws only while the pointer moves over the band (and a frame after it leaves),
 * so an idle page costs nothing. Static for touch and reduced motion.
 */
export function DotField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !host || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let px = -1e4
    let py = -1e4
    let frame = 0

    const draw = () => {
      frame = 0
      ctx.clearRect(0, 0, width, height)
      for (let x = GAP / 2; x < width; x += GAP) {
        for (let y = GAP / 2; y < height; y += GAP) {
          const dx = x - px
          const dy = y - py
          const d = Math.hypot(dx, dy)
          const k = pushStrength(d)
          const ox = d ? (dx / d) * k * PUSH : 0
          const oy = d ? (dy / d) * k * PUSH : 0
          ctx.fillStyle = k > 0.02 ? `rgba(240, 180, 88, ${0.35 + k * 0.65})` : 'rgba(255, 255, 255, 0.16)'
          ctx.beginPath()
          ctx.arc(x + ox, y + oy, 1.4 + k * 2.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = host.clientWidth
      height = host.clientHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      schedule()
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || reduced.matches) return
      const r = host.getBoundingClientRect()
      px = event.clientX - r.left
      py = event.clientY - r.top
      schedule()
    }
    const onLeave = () => {
      px = py = -1e4
      schedule()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    host.addEventListener('pointermove', onMove, { passive: true })
    host.addEventListener('pointerleave', onLeave)
    return () => {
      observer.disconnect()
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(frame)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
}
