import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { MAX_SLOTS, PlayerSlots } from '@/components/games/bits'

const render = (taken: number, total: number) =>
  renderToStaticMarkup(createElement(PlayerSlots, { taken, total, label: 'Doluluq' }))

// CSS module names are scoped (e.g. "_slotTaken_1a2b"), so match the readable part.
const count = (html: string, cls: string) => (html.match(new RegExp(`class="[^"]*${cls}[^"]*"`, 'g')) ?? []).length

describe('PlayerSlots', () => {
  it('draws one slot per place, taken ones first', () => {
    const html = render(8, 10)
    expect(count(html, 'slotTaken')).toBe(8)
    expect(count(html, 'slotOpen')).toBe(2)
    expect(html).toContain('aria-valuenow="8"')
    expect(html).toContain('aria-valuemax="10"')
  })

  it('never draws more taken slots than places, or fewer than none', () => {
    expect(count(render(14, 10), 'slotTaken')).toBe(10)
    expect(count(render(-2, 4), 'slotOpen')).toBe(4)
  })

  it('falls back to the bar for very big games', () => {
    const html = render(20, MAX_SLOTS + 6)
    expect(count(html, 'slotTaken') + count(html, 'slotOpen')).toBe(0)
    expect(html).toContain('role="progressbar"')
  })
})
