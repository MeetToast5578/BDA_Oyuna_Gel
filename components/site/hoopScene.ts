import type { Court } from './hoopPhysics'

const CROWD = ['#7b6cff', '#e8a33d', '#f26b4f', '#c9c4ff', '#3525cd', '#ffd27f']
const PENNANTS = ['#e8a33d', '#7b6cff', '#f26b4f', '#ffffff']

/** The same "random" crowd every time, so it does not reshuffle when the court is resized. */
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

/**
 * Paints everything on the court that never moves: a gym wall with a crowd, pennants and an ad board,
 * the hardwood floor with its painted lines, and the backboard on the wall. The balls, net and rim are drawn over it each frame.
 */
export function paintScene(ctx: CanvasRenderingContext2D, court: Court, font: string) {
  const { w, h, floorTop: fy, hoop } = court
  const floorH = h - fy

  // Wall, with a pool of arena light from above.
  let g = ctx.createLinearGradient(0, 0, 0, fy)
  g.addColorStop(0, '#150e57')
  g.addColorStop(1, '#2d20a8')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, fy)
  g = ctx.createRadialGradient(w * 0.45, -h * 0.1, 0, w * 0.45, -h * 0.1, h * 1.1)
  g.addColorStop(0, 'rgba(255,255,255,0.2)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, fy)

  // Crowd: heads and shoulders in rows, dimmer the further back.
  const rand = seeded(404)
  for (let row = 0; row < 4; row++) {
    const y = fy - 40 - row * 17
    for (let x = (row % 2) * 7 - 4; x < w + 8; x += 14) {
      ctx.globalAlpha = 0.62 - row * 0.12
      ctx.fillStyle = CROWD[Math.floor(rand() * CROWD.length)]
      ctx.beginPath()
      ctx.ellipse(x, y + 9, 7.5, 6, 0, Math.PI, 0)
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  // Pennants on a string across the top.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(0, 4)
  ctx.quadraticCurveTo(w / 2, 34, w, 4)
  ctx.stroke()
  const flags = Math.max(6, Math.round(w / 46))
  for (let i = 0; i < flags; i++) {
    const t = (i + 0.5) / flags
    const x = (1 - t) * (1 - t) * 0 + 2 * t * (1 - t) * (w / 2) + t * t * w
    const y = (1 - t) * (1 - t) * 4 + 2 * t * (1 - t) * 34 + t * t * 4
    ctx.fillStyle = PENNANTS[i % PENNANTS.length]
    ctx.beginPath()
    ctx.moveTo(x - 9, y)
    ctx.lineTo(x + 9, y)
    ctx.lineTo(x, y + 20)
    ctx.closePath()
    ctx.fill()
  }

  // Ad board along the foot of the wall.
  ctx.fillStyle = '#0b003a'
  ctx.fillRect(0, fy - 22, w, 22)
  ctx.fillStyle = '#e8a33d'
  ctx.fillRect(0, fy - 22, w, 2)
  ctx.fillStyle = '#ffd27f'
  ctx.font = `700 12px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let x = 60; x < w + 60; x += 150) ctx.fillText('OyunaGəl', x, fy - 10)

  // Hardwood, with planks that run away from the viewer.
  g = ctx.createLinearGradient(0, fy, 0, h)
  g.addColorStop(0, '#e2a862')
  g.addColorStop(1, '#b8723a')
  ctx.fillStyle = g
  ctx.fillRect(0, fy, w, floorH)
  const vx = w * 0.45
  const k = 0.583 // where the planks' far ends sit: the vanishing point is 1.4 floors above the floor's far edge
  ctx.strokeStyle = 'rgba(80,35,0,0.17)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let xb = -w; xb < 2 * w; xb += 38) {
    ctx.moveTo(vx + (xb - vx) * k, fy)
    ctx.lineTo(xb, h)
  }
  ctx.stroke()
  g = ctx.createLinearGradient(0, fy, 0, fy + floorH * 0.7)
  g.addColorStop(0, 'rgba(255,255,255,0.3)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, fy, w, floorH * 0.7)
  g = ctx.createLinearGradient(0, fy - 6, 0, fy + 12)
  g.addColorStop(0, 'rgba(0,0,0,0.35)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, fy, w, 12)

  // Court lines, in perspective: the key under the hoop, the free-throw circle, the three-point arc, half-court.
  const mid = fy + floorH * 0.55
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(255,250,235,0.92)'
  ctx.fillStyle = 'rgba(53,37,205,0.5)'
  ctx.beginPath()
  ctx.moveTo(w, fy + floorH * 0.1)
  ctx.lineTo(w * 0.7, fy + floorH * 0.16)
  ctx.lineTo(w * 0.66, h - floorH * 0.06)
  ctx.lineTo(w, h - floorH * 0.02)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(w * 0.68, mid, floorH * 0.5, floorH * 0.3, 0, 0, Math.PI * 2)
  ctx.stroke()
  const cx = w - 4
  const rx = Math.min(w * 0.52, cx - 12)
  const ry = floorH * 0.5
  ctx.beginPath()
  ctx.moveTo(w, mid - ry)
  ctx.lineTo(cx, mid - ry)
  ctx.ellipse(cx, mid, rx, ry, 0, -Math.PI / 2, -Math.PI * 1.5, true)
  ctx.lineTo(w, mid + ry)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(0, mid, floorH * 0.55, floorH * 0.32, 0, -Math.PI / 2, Math.PI / 2)
  ctx.stroke()

  // Backboard on the wall: a glass panel, its orange square, and the arm holding the rim.
  const { boardX, boardTop, boardBottom, y } = hoop
  ctx.fillStyle = '#6b6f8d'
  ctx.fillRect(boardX + 10, y - 6, w - boardX - 10, 12)
  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  ctx.strokeStyle = 'rgba(11,0,58,0.55)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(boardX, boardTop, 10, boardBottom - boardTop, 3)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#f26b1d'
  ctx.fillRect(boardX, y - 10, 10, 20)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(boardX + 2, boardTop + 4, 2, boardBottom - boardTop - 8)
}
