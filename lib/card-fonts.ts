import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const DIR = join(process.cwd(), 'assets/fonts')
const [latin500, ext500, latin700, ext700] = await Promise.all([
  readFile(join(DIR, 'space-grotesk-latin-500-normal.woff')),
  readFile(join(DIR, 'space-grotesk-latin-ext-500-normal.woff')),
  readFile(join(DIR, 'space-grotesk-latin-700-normal.woff')),
  readFile(join(DIR, 'space-grotesk-latin-ext-700-normal.woff')),
])

/** The site's headline font for generated images. The renderer reads no woff2, and ə ş ğ İ are in the second file. */
export const IMAGE_FONTS = [
  { name: 'Space Grotesk', data: latin500, weight: 500 as const },
  { name: 'Space Grotesk Ext', data: ext500, weight: 500 as const },
  { name: 'Space Grotesk', data: latin700, weight: 700 as const },
  { name: 'Space Grotesk Ext', data: ext700, weight: 700 as const },
]

export const IMAGE_FONT_FAMILY = 'Space Grotesk, Space Grotesk Ext'
