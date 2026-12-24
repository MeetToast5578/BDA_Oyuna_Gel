import { readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ profile: vi.fn(), club: vi.fn() }))
vi.mock('@/lib/game-queries', () => ({ getPayloadClient: async () => ({}) }))
vi.mock('@/lib/rate-limit', () => ({ isRateLimited: async () => false, clientIp: () => '', rateLimitedResponse: () => null }))
vi.mock('@/lib/profile-queries', () => ({ getPublicProfile: mocks.profile }))
vi.mock('@/lib/teams', () => ({ cardClubOf: mocks.club }))

import { GET } from '@/app/api/v1/users/[id]/card/route'
import { CardFace } from '@/components/profile/CardFace'
import { cardFacts, cardPhotoUrl, smallCardFacts } from '@/lib/card-facts'
import { cardSubline } from '@/lib/player-card'

type Profile = Parameters<typeof cardFacts>[0]
type Club = Parameters<typeof cardFacts>[1]

const sports = (football: number, basketball: number, tennis: number) => [
  { sport: 'football', label: 'Futbol', playedCount: football },
  { sport: 'basketball', label: 'Basketbol', playedCount: basketball },
  { sport: 'tennis', label: 'Tennis', playedCount: tennis },
]
const player = (over: Record<string, unknown> = {}) =>
  ({
    id: '11',
    fullName: 'Vüsal Nəbiyev',
    initials: 'VN',
    avatarUrl: null,
    card: { position: { value: 'fwd', label: 'Hücumçu', short: 'HC' }, number: 50, arena: 'Aku Arena' },
    elo: [{ sport: 'football', label: 'Futbol', rating: 1049 }],
    stats: { cardGames: 16, playedBySport: sports(16, 0, 0) },
    record: { form: ['win', 'win', 'draw', 'loss', 'draw'] },
    reliability: { marked: 8, came: 8, late: 0 },
    mvpVotes: 5,
    ...over,
  }) as unknown as Profile

const basketball = { elo: [{ sport: 'basketball', label: 'Basketbol', rating: 1184 }, { sport: 'football', label: 'Futbol', rating: 990 }] }
const fresh = { elo: [], stats: { cardGames: 0, playedBySport: sports(0, 0, 0) }, record: { form: [] }, reliability: null, mvpVotes: 0, card: { position: null, number: null, arena: null } }
const club: Club = { name: 'Xəzər United', color: '#0b5d3b', accent: '#f8cf3c', logoUrl: 'https://oyunagel.test/logo.png' }

afterEach(() => vi.unstubAllGlobals())

