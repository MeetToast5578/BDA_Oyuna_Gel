import { describe, expect, it } from 'vitest'

import { parseProfileUpdate } from '@/lib/game-backend'
import { cardLevel, gamesToNextLevel, isCleanName, isHexColor, parseCardUpdate, shade } from '@/lib/player-card'

describe('cardLevel', () => {
  it('goes up with played games only, at 10 and 30', () => {
    expect([0, 9, 10, 29, 30, 200].map((played) => cardLevel(played).key)).toEqual(['bronze', 'bronze', 'silver', 'silver', 'gold', 'gold'])
  })

  it('says how many games are left for the next level, and nothing at the top', () => {
    expect(gamesToNextLevel(4)).toEqual({ label: 'Gümüş', games: 6 })
    expect(gamesToNextLevel(10)).toEqual({ label: 'Qızıl', games: 20 })
    expect(gamesToNextLevel(30)).toBeNull()
  })
})

describe('isCleanName', () => {
  it('accepts ordinary Azerbaijani names, including ones that contain a short stem', () => {
    for (const name of ['Kərim Məmmədov', 'Günel Əliyeva', 'Sikandar Xan', 'Gotthard Bauer', 'Əli Hüseynov']) expect(isCleanName(name)).toBe(true)
  })

  it('refuses swear words however they are spelled', () => {
    for (const name of ['Siktir Ali', 'f u c k', 'F.U.C.K', 'Fuuuck Man', 'S1ktir', 'Götverən', 'AMCIQ']) {
      // "f u c k" spaced out is only caught once the letters are joined, which the stem check does.
      expect(isCleanName(name), name).toBe(false)
    }
    expect(isCleanName('Ali got')).toBe(false)
  })
})

describe('parseCardUpdate', () => {
  it('takes only what was sent', () => {
    expect(parseCardUpdate({})).toEqual({ ok: true, value: {} })
    expect(parseCardUpdate({ cardEnabled: true, cardPosition: 'fwd', cardNumber: '10', cardArenaId: 3 })).toEqual({
      ok: true,
      value: { cardEnabled: true, cardPosition: 'fwd', cardNumber: 10, cardArenaId: 3 },
    })
  })

  it('clears with null or an empty string', () => {
    expect(parseCardUpdate({ cardPosition: '', cardNumber: null, cardArenaId: null })).toEqual({
      ok: true,
      value: { cardPosition: null, cardNumber: null, cardArenaId: null },
    })
  })

  it('refuses a bad position, a number outside 1–99 and a non-integer number', () => {
    for (const body of [{ cardPosition: 'striker' }, { cardNumber: 0 }, { cardNumber: 100 }, { cardNumber: 7.5 }, { cardEnabled: 'yes' }, { cardArenaId: -1 }]) {
      expect(parseCardUpdate(body).ok, JSON.stringify(body)).toBe(false)
    }
  })
})

describe('parseProfileUpdate with the card', () => {
  it('accepts the card fields beside the rest, and counts them as a change', () => {
    expect(parseProfileUpdate({ cardEnabled: true })).toEqual({ ok: true, value: { cardEnabled: true } })
  })

  it('refuses a name that fails the swear-word check', () => {
    expect(parseProfileUpdate({ fullName: 'Siktir Ali' })).toMatchObject({ ok: false, code: 'INVALID_NAME' })
  })
})

describe('club colours', () => {
  it('accepts only #rrggbb', () => {
    expect(['#0b5d3b', '#FFFFFF'].every(isHexColor)).toBe(true)
    for (const value of ['0b5d3b', '#fff', '#12345g', 'red', 'url(x)', '#0b5d3b;x', null, 12]) expect(isHexColor(value), String(value)).toBe(false)
  })

  it('darkens towards black', () => {
    expect(shade('#ffffff', 0.5)).toBe('#808080')
    expect(shade('#0b5d3b', 1)).toBe('#0b5d3b')
    expect(shade('#c19520', 0)).toBe('#000000')
  })
})
