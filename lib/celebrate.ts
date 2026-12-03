/*
 * Browser-only celebration effects for the moment a player joins a game: confetti in the brand and
 * sport colours with the 3D balls among it, and the player's avatar flying into the players list.
 * Both draw on top of the page in a throwaway element, clean up after themselves, and do nothing
 * when the visitor asks for reduced motion.
 */

const COLORS = ['#3525cd', '#7b6cff', '#e8a33d', '#22c55e', '#fb923c', '#c6e83a']
const BALLS = ['football', 'basketball', 'tennis']
const GRAVITY = 0.32

type Particle = { x: number; y: number; vx: number; vy: number; a: number; va: number; size: number; color?: string; img?: HTMLImageElement }

export function prefersReducedMotion() {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The starting particles for a burst from (x, y): mostly paper, plus a few balls led by `sport`. */
export function burstParticles(x: number, y: number, sport: string, random = Math.random, count = 90): Omit<Particle, 'img'>[] {
  const paper = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (random() - 0.5) * 2.4
    const speed = 6 + random() * 8
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, a: random() * 6, va: (random() - 0.5) * 0.4, size: 7 + random() * 6, color: COLORS[i % COLORS.length] }
  })
  const balls = [sport, ...BALLS.filter((b) => b !== sport), sport].map((_, i) => ({
    x,
    y,
    vx: (i - 1.5) * 3.4,
    vy: -11 - random() * 3,
    a: 0,
    va: (i - 1.5) * 0.1,
    size: i === 0 || i === 3 ? 34 : 28,
  }))
  return [...paper, ...balls]
}

/** Confetti from a point on screen (viewport coordinates). */
export function confettiBurst(x: number, y: number, sport: string) {
  if (prefersReducedMotion()) return
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1000'
  document.body.append(canvas)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas.remove()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const ballOrder = [sport, ...BALLS.filter((b) => b !== sport), sport]
  const images = ballOrder.map((name) => {
    const img = new Image()
    img.src = `/icons/sport-${BALLS.includes(name) ? name : 'football'}.webp`
    return img
  })
  const paperCount = 90
  let parts: Particle[] = burstParticles(x, y, sport).map((p, i) => (i >= paperCount ? { ...p, img: images[i - paperCount] } : p))

  const frame = () => {
    ctx.clearRect(0, 0, w, h)
    parts = parts.filter((p) => p.y < h + 60)
    for (const p of parts) {
      p.vy += GRAVITY
      p.vx *= 0.99
      p.x += p.vx
      p.y += p.vy
      p.a += p.va
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.a)
      if (p.img) {
        if (p.img.complete) ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size)
      } else {
        ctx.fillStyle = p.color ?? COLORS[0]
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      }
      ctx.restore()
    }
    if (parts.length) requestAnimationFrame(frame)
    else canvas.remove()
  }
  requestAnimationFrame(frame)
}

/** "RƏ" from "Rəşad Əliyev": the first letters of the first two words. */
export function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toLocaleUpperCase('az')
}

/** The first of `targets` wholly on screen; a flight to an element at or past the edge would just vanish. */
export function firstVisible(targets: Array<Element | null>, viewportHeight: number) {
  return targets.find((el): el is Element => {
    if (!el) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.top >= 0 && r.bottom <= viewportHeight
  })
}

/**
 * The player's avatar jumps in an arc from `from` to the first visible target (the players list,
 * else the profile chip in the header), then fades as the refreshed page shows the real one.
 * Resolves when it lands.
 */
export function flyAvatar(from: DOMRect, targets: Array<Element | null>, initials: string) {
  const target = prefersReducedMotion() ? undefined : firstVisible(targets, window.innerHeight)
  if (!target) return Promise.resolve()
  const to = target.getBoundingClientRect()
  const size = 36
  const x0 = from.left + from.width / 2 - size / 2
  const y0 = from.top + from.height / 2 - size / 2
  const x1 = to.left + Math.min(to.width, 220) / 2 + (to.width > 220 ? 110 : 0) - size / 2
  const y1 = to.top + to.height / 2 - size / 2
  const dot = document.createElement('span')
  dot.setAttribute('aria-hidden', 'true')
  dot.textContent = initials
  dot.style.cssText = `position:fixed;left:0;top:0;z-index:1001;width:${size}px;height:${size}px;display:grid;place-items:center;border-radius:50%;border:2px solid #fff;background:#e8a33d;color:#5c3a0e;font:600 12px var(--font-body),sans-serif;box-shadow:0 10px 22px -8px rgba(232,163,61,.9);pointer-events:none`
  document.body.append(dot)
  // Driven frame by frame rather than with element.animate(): the page refresh right after joining
  // runs a view transition, and React finishes every running Web Animation when one starts.
  const DURATION = 950
  const peakX = (x0 + x1) / 2
  const peakY = Math.min(y0, y1) - 90
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
  return new Promise<void>((resolve) => {
    const started = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - started) / DURATION)
      const flight = ease(Math.min(1, t / 0.85))
      // A quadratic curve through the peak: start, control point, end.
      const u = 1 - flight
      const x = u * u * x0 + 2 * u * flight * (2 * peakX - (x0 + x1) / 2) + flight * flight * x1
      const y = u * u * y0 + 2 * u * flight * (2 * peakY - (y0 + y1) / 2) + flight * flight * y1
      // Small at the tick, a little bigger than life at the top of the arc, life-size on landing.
      const scale = 0.4 + 0.6 * flight + 0.3 * Math.sin(Math.PI * flight)
      dot.style.transform = `translate(${x}px, ${y}px) scale(${scale.toFixed(3)})`
      dot.style.opacity = t <= 0.85 ? '1' : String(1 - (t - 0.85) / 0.15)
      if (t < 1) {
        requestAnimationFrame(frame)
        return
      }
      dot.remove()
      // The place it landed gives a little bounce, as if it caught it.
      if (target instanceof HTMLElement) {
        target.style.transition = 'scale 0.18s ease-out'
        target.style.scale = '1.12'
        setTimeout(() => {
          target.style.scale = ''
          setTimeout(() => {
            target.style.transition = ''
          }, 200)
        }, 180)
      }
      resolve()
    }
    requestAnimationFrame(frame)
  })
}