describe('cardFacts', () => {
  it('rates the main sport, not always football, and shows a position for football only', () => {
    expect(cardFacts(player(basketball), null)).toMatchObject({ sport: 'basketball', rating: 1184, subline: 'Basketbol · Aku Arena' })
    expect(cardFacts(player(), null)).toMatchObject({ sport: 'football', rating: 1049, subline: 'Hücumçu · Aku Arena', shirtName: 'NƏBİYEV' })
  })

  it('falls back to the most played sport while nothing is rated, and to a bare card for a new player', () => {
    expect(cardFacts(player({ elo: [], stats: { cardGames: 3, playedBySport: sports(1, 0, 2) } }), null)).toMatchObject({ sport: 'tennis', rating: null, subline: 'Tennis · Aku Arena' })
    expect(cardFacts(player(fresh), null)).toMatchObject({ sport: 'football', rating: null, subline: '', number: null, form: [] })
  })

  it('says the position on a football card only, for the page preview too', () => {
    expect(cardSubline({ sport: 'football', sportLabel: 'Futbol' }, 'Qapıçı', 'Aku Arena')).toBe('Qapıçı · Aku Arena')
    expect(cardSubline({ sport: 'football', sportLabel: null }, 'Qapıçı', null)).toBe('Qapıçı')
    expect(cardSubline({ sport: 'tennis', sportLabel: 'Tennis' }, 'Qapıçı', undefined)).toBe('Tennis')
  })

  it('takes the level from the games that count for the card', () => {
    expect(cardFacts(player({ stats: { cardGames: 9, totalPlayed: 40, playedBySport: sports(40, 0, 0) } }), null)?.level.label).toBe('Bürünc')
  })

  it('draws nothing while the card is off or the name fails the check', () => {
    expect(cardFacts(player({ card: null }), null)).toBeNull()
    expect(cardFacts(player({ fullName: 'Siktir Ali' }), null)).toBeNull()
  })

  it('asks Google for a large photo and leaves other addresses alone', () => {
    expect(cardPhotoUrl('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe('https://lh3.googleusercontent.com/a/abc=s1036-c')
    expect(cardPhotoUrl('/api/media/file/me.jpg')).toBe('/api/media/file/me.jpg')
    expect(cardPhotoUrl(null)).toBeNull()
  })
})

describe('the small card of a list', () => {
  const small = (sport: string, sportLabel: string, rating: number | null) => smallCardFacts(player(), 16, { sport, sportLabel, rating }, null)!

  it("is drawn for the list's sport, with a position in football only", () => {
    expect(small('football', 'Futbol', 1049)).toMatchObject({ rating: 1049, subline: 'Hücumçu · Aku Arena', position: { label: 'Hücumçu' } })
    expect(small('tennis', 'Tennis', null)).toMatchObject({ rating: null, subline: 'Tennis · Aku Arena', position: null })
    expect(smallCardFacts(player({ card: null }), 16, { sport: 'football', sportLabel: 'Futbol', rating: 1 }, null)).toBeNull()
  })

  it('keeps the rating, level and name, and drops the figures and the QR code', () => {
    const html = renderToStaticMarkup(createElement(CardFace, { facts: small('football', 'Futbol', 1049), ball: '/ball.webp', photo: null }))
    for (const text of ['1049', 'Gümüş', 'Vüsal Nəbiyev', 'NƏBİYEV']) expect(html).toContain(text)
    for (const text of ['İştirak', 'Son nəticələr', 'oyunagel.az', 'undefined']) expect(html).not.toContain(text)
  })
})

describe('GET /api/v1/users/{id}/card', () => {
  const card = (query = '') => GET(new Request(`https://oyunagel.test/api/v1/users/11/card${query}`), { params: Promise.resolve({ id: '11' }) })
  const cases: [string, Record<string, unknown>, Club][] = [
    ['football', {}, null],
    ['basketball', { ...basketball, fullName: 'Kənan Məmmədov', stats: { cardGames: 34, playedBySport: sports(4, 30, 0) } }, null],
    ['tennis without a number', { elo: [{ sport: 'tennis', label: 'Tennis', rating: 972 }], stats: { cardGames: 6, playedBySport: sports(0, 0, 6) }, card: { position: null, number: null, arena: 'Bakı Tennis Akademiyası' } }, null],
    ['club', { fullName: 'Elvin Məmmədov' }, club],
    ['photo', { avatarUrl: 'https://oyunagel.test/photo.jpg' }, null],
    ['club with photo', { avatarUrl: 'https://oyunagel.test/photo.jpg' }, club],
    ['long name', { fullName: 'Əbdürrəhman Şəmsəddinzadə-Ağabəyoğlu Hacıməmmədov', card: { position: { label: 'Yarımmüdafiəçi' }, number: 99, arena: 'Heydər Əliyev adına Bakı Olimpiya İdman Kompleksi' } }, null],
    ['one-word name', { fullName: 'Əli', card: { position: null, number: 7, arena: null } }, null],
    ['new player', fresh, null],
  ]

  it.each(cases)('draws the %s card as a post, a story and a link preview', async (name, over, withClub) => {
    mocks.profile.mockResolvedValue(player(over))
    mocks.club.mockResolvedValue(withClub)
    const picture = await sharp(await readFile('public/icons/sport-football.webp')).resize(1200).flatten({ background: '#ffffff' }).jpeg().toBuffer()
    vi.stubGlobal('fetch', async (url: URL) => {
      // Anything else is the renderer looking for a font it wasn't given.
      if (new URL(url).hostname !== 'oyunagel.test') throw new Error(`Unexpected request: ${url}`)
      return new Response(new Uint8Array(picture))
    })
    for (const [format, width, height] of [['post', 1080, 1350], ['story', 1080, 1920], ['link', 1200, 630]] as const) {
      const response = await card(`?format=${format}`)
      expect(response.status).toBe(200)
      const png = Buffer.from(await response.arrayBuffer())
      expect(await sharp(png).metadata()).toMatchObject({ format: 'png', width, height })
      if (process.env.CARD_OUT) await writeFile(`${process.env.CARD_OUT}/${name.replaceAll(' ', '-')}-${format}.png`, png)
    }
  })

  it('draws a post when asked for a format it does not have', async () => {
    mocks.club.mockResolvedValue(null)
    mocks.profile.mockResolvedValue(player())
    const png = Buffer.from(await (await card('?format=constructor')).arrayBuffer())
    expect(await sharp(png).metadata()).toMatchObject({ width: 1080, height: 1350 })
  })

  it('answers 404 while the card is off, and is never served stale past five minutes', async () => {
    mocks.club.mockResolvedValue(null)
    mocks.profile.mockResolvedValue(player({ card: null }))
    expect((await card()).status).toBe(404)
    mocks.profile.mockResolvedValue(player())
    expect((await card()).headers.get('Cache-Control')).toBe('public, max-age=300, s-maxage=300')
  })
})
