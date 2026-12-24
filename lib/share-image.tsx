import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { CSSProperties } from 'react'
import sharp from 'sharp'

import { IMAGE_FONT_FAMILY } from '@/lib/card-fonts'

/** The dark and bright end of each sport's colour (globals.css can't be read here). */
const COLOURS: Record<string, [string, string]> = {
  football: ['#0b3d22', '#1f8f4d'],
  basketball: ['#5a2207', '#d9661c'],
  tennis: ['#33400a', '#7d9416'],
}
const BRAND: [string, string] = ['#0b003a', '#3525cd']

/** A sport's 3D ball as a data URL. The renderer reads no webp. */
export async function ballImage(sport: string, size: number) {
  const png = await sharp(await readFile(join(process.cwd(), 'public/icons', `sport-${sport}.webp`))).resize(size).png().toBuffer()
  return `data:image/png;base64,${png.toString('base64')}`
}

/** The frame of a link preview: the sport's colour (the brand's without one), the site's font and an amber edge. */
export const shareFrame = (sport?: string): CSSProperties => {
  const [from, to] = (sport && COLOURS[sport]) || BRAND
  return {
    position: 'relative',
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    padding: 72,
    borderBottom: '12px solid #e8a33d',
    background: `linear-gradient(120deg, ${from} 0%, ${to} 100%)`,
    color: '#ffffff',
    fontFamily: IMAGE_FONT_FAMILY,
    fontWeight: 500,
  }
}
