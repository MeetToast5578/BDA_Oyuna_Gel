'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** Cruising speed in px/s (leftward); under the mouse it slows to a crawl instead of stopping. */
const CRUISE = -42
const HOVER_FACTOR = 0.2
/** How quickly the speed settles back to cruising after a throw, per second. */
const SETTLE = 2.2
/** A press that moves less than this is a click on a game, not a drag. */
const DRAG_THRESHOLD = 5

/** Keeps the offset within one copy's width, so the doubled strip loops without a jump. */
export function wrapOffset(x: number, copyWidth: number) {
  if (copyWidth <= 0) return 0
  const r = x % copyWidth
  return r > 0 ? r - copyWidth : r
}

/** Eases a speed toward its target, frame-rate independent: a throw glides back to cruising. */
export function approach(speed: number, target: number, seconds: number) {
  return target + (speed - target) * Math.exp(-SETTLE * seconds)
}

/**
 * An endless strip that drifts on its own and can be dragged (mouse, pen or finger) or swiped
 * sideways on a trackpad. A throw carries on and settles back to the cruising speed. The vertical
 * wheel is left to the page. `children` holds two identical copies side by side.
 */
export function TickerTrack({ children, className }: { children: ReactNode; className?: string }) {
  const bandRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const band = bandRef.current
    const track = trackRef.current
    if (!band || !track) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')

    let x = 0
    let speed = reduced.matches ? 0 : CRUISE
    let focused = false
    let visible = true
    let frame = 0
    let last = 0
    let copyWidth = track.scrollWidth / 2
    const sizes = new ResizeObserver(() => {
      copyWidth = track.scrollWidth / 2
    })
    sizes.observe(track)

    // Dragging: the strip follows the pointer once it has moved past the threshold.
    let press: { id: number; startX: number; startOffset: number; dragged: boolean; samples: Array<{ x: number; t: number }> } | null = null

    const paint = () => {
      x = wrapOffset(x, copyWidth)
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
    }
    const tick = (now: number) => {
      // Capped so a long pause (a background tab) does not make it leap.
      const seconds = Math.min(0.1, (now - (last || now)) / 1000)
      last = now
      if (!press?.dragged) {
        // Asked each frame rather than tracked with enter/leave, which a drag's pointer capture confuses.
        const hovered = fine.matches && band.matches(':hover')
        const target = reduced.matches || focused ? 0 : hovered ? CRUISE * HOVER_FACTOR : CRUISE
        speed = approach(speed, target, seconds)
        x += speed * seconds
      }
      paint()
      frame = visible ? requestAnimationFrame(tick) : 0
    }
    const start = () => {
      if (frame) return
      last = 0
      frame = requestAnimationFrame(tick)
    }

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      press = { id: event.pointerId, startX: event.clientX, startOffset: x, dragged: false, samples: [{ x: event.clientX, t: event.timeStamp }] }
    }
    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return
      const dx = event.clientX - press.startX
      if (!press.dragged) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return
        press.dragged = true
        band.setPointerCapture(event.pointerId)
        band.dataset.dragging = ''
      }
      x = press.startOffset + dx
      press.samples = [...press.samples.filter((s) => event.timeStamp - s.t < 100), { x: event.clientX, t: event.timeStamp }]
      paint()
    }
    const onUp = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return
      if (press.dragged) {
        // The throw: the pointer's speed over its last 100 ms carries on and then settles.
        const first = press.samples[0]
        const lastSample = press.samples[press.samples.length - 1]
        const dt = (lastSample.t - first.t) / 1000
        speed = dt > 0 ? Math.max(-3000, Math.min(3000, (lastSample.x - first.x) / dt)) : 0
        delete band.dataset.dragging
        // The click that ends a drag must not open the game under the pointer.
        const swallow = (click: MouseEvent) => click.preventDefault()
        band.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => band.removeEventListener('click', swallow, { capture: true }), 0)
      }
      press = null
    }
    // A sideways trackpad swipe moves the strip; a vertical wheel is left to the page.
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      // Moves with the fingers; the drift carries on at whatever speed it had, so nothing snaps.
      x -= event.deltaX
      paint()
    }
    // Only keyboard focus holds the strip still; a mouse click focuses the link too.
    const onFocusIn = (event: FocusEvent) => {
      focused = (event.target as Element).matches(':focus-visible')
    }
    const onFocusOut = (event: FocusEvent) => {
      focused = band.contains(event.relatedTarget as Node | null)
    }
    // Links and their images would otherwise start a native drag-and-drop.
    const onDragStart = (event: DragEvent) => event.preventDefault()

    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) start()
    })
    onScreen.observe(band)

    band.addEventListener('pointerdown', onDown)
    band.addEventListener('pointermove', onMove)
    band.addEventListener('pointerup', onUp)
    band.addEventListener('pointercancel', onUp)
    band.addEventListener('wheel', onWheel, { passive: false })
    band.addEventListener('focusin', onFocusIn)
    band.addEventListener('focusout', onFocusOut)
    band.addEventListener('dragstart', onDragStart)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      onScreen.disconnect()
      band.removeEventListener('pointerdown', onDown)
      band.removeEventListener('pointermove', onMove)
      band.removeEventListener('pointerup', onUp)
      band.removeEventListener('pointercancel', onUp)
      band.removeEventListener('wheel', onWheel)
      band.removeEventListener('focusin', onFocusIn)
      band.removeEventListener('focusout', onFocusOut)
      band.removeEventListener('dragstart', onDragStart)
    }
  }, [])

  return (
    <div ref={bandRef} className={className}>
      <div ref={trackRef} style={{ display: 'flex', width: 'max-content', willChange: 'transform' }}>
        {children}
      </div>
    </div>
  )
}
