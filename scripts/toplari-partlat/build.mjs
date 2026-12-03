// Builds public/toplari-partlat/index.html from game.html: inlines the font rules (fonts.css), minifies the
// CSS and the script, and strips the whitespace between tags. Run it after editing game.html:
//   node scripts/toplari-partlat/build.mjs
// The images and fonts it points at already sit in public/toplari-partlat/a/.
import { readFile, writeFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const dir = new URL('.', import.meta.url)
const source = (await readFile(new URL('game.html', dir), 'utf8')).replace('/*@fonts*/', await readFile(new URL('fonts.css', dir), 'utf8'))

const match = source.match(/^([\s\S]*?)<style>([\s\S]*?)<\/style>([\s\S]*?)<script>([\s\S]*?)<\/script>([\s\S]*)$/)
if (!match) throw new Error('game.html needs one <style> and one <script>')
const [, head, css, markup, js, tail] = match

const tags = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').trim()
const [minCss, minJs] = await Promise.all([
  transform(css, { loader: 'css', minify: true }),
  transform(js, { minify: true, legalComments: 'none' }),
])

const html = `${tags(head)}<style>${minCss.code.trim()}</style>${tags(markup)}<script>${minJs.code.trim()}</script>${tags(tail)}`
await writeFile(new URL('../../public/toplari-partlat/index.html', dir), html)
console.log(`public/toplari-partlat/index.html: ${html.length} bytes`)
