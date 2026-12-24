/* eslint-disable @next/next/no-img-element -- also drawn by the image renderer, which knows only plain <img> */
import type { CSSProperties } from 'react'

import type { CardFacts, SmallCardFacts } from '@/lib/card-facts'
import { CARD_FORMATS, fitText, shade } from '@/lib/player-card'

const { width: WIDTH, height: HEIGHT } = CARD_FORMATS.post
const FRAME = 22
const INNER = WIDTH - 2 * FRAME
const PAD = 52
/** How tall the photo is; the route crops the picture to `INNER` × this. */
export const PHOTO = { width: INNER, height: 800 }

/** Metal of the frame (light, mid, dark), the text tint, and the shirt (two shades, trim) of a player with no club. */
const LEVELS = {
  gold: { metal: ['#fff0b8', '#e8a33d', '#8a5a12'], ink: '#ffe39a', shirt: ['#ffc56b', '#e8a33d'], trim: '#1b1367' },
  silver: { metal: ['#ffffff', '#b9c0d4', '#6d7590'], ink: '#e6e9f5', shirt: ['#5b3df0', '#3525cd'], trim: '#ffffff' },
  bronze: { metal: ['#ffd9b8', '#c98351', '#6b3a1a'], ink: '#f3c19a', shirt: ['#e39a68', '#b8693a'], trim: '#ffffff' },
}

const SPORT_GLOW: Record<string, string> = { football: '#22c55e', basketball: '#fb923c', tennis: '#c6e83a' }

/** The pitch or court behind the player, as line art. */
const SPORT_LINES: Record<string, string> = {
  football: '<circle cx="540" cy="560" r="230"/><path d="M0 560H1080M250 0v190h580V0M400 0v80h280V0M430 190a130 130 0 0 0 220 0"/>',
  basketball: '<path d="M340 0v420h400V0M340 420a200 200 0 0 0 400 0M110 0v240a430 430 0 0 0 860 0V0"/><circle cx="540" cy="120" r="36"/>',
  tennis: '<path d="M150 0v1100M930 0v1100M270 0v1100M810 0v1100M270 330H810M270 850H810M540 330v520M60 590H1020"/>',
}

const FORM = {
  win: { letter: 'Q', background: '#7b6cff' },
  draw: { letter: 'H', background: '#c9c7d3' },
  loss: { letter: 'M', background: '#fb7a3c' },
}

const svg = (viewBox: string, body: string) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`)}`

const shirtImage = ([from, to]: string[], trim: string) =>
  svg(
    '0 0 700 640',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
      '<path d="M245 22C290 60 410 60 455 22L560 62C610 82 640 130 688 262L570 318L540 262V640H160V262L130 318L12 262C60 130 90 82 140 62Z" fill="url(#g)"/>' +
      `<path d="M245 22C290 60 410 60 455 22L434 14C396 40 304 40 266 14ZM12 262L130 318L139 300L20 244ZM688 262L570 318L561 300L680 244Z" fill="${trim}"/>` +
      '<path d="M160 262C176 330 172 480 160 640H196C204 480 200 350 160 262ZM540 262C524 330 528 480 540 640H504C496 480 500 350 540 262Z" opacity=".13"/>',
  )

type Props = {
  /** Without `stats` it draws the small card of a list: what it keeps is larger, the figures, the pitch and the QR code are gone. */
  facts: SmallCardFacts & Partial<CardFacts>
  /** Image addresses: the page passes ordinary ones, the image route data URLs. */
  ball: string
  photo: string | null
  logo?: string | null
  qr?: string
  /** A length on the 1080-wide design as CSS. On the page a share of the card's own width, in the image pixels. */
  unit?: (length: number) => string
}

/**
 * The player card, one drawing for the profile page and the Instagram image. The image renderer knows
 * flexbox and inline styles only, so that is all this uses; the parent sets the font.
 */
