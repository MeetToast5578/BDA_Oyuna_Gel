import { ImageResponse } from 'next/og'

import { SPORT_ORDER } from '@/components/games/sports'
import { IMAGE_FONTS } from '@/lib/card-fonts'
import { ballImage, shareFrame } from '@/lib/share-image'

export const alt = 'OyunaGəl — Bakıda açıq oyunlar'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

/** The card shown when any page without its own (a game has one) is shared. */
export default async function Image() {
  const balls = await Promise.all(SPORT_ORDER.map((sport) => ballImage(sport, 200)))
  return new ImageResponse(
    (
      <div style={shareFrame()}>
        <div style={{ display: 'flex', gap: 28 }}>
          {balls.map((ball, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page
            <img key={index} src={ball} alt="" width={150} height={150} />
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', fontSize: 104, fontWeight: 700 }}>OyunaGəl</div>
          <div style={{ display: 'flex', fontSize: 38 }}>Bakıda futbol, basketbol və tennis üzrə açıq oyunlar</div>
        </div>
      </div>
    ),
    { ...size, fonts: IMAGE_FONTS },
  )
}
