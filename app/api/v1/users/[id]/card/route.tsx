import { ImageResponse } from 'next/og'
import QRCode from 'qrcode'
import sharp, { type Sharp } from 'sharp'

import { reliabilityPercent } from '@/lib/attendance'
import { apiError } from '@/lib/api-response'
import { getPayloadClient } from '@/lib/game-queries'
import { CARD_FORMATS, cardLevel, isCleanName, shade, type CardFormat } from '@/lib/player-card'
import { getPublicProfile } from '@/lib/profile-queries'
import { clientIp, isRateLimited, rateLimitedResponse } from '@/lib/rate-limit'
import { SITE_URL } from '@/lib/site-url'
import { cardClubOf } from '@/lib/teams'

const COLORS = {
  bronze: { from: '#8a5427', to: '#25140a', accent: '#f4c791' },
  silver: { from: '#76828f', to: '#181d23', accent: '#eef2f6' },
  gold: { from: '#c19520', to: '#2a1d04', accent: '#ffe69a' },
} as const

/** An image as a PNG data URL: the renderer can't read WebP, and an upload is far larger than the card needs. */
async function imageDataUrl(url: string | null, origin: string, fit: (image: Sharp) => Sharp) {
  if (!url) return null
  try {
    const response = await fetch(new URL(url, origin), { signal: AbortSignal.timeout(5000) })
    if (!response.ok) return null
    const png = await fit(sharp(Buffer.from(await response.arrayBuffer())).rotate()).png().toBuffer()
    return `data:image/png;base64,${png.toString('base64')}`
  } catch {
    return null
  }
}

/**
 * The player's card as an Instagram image: `?format=post` (1080×1350, the default) or `story`
 * (1080×1920); `&download=1` saves it as a file. Only for players who switched their card on, and
 * only the figures the platform itself computes (games, attendance, rating, MVP votes) next to what they chose.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id <= 0) return apiError('INVALID_USER_ID', 'İstifadəçi ID-si yanlışdır.', 400)

  const url = new URL(request.url)
  const format = (url.searchParams.get('format') === 'story' ? 'story' : 'post') satisfies CardFormat
  const { width, height } = CARD_FORMATS[format]

  try {
    if (await isRateLimited(await getPayloadClient(), 'cardImage', { ip: clientIp(request) })) return rateLimitedResponse()

    const profile = await getPublicProfile(id)
    // A card is opt-in, and a name that fails the check (set before the check existed) is never drawn.
    if (!profile?.card || !isCleanName(profile.fullName)) return apiError('CARD_NOT_FOUND', 'Kart tapılmadı.', 404)

    const played = profile.stats.totalPlayed
    const level = cardLevel(played)
    // A member of a partner club gets the club's colours and logo; everyone else the colours of their level.
    const club = await cardClubOf(await getPayloadClient(), id)
    const colors = club ? { from: club.color, to: shade(club.color, 0.3), accent: club.accent } : COLORS[level.key]
    const footballElo = profile.elo.find((entry) => entry.sport === 'football')
    const stats = [
      { value: String(played), label: 'Oyun' },
      { value: profile.reliability ? `${reliabilityPercent(profile.reliability)}%` : '—', label: 'İştirak' },
      { value: footballElo ? String(footballElo.rating) : '—', label: 'Reytinq' },
      { value: String(profile.mvpVotes), label: 'MVP' },
    ]
    const photoHeight = format === 'story' ? 1010 : 470
    const [photo, logo, qr] = await Promise.all([
      imageDataUrl(profile.avatarUrl, url.origin, (image) => image.resize(952, photoHeight, { fit: 'cover', position: 'attention' })),
      imageDataUrl(club?.logoUrl ?? null, url.origin, (image) => image.resize({ height: 96, width: 240, fit: 'inside' })),
      QRCode.toDataURL(`${SITE_URL}/users/${profile.id}`, { margin: 1, width: 360, color: { dark: '#14102e', light: '#ffffff' } }),
    ])
    const subline = [profile.card.position?.label, club?.name, profile.card.arena].filter(Boolean).join(' · ')

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 64,
            color: '#ffffff',
            background: `linear-gradient(160deg, ${colors.from} 0%, ${colors.to} 78%)`,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                {logo && (
                  // eslint-disable-next-line @next/next/no-img-element -- the card renderer draws plain <img>
                  <img alt="" src={logo} height={96} />
                )}
                <div style={{ display: 'flex', fontSize: 52 }}>OyunaGəl</div>
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 34,
                  letterSpacing: 4,
                  padding: '10px 28px',
                  borderRadius: 999,
                  border: `3px solid ${colors.accent}`,
                  color: colors.accent,
                }}
              >
                {level.label.toUpperCase()}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                position: 'relative',
                marginTop: 40,
                width: '100%',
                height: photoHeight,
                borderRadius: 48,
                overflow: 'hidden',
                background: 'rgba(255,255,255,0.12)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- the card renderer draws plain <img>
                <img alt="" src={photo} width={952} height={photoHeight} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ display: 'flex', fontSize: 280, color: colors.accent }}>{profile.initials}</div>
              )}
              {profile.card.number !== null && (
                <div
                  style={{
                    display: 'flex',
                    position: 'absolute',
                    top: 28,
                    left: 36,
                    fontSize: 150,
                    color: colors.accent,
                    textShadow: '0 4px 24px rgba(0,0,0,0.55)',
                  }}
                >
                  {profile.card.number}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', marginTop: 36, fontSize: profile.fullName.length > 20 ? 60 : 80 }}>{profile.fullName}</div>
            {subline && <div style={{ display: 'flex', marginTop: 8, fontSize: 38, color: colors.accent }}>{subline}</div>}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', gap: 16 }}>
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flex: 1,
                    padding: '24px 0',
                    gap: 0,
                    borderRadius: 32,
                    background: 'rgba(0,0,0,0.3)',
                  }}
                >
                  <div style={{ display: 'flex', fontSize: 60 }}>{stat.value}</div>
                  <div style={{ display: 'flex', fontSize: 28, color: colors.accent }}>{stat.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 32, marginTop: 36 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the card renderer draws plain <img> */}
              <img alt="" src={qr} width={180} height={180} style={{ borderRadius: 20, background: '#ffffff' }} />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', fontSize: 52 }}>oyunagel.az</div>
                <div style={{ display: 'flex', marginTop: 6, fontSize: 32, color: colors.accent }}>Sən də kartını yarat</div>
              </div>
            </div>
          </div>
        </div>
      ),
      {
        width,
        height,
        headers: {
          // The CDN keeps a card for five minutes; the owner's own preview adds ?v= to see a change at once.
          'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
          ...(url.searchParams.get('download') === '1' ? { 'Content-Disposition': `attachment; filename="oyunagel-kart-${format}.png"` } : {}),
        },
      },
    )
  } catch (error) {
    console.error(error)
    return apiError('INTERNAL_ERROR', 'Kartı yaratmaq mümkün olmadı.', 500)
  }
}