export function CardFace({ facts, ball, photo, logo, qr, unit: u = (length) => `${(length * 100) / WIDTH}cqw` }: Props) {
  const { club, number, stats, form = [] } = facts
  const small = !stats
  /** The shirt stands lower on a small card, clear of the larger rating. */
  const drop = small ? 120 : 0
  const { metal, ink, shirt, trim } = LEVELS[facts.level.key]
  const [light, mid, dark] = metal
  const [top, bottom] = club ? [club.color, shade(club.color, 0.18)] : ['#2a1cb3', '#0b003a']
  const box = (left: number, y: number, width: number, height: number): CSSProperties => ({ position: 'absolute', left: u(left), top: u(y), width: u(width), height: u(height) })
  const oneLine: CSSProperties = { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }

  return (
    <div
      style={{
        display: 'flex',
        width: u(WIDTH),
        height: u(HEIGHT),
        padding: u(FRAME),
        background: `linear-gradient(145deg, ${light} 0%, ${mid} 28%, ${dark} 52%, ${mid} 74%, ${light} 100%)`,
        color: '#ffffff',
        lineHeight: 1.25,
        fontWeight: 500,
      }}
    >
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: u(INNER),
          height: u(HEIGHT - 2 * FRAME),
          borderRadius: u(44),
          overflow: 'hidden',
          background: `linear-gradient(170deg, ${top} 0%, ${bottom} 82%)`,
        }}
      >
        <img alt="" src={svg('0 0 1080 1100', `<g fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="5">${SPORT_LINES[facts.sport]}</g>`)} style={box(-FRAME, 0, WIDTH, 1100)} />

        {photo ? (
          <img alt="" src={photo} style={{ ...box(0, 0, PHOTO.width, PHOTO.height), objectFit: 'cover', objectPosition: 'top' }} />
        ) : (
          <div style={{ display: 'flex' }}>
            <div style={{ ...box(118, 120 + drop, 800, 800), background: `radial-gradient(circle, ${SPORT_GLOW[facts.sport]}66 0%, ${SPORT_GLOW[facts.sport]}00 66%)` }} />
            <img alt="" src={shirtImage(club ? [club.accent, shade(club.accent, 0.88)] : shirt, club ? shade(club.color, 0.65) : trim)} style={box(178, 170 + drop, 680, 622)} />
            <div style={{ ...box(328, 280 + drop, 380, 80), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: u(fitText(facts.shirtName, 340, 56)), fontWeight: 700, letterSpacing: u(4), color: club ? shade(club.color, 0.65) : trim }}>
              {facts.shirtName}
            </div>
            <div style={{ ...box(178, 346 + drop, 680, 300), display: 'flex', justifyContent: 'center', fontSize: u(number === null ? 220 : 300), lineHeight: 1, fontWeight: 700, letterSpacing: u(-12), color: club ? shade(club.color, 0.65) : trim }}>
              {String(number ?? facts.initials)}
            </div>
          </div>
        )}
        {/* Keeps the rating and the level readable over a bright photo. */}
        {photo && <div style={{ ...box(0, 0, INNER, 460), background: `linear-gradient(180deg, ${bottom}f0 0%, ${bottom}99 55%, ${bottom}00 100%)` }} />}
        <div style={{ ...box(0, small ? 680 : 560, INNER, HEIGHT - 2 * FRAME - (small ? 680 : 560)), background: `linear-gradient(180deg, ${bottom}00 0%, ${bottom} 28%)` }} />

        <div style={{ position: 'absolute', left: u(PAD), top: u(44), display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: u(small ? 170 : 118), lineHeight: 1, fontWeight: 700, letterSpacing: u(-5), color: ink }}>{String(facts.rating ?? 'Yeni')}</div>
          {!small && <div style={{ fontSize: u(32), marginTop: u(6) }}>{facts.rating === null ? 'oyunçu' : 'Reytinq'}</div>}
        </div>

        <div style={{ position: 'absolute', right: u(PAD), top: u(56), display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <div style={{ padding: `${u(8)} ${u(26)}`, borderRadius: u(99), fontSize: u(small ? 76 : 34), fontWeight: 700, color: '#1a1204', background: `linear-gradient(120deg, ${light}, ${mid})` }}>{facts.level.label}</div>
          {club && !small && (
            <div style={{ display: 'flex', alignItems: 'center', height: u(64), marginTop: u(10) }}>
              {logo && <img alt="" src={logo} style={{ height: u(60), marginRight: u(14) }} />}
              <div style={{ ...oneLine, maxWidth: u(300), fontSize: u(32) }}>{club.name}</div>
            </div>
          )}
          {photo && number !== null && <div style={{ fontSize: u(130), lineHeight: 1, fontWeight: 700, letterSpacing: u(-6), marginTop: u(14), color: ink }}>{String(number)}</div>}
        </div>

        {small && (
          <div style={{ position: 'absolute', left: u(PAD), bottom: u(56), width: u(INNER - 2 * PAD), display: 'flex', flexDirection: 'column' }}>
            <div style={{ ...oneLine, fontSize: u(Math.max(84, fitText(facts.name, 0.88 * (INNER - 2 * PAD), 124))), fontWeight: 700, letterSpacing: u(-2) }}>{facts.name}</div>
            <div style={{ display: 'flex', alignItems: 'center', marginTop: u(14) }}>
              <img alt="" src={ball} style={{ width: u(92), height: u(92) }} />
              <div style={{ ...oneLine, marginLeft: u(24), fontSize: u(80), color: ink }}>{facts.subline}</div>
            </div>
          </div>
        )}

        {!small && <div style={{ position: 'absolute', left: u(PAD), top: u(762), width: u(INNER - 2 * PAD), display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <img alt="" src={ball} style={{ width: u(58), height: u(58) }} />
            <div style={{ ...oneLine, maxWidth: u(850), marginLeft: u(18), fontSize: u(38), color: ink }}>{facts.subline || 'OyunaGəl oyunçusu'}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', height: u(112), marginTop: u(4) }}>
            <div style={{ ...oneLine, maxWidth: u(INNER - 2 * PAD), fontSize: u(Math.max(44, fitText(facts.name, INNER - 2 * PAD, 96))), fontWeight: 700, letterSpacing: u(-2) }}>{facts.name}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: u(16), paddingTop: u(22), borderTop: `${u(3)} solid ${mid}88` }}>
            {stats.map((stat) => (
              <div key={stat.label} style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontSize: u(62), lineHeight: 1, fontWeight: 700 }}>{stat.value}</div>
                <div style={{ fontSize: u(32), marginTop: u(8), color: ink }}>{stat.label}</div>
              </div>
            ))}
            {form.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', height: u(62), alignItems: 'center' }}>
                  {form.map((outcome, index) => (
                    <div key={index} style={{ display: 'flex', width: u(48), height: u(48), marginRight: u(6), borderRadius: u(24), alignItems: 'center', justifyContent: 'center', fontSize: u(26), fontWeight: 700, color: '#14102e', background: FORM[outcome].background }}>
                      {FORM[outcome].letter}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: u(32), marginTop: u(8), color: ink }}>Son nəticələr</div>
              </div>
            )}
          </div>
        </div>}

        {!small && <div style={{ position: 'absolute', left: u(PAD), bottom: u(34), width: u(INNER - 2 * PAD), display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', fontSize: u(40), fontWeight: 700 }}>
            <div style={{ width: u(16), height: u(16), borderRadius: u(8), background: '#e8a33d', marginRight: u(12) }} />
            OyunaGəl
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ fontSize: u(32), color: ink, marginRight: u(24) }}>oyunagel.az</div>
            <img alt="" src={qr} style={{ width: u(148), height: u(148), borderRadius: u(14) }} />
          </div>
        </div>}
      </div>
    </div>
  )
}
