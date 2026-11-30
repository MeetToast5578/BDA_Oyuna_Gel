'use client'

import { useEffect } from 'react'

/*
 * Site-wide pointer and scroll effects, wired once by event delegation, so any server component can
 * opt in with a data attribute instead of becoming a client component:
 *
 * - `data-spotlight`  a light follows the pointer along the element's edge (CSS in globals.css)
 * - `data-magnetic`   the element leans toward the pointer while it is over it
 * - `data-tilt`       the element tilts in 3D toward the pointer, with a glare (--gx/--gy)
 * - `data-parallax`   children with `data-depth="20"` drift away from the pointer by that many px
 * - `.fx-press`       (every buttonClass button) a ripple from the press point, and --fx/--fy for
 *                     the fill that pours in from where the pointer entered
 * - `data-words`      spans with class `w` light up one by one as the element scrolls past
 * - `data-marquee`    its `data-marquee-track` animation speeds up and leans with scroll speed
 * - `data-autohide`   gets `data-hidden` while the page scrolls down (the header bar)
 *
 * Hover-only effects run for a fine pointer (mouse, trackpad); everything that moves stays off when
 * the visitor asks for reduced motion. Only transform-type properties and CSS variables change.
 */

type Lerp = { el: HTMLElement; x: number; y: number; tx: number; ty: number }

/** Near the top the bar always shows; below it, small jitters change nothing. */
const AUTOHIDE_FROM = 160
const AUTOHIDE_JITTER = 6

/**
 * Whether a `data-autohide` bar should be hidden after a scroll to `y` that moved by `dy`: hidden
 * while scrolling down past the top, shown again on any real scroll up.
 */
export function nextHidden(hidden: boolean, y: number, dy: number) {
  if (y < AUTOHIDE_FROM) return false
  if (dy > AUTOHIDE_JITTER) return true
  if (dy < -AUTOHIDE_JITTER) return false
  return hidden
}

const MAGNET_PULL = 0.3
const TILT_DEG = 9

