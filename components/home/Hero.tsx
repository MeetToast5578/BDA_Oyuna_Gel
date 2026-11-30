import Link from 'next/link'
import type { ReactNode } from 'react'

import { buttonClass } from '@/components/ui/button'
import styles from './Hero.module.css'

/**
 * Text on the left, the next open game as a ticket on the right (the carousel slot). Everything but
 * the slots is static, so it prerenders into the shell and paints immediately; the ticket and the
 * numbers need request-time data and stream in.
 */
export function Hero({ carousel, stats, gamesAnchor }: { carousel?: ReactNode; stats?: ReactNode; gamesAnchor: string }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={`container ${styles.inner}`}>
        <div className={styles.content}>
          <h1 id="hero-title" className={styles.title}>
            Sevdiyin idmanı seç, meydança tap, oyuna qoşul
          </h1>
          <p className={styles.lead}>
            Bakı daxilində futbol, tennis və basketbol üzrə açıq oyunlar. Komanda yoldaşlarını tap və oyuna qoşul.
          </p>
          <div className={styles.actions}>
            <a href={`#${gamesAnchor}`} className={buttonClass('primary', 'lg')}>
              Açıq oyunlara bax
            </a>
            <Link href="/games/new" className={buttonClass('outlineDark', 'lg')}>
              Oyun yarat
            </Link>
          </div>
          {stats}
        </div>
        <div className={styles.visual}>{carousel}</div>
      </div>
    </section>
  )
}
