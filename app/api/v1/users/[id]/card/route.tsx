import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { ImageResponse } from 'next/og'
import sharp, { type Sharp } from 'sharp'

import { CardFace, PHOTO } from '@/components/profile/CardFace'
import { apiError } from '@/lib/api-response'
import { cardFacts, cardPhotoUrl } from '@/lib/card-facts'
import { IMAGE_FONT_FAMILY, IMAGE_FONTS } from '@/lib/card-fonts'
import { cardQr } from '@/lib/card-qr'
import { getPayloadClient } from '@/lib/game-queries'
import { CARD_FORMATS, type CardFormat } from '@/lib/player-card'
import { getPublicProfile } from '@/lib/profile-queries'
import { clientIp, isRateLimited, rateLimitedResponse } from '@/lib/rate-limit'
import { cardClubOf } from '@/lib/teams'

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
 * The player's card as an Instagram image: `?format=post` (1080×1350, the default), `story`
 * (1080×1920) or `link` (1200×630, the preview of a shared `/users/{id}` link); `&download=1` saves it as a file. Only for players who switched their card on, and
 * only the figures the platform itself computes (games, attendance, rating, MVP votes) next to what they chose.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id <= 0) return apiError('INVALID_USER_ID', 'İstifadəçi ID-si yanlışdır.', 400)

  const url = new URL(request.url)
  const asked = url.searchParams.get('format') ?? ''
  const format = Object.hasOwn(CARD_FORMATS, asked) ? (asked as CardFormat) : 'post'
  const { width, height } = CARD_FORMATS[format]

  try {
    if (await isRateLimited(await getPayloadClient(), 'cardImage', { ip: clientIp(request) })) return rateLimitedResponse()

    const profile = await getPublicProfile(id)
    const club = profile?.card ? await cardClubOf(await getPayloadClient(), id) : null
    const facts = profile && cardFacts(profile, club)
    if (!facts) return apiError('CARD_NOT_FOUND', 'Kart tapılmadı.', 404)

    const [ball, photo, logo, qr] = await Promise.all([
      sharp(await readFile(join(process.cwd(), 'public/icons', `sport-${facts.sport}.webp`))).resize(128).png().toBuffer(),
      imageDataUrl(cardPhotoUrl(profile.avatarUrl), url.origin, (image) => image.resize({ ...PHOTO, fit: 'cover', position: 'top' })),
      imageDataUrl(club?.logoUrl ?? null, url.origin, (image) => image.resize({ height: 96, width: 240, fit: 'inside' })),
      cardQr(id),
    ])
    // A story shows the same card, smaller, clear of Instagram's own buttons at the top and bottom.
    const scale = { post: 1, story: 0.86, link: 0.41 }[format]
    const face = <CardFace facts={facts} ball={`data:image/png;base64,${ball.toString('base64')}`} photo={photo} logo={logo} qr={qr} unit={(length) => `${length * scale}px`} />

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: format === 'link' ? 'row-reverse' : 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            fontFamily: IMAGE_FONT_FAMILY,
            background: 'linear-gradient(160deg, #3525cd 0%, #0b003a 70%)',
          }}
        >
          {format === 'post' ? face : <div style={{ display: 'flex', borderRadius: 60 * scale, overflow: 'hidden' }}>{face}</div>}
          {format === 'story' && <div style={{ marginTop: 48, fontSize: 44, fontWeight: 700 }}>Sən də kartını yarat</div>}
          {format === 'link' && (
            <div style={{ display: 'flex', flexDirection: 'column', width: 560, marginRight: 64 }}>
              <div style={{ fontSize: 32, fontWeight: 500, color: '#e8a33d' }}>OyunaGəl oyunçu kartı</div>
              {/* Two lines at most, so a very long name can't push the rest out. */}
              <div style={{ display: 'block', marginTop: 12, fontSize: 72, lineHeight: 1.1, fontWeight: 700, letterSpacing: -2, lineClamp: 2, wordBreak: 'break-word' }}>{facts.name}</div>
              <div style={{ marginTop: 20, fontSize: 34, fontWeight: 500 }}>{`${facts.level.label} səviyyə`}</div>
            </div>
          )}
        </div>
      ),
      {
        width,
        height,
        fonts: IMAGE_FONTS,
        headers: {
          // The CDN keeps a card for five minutes and no longer, so one switched off is gone by then; the owner's own preview adds ?v= to see a change at once.
          'Cache-Control': 'public, max-age=300, s-maxage=300',
          // Players find each other through games, not search engines, as on the profile page.
          'X-Robots-Tag': 'noindex',
          ...(url.searchParams.get('download') === '1' ? { 'Content-Disposition': `attachment; filename="oyunagel-kart-${format}.png"` } : {}),
        },
      },
    )
  } catch (error) {
    console.error(error)
    return apiError('INTERNAL_ERROR', 'Kartı yaratmaq mümkün olmadı.', 500)
  }
}