export function MotionLayer() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const moving = () => !reduced.matches
    const hovering = () => fine.matches && !reduced.matches

    // Magnetic elements ease toward their target offset frame by frame, then settle back.
    const magnets = new Map<HTMLElement, Lerp>()
    let magnetFrame = 0
    const stepMagnets = () => {
      for (const m of magnets.values()) {
        m.x += (m.tx - m.x) * 0.2
        m.y += (m.ty - m.y) * 0.2
        m.el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`
        if (m.tx === 0 && m.ty === 0 && Math.abs(m.x) < 0.1 && Math.abs(m.y) < 0.1) {
          m.el.style.translate = ''
          magnets.delete(m.el)
        }
      }
      magnetFrame = magnets.size ? requestAnimationFrame(stepMagnets) : 0
    }
    const pullMagnet = (el: HTMLElement, tx: number, ty: number) => {
      const m = magnets.get(el) ?? { el, x: 0, y: 0, tx: 0, ty: 0 }
      m.tx = tx
      m.ty = ty
      magnets.set(el, m)
      if (!magnetFrame) magnetFrame = requestAnimationFrame(stepMagnets)
    }

    let tilted: HTMLElement | null = null
    const untilt = () => {
      if (!tilted) return
      tilted.style.rotate = ''
      delete tilted.dataset.tilting
      tilted = null
    }

    let parallax: HTMLElement | null = null
    const resetParallax = () => {
      parallax?.querySelectorAll<HTMLElement>('[data-depth]').forEach((child) => {
        child.style.translate = ''
      })
      parallax = null
    }

    let pressed: HTMLElement | null = null
    const setOrigin = (el: HTMLElement, event: PointerEvent) => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--fx', `${event.clientX - r.left}px`)
      el.style.setProperty('--fy', `${event.clientY - r.top}px`)
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !hovering()) return
      const target = event.target as Element | null
      if (!target?.closest) return

      const spot = target.closest<HTMLElement>('[data-spotlight]')
      if (spot) {
        const r = spot.getBoundingClientRect()
        spot.style.setProperty('--mx', `${event.clientX - r.left}px`)
        spot.style.setProperty('--my', `${event.clientY - r.top}px`)
      }

      const magnet = target.closest<HTMLElement>('[data-magnetic]')
      for (const el of magnets.keys()) if (el !== magnet) pullMagnet(el, 0, 0)
      if (magnet) {
        const r = magnet.getBoundingClientRect()
        pullMagnet(magnet, (event.clientX - (r.left + r.width / 2)) * MAGNET_PULL, (event.clientY - (r.top + r.height / 2)) * MAGNET_PULL)
      }

      const tilt = target.closest<HTMLElement>('[data-tilt]')
      if (tilt !== tilted) untilt()
      if (tilt) {
        const r = tilt.getBoundingClientRect()
        const nx = (event.clientX - r.left) / r.width - 0.5
        const ny = (event.clientY - r.top) / r.height - 0.5
        // One axis-angle rotation, so it composes with whatever `transform` the element already has.
        tilt.style.rotate = `${(-ny).toFixed(3)} ${nx.toFixed(3)} 0 ${(Math.hypot(nx, ny) * 2 * TILT_DEG).toFixed(2)}deg`
        tilt.style.setProperty('--gx', `${((nx + 0.5) * 100).toFixed(1)}%`)
        tilt.style.setProperty('--gy', `${((ny + 0.5) * 100).toFixed(1)}%`)
        tilt.dataset.tilting = ''
        tilted = tilt
      }

      const field = target.closest<HTMLElement>('[data-parallax]')
      if (field !== parallax) resetParallax()
      if (field) {
        parallax = field
        const r = field.getBoundingClientRect()
        const nx = (event.clientX - r.left) / r.width - 0.5
        const ny = (event.clientY - r.top) / r.height - 0.5
        field.querySelectorAll<HTMLElement>('[data-depth]').forEach((child) => {
          const depth = Number(child.dataset.depth) || 0
          child.style.translate = `${(-nx * depth).toFixed(1)}px ${(-ny * depth).toFixed(1)}px`
        })
      }
    }

    function onOver(event: PointerEvent) {
      const press = (event.target as Element | null)?.closest?.<HTMLElement>('.fx-press') ?? null
      if (press === pressed) return
      if (pressed) setOrigin(pressed, event)
      if (press) setOrigin(press, event)
      pressed = press
    }

    function onLeaveWindow() {
      for (const el of magnets.keys()) pullMagnet(el, 0, 0)
      untilt()
      resetParallax()
    }

    function onDown(event: PointerEvent) {
      const press = (event.target as Element | null)?.closest?.<HTMLElement>('.fx-press')
      if (!press || !moving() || press.matches(':disabled, [aria-disabled="true"]')) return
      const r = press.getBoundingClientRect()
      const size = Math.max(r.width, r.height) * 2.2
      const ripple = document.createElement('span')
      ripple.className = 'fx-ripple'
      ripple.setAttribute('aria-hidden', 'true')
      ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - r.left - size / 2}px;top:${event.clientY - r.top - size / 2}px`
      press.append(ripple)
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true })
    }

    // Scroll: words that light up, and marquees that react to scroll speed.
    let lastY = window.scrollY
    let velocity = 0
    let scrollFrame = 0
    let marqueeFrame = 0
    const paintWords = () => {
      scrollFrame = 0
      const vh = window.innerHeight
      document.querySelectorAll<HTMLElement>('[data-words]').forEach((block) => {
        const r = block.getBoundingClientRect()
        if (r.bottom < 0 || r.top > vh) return
        const progress = Math.max(0, Math.min(1, (vh * 0.92 - r.top) / (vh * 0.5)))
        if (moving()) block.classList.add('is-ready')
        const words = block.querySelectorAll('.w')
        const lit = moving() ? Math.round(progress * words.length) : words.length
        words.forEach((word, index) => word.classList.toggle('lit', index < lit))
      })
    }
    const stepMarquees = () => {
      velocity *= 0.9
      document.querySelectorAll<HTMLElement>('[data-marquee]').forEach((band) => {
        const track = band.querySelector<HTMLElement>('[data-marquee-track]')
        const animation = track?.getAnimations()[0]
        if (animation) animation.playbackRate = 1 + Math.min(Math.abs(velocity) * 0.22, 5)
        band.style.setProperty('--skew', `${Math.max(-8, Math.min(8, -velocity * 0.3)).toFixed(2)}deg`)
      })
      marqueeFrame = Math.abs(velocity) > 0.05 ? requestAnimationFrame(stepMarquees) : 0
    }
    function onScroll() {
      const y = window.scrollY
      if (moving()) velocity += y - lastY
      document.querySelectorAll<HTMLElement>('[data-autohide]').forEach((bar) => {
        const hide = nextHidden(bar.dataset.hidden !== undefined, y, y - lastY)
        if (hide) bar.dataset.hidden = ''
        else delete bar.dataset.hidden
      })
      lastY = y
      if (!scrollFrame) scrollFrame = requestAnimationFrame(paintWords)
      if (moving() && !marqueeFrame && document.querySelector('[data-marquee]')) marqueeFrame = requestAnimationFrame(stepMarquees)
    }

    // New pages bring new [data-words] blocks; paint them once when they arrive.
    const observer = new MutationObserver(() => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(paintWords)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    paintWords()

    document.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerover', onOver, { passive: true })
    document.addEventListener('pointerdown', onDown, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeaveWindow)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerdown', onDown)
      document.documentElement.removeEventListener('pointerleave', onLeaveWindow)
      window.removeEventListener('scroll', onScroll)
      observer.disconnect()
      cancelAnimationFrame(magnetFrame)
      cancelAnimationFrame(scrollFrame)
      cancelAnimationFrame(marqueeFrame)
    }
  }, [])

  return null
}
