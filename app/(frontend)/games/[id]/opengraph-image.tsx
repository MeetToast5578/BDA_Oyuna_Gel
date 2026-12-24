import { ImageResponse } from 'next/og'

import { IMAGE_FONTS } from '@/lib/card-fonts'
import { getGameDetail } from '@/lib/game-queries'
import { ballImage, shareFrame } from '@/lib/share-image'

export const alt = 'OyunaGəl oyunu'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

/**
 * The card WhatsApp and other apps show for a shared game link: what, when, where and how many
 * spots are left, so the message alone is enough to decide, in the sport's colour with its ball.
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const gameId = Number((await params).id)
  const game = Number.isSafeInteger(gameId) && gameId > 0 ? await getGameDetail(gameId, null) : null

  const ball = game && (await ballImage(game.sport, 400))

  const spots = !game
    ? null
    : game.status === 'open'
      ? `${game.remainingSpots} yer qalıb · ${game.currentCount}/${game.maxCount} oyunçu`
      : game.status === 'full'
        ? 'Oyun doludur'
        : game.status === 'cancelled'
          ? 'Ləğv edilib'
          : 'Keçmiş oyun'

  return new ImageResponse(
    (
      <div style={shareFrame(game?.sport)}>
        {ball && (
          // eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page
          <img src={ball} alt="" width={300} height={300} style={{ position: 'absolute', right: 40, top: 120 }} />
        )}
        <div style={{ display: 'flex', fontSize: 34 }}>
          {game ? `OyunaGəl · ${game.sportLabel} · ${game.levelLabel}` : 'OyunaGəl'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 740 }}>
          {/* `block` is what lets a very long title end in "…". */}
          <div style={{ display: 'block', lineClamp: 3, fontSize: 68, lineHeight: 1.1, fontWeight: 700 }}>
            {game?.title ?? 'Bakıda açıq oyunlar'}
          </div>
          {game && (
            <div style={{ display: 'flex', fontSize: 40 }}>
              {[game.dateLabel, game.timeLabel, game.venue.name].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
        {spots && (
          <div
            style={{
              display: 'flex',
              alignSelf: 'flex-start',
              padding: '14px 28px',
              borderRadius: 999,
              background: '#ffffff',
              color: '#0b003a',
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            {spots}
          </div>
        )}
      </div>
    ),
    { ...size, fonts: IMAGE_FONTS },
  )
}
