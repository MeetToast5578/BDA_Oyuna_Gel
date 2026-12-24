// The player card ("Oyunçu kartı"): what the owner sets, the level the platform gives, the name check.
// Pure functions only, so the profile form, the API and the card image share one rule.

export const CARD_POSITIONS = [
  { value: 'gk', label: 'Qapıçı', short: 'QP' },
  { value: 'def', label: 'Müdafiəçi', short: 'MD' },
  { value: 'mid', label: 'Yarımmüdafiəçi', short: 'YM' },
  { value: 'fwd', label: 'Hücumçu', short: 'HC' },
] as const

export type CardPosition = (typeof CARD_POSITIONS)[number]['value']

export const positionOf = (value: unknown) => CARD_POSITIONS.find((position) => position.value === value) ?? null

/** Instagram post and story, and the preview of a shared profile link, in pixels. */
export const CARD_FORMATS = {
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  link: { width: 1200, height: 630 },
} as const

export type CardFormat = keyof typeof CARD_FORMATS

/** Played games needed for each level. The level only goes up by playing, never by editing the profile. */
export const CARD_LEVELS = [
  { key: 'gold', label: 'Qızıl', from: 30 },
  { key: 'silver', label: 'Gümüş', from: 10 },
  { key: 'bronze', label: 'Bürünc', from: 0 },
] as const

export type CardLevel = (typeof CARD_LEVELS)[number]

export const cardLevel = (played: number): CardLevel => CARD_LEVELS.find((level) => played >= level.from) ?? CARD_LEVELS[2]

/** The games still to play for the next level, or null at the top. */
export function gamesToNextLevel(played: number) {
  const next = [...CARD_LEVELS].reverse().find((level) => level.from > played)
  return next ? { label: next.label, games: next.from - played } : null
}

/** The line over the name: the position (a football one, so on a football card only) or else the sport, then the pitch. */
export const cardSubline = (main: { sport: string; sportLabel: string | null }, position: string | null | undefined, arena: string | null | undefined) =>
  [(main.sport === 'football' && position) || main.sportLabel, arena].filter(Boolean).join(' · ')

/** The font size, up to `max`, at which `text` fits `width` on one line of the card (bold letters average 0.6 em). */
export const fitText = (text: string, width: number, max: number) => Math.min(max, Math.floor(width / (text.length * 0.6)))

// Stems checked inside any word, and short words checked only as a whole word ("sik" must not match "Sikandar").
const STEMS = ['siktir', 'amciq', 'amcig', 'qehbe', 'pezevenk', 'orospu', 'gotveren', 'blyat', 'blyad', 'pizda', 'fuck', 'bitch', 'nigger']
const WORDS = ['sik', 'sikim', 'got', 'suka', 'xuy', 'hui', 'shit', 'cunt', 'dick']

/** Lower case, Azerbaijani letters folded to Latin, look-alike digits turned back to letters, repeats collapsed. */
function fold(text: string) {
  return text
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/(.)\1+/g, '$1')
}

/**
 * A simple check for swear words in a name (az, ru and en spellings): not a promise, only the first
 * filter. The reports on the public card catch the rest. shortcut: a small list, extend it as reports come in.
 */
export function isCleanName(name: string) {
  const folded = fold(name)
  if (STEMS.some((stem) => fold(stem) && folded.replace(/[^a-z]/g, '').includes(fold(stem)))) return false
  const words = folded.split(/[^a-z]+/).filter(Boolean)
  return !words.some((word) => WORDS.map(fold).includes(word))
}

export type CardUpdate = {
  cardEnabled?: boolean
  cardPosition?: CardPosition | null
  cardNumber?: number | null
  /** null clears the favourite pitch. */
  cardArenaId?: number | null
}

type Parsed = { ok: true; value: CardUpdate } | { ok: false; code: string; message: string }

/** The card fields of `PATCH /api/v1/me`; only the keys the request sent. */
export function parseCardUpdate(data: Record<string, unknown>): Parsed {
  const fail = (code: string, message: string) => ({ ok: false as const, code, message })
  const value: CardUpdate = {}

  if (data.cardEnabled !== undefined) {
    if (typeof data.cardEnabled !== 'boolean') return fail('INVALID_CARD', 'cardEnabled must be true or false.')
    value.cardEnabled = data.cardEnabled
  }
  if (data.cardPosition !== undefined) {
    if (data.cardPosition === null || data.cardPosition === '') value.cardPosition = null
    else if (positionOf(data.cardPosition)) value.cardPosition = data.cardPosition as CardPosition
    else return fail('INVALID_CARD', 'Mövqe yanlışdır.')
  }
  if (data.cardNumber !== undefined) {
    if (data.cardNumber === null || data.cardNumber === '') value.cardNumber = null
    else {
      const number = Number(data.cardNumber)
      if (!Number.isInteger(number) || number < 1 || number > 99) return fail('INVALID_CARD', 'Nömrə 1 ilə 99 arasında olmalıdır.')
      value.cardNumber = number
    }
  }
  if (data.cardArenaId !== undefined) {
    if (data.cardArenaId === null || data.cardArenaId === '') value.cardArenaId = null
    else {
      const id = Number(data.cardArenaId)
      if (!Number.isSafeInteger(id) || id <= 0) return fail('INVALID_CARD', 'Meydança yanlışdır.')
      value.cardArenaId = id
    }
  }
  return { ok: true, value }
}

/** A `#rrggbb` colour, the only form a club's card colours are stored and drawn in. */
export const isHexColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/** A hex colour moved towards black: 1 leaves it, 0 is black. */
export function shade(hex: string, factor: number) {
  const channel = (start: number) =>
    Math.round(parseInt(hex.slice(start, start + 2), 16) * factor)
      .toString(16)
      .padStart(2, '0')
  return `#${channel(1)}${channel(3)}${channel(5)}`
}
