import Link from 'next/link'
import type { CSSProperties } from 'react'

import { SportIcon } from '@/components/games/bits'
import type { FeaturedGame } from '@/lib/api-types'
import styles from './GameTicker.module.css'

/**
 * A strip of the next open games running across the page, like a stadium ticker. It speeds up and
 * leans when the page scrolls fast (MotionLayer, data-marquee) and stops under the pointer or focus,
 * so a game can be clicked. The second copy only closes the loop and is hidden from assistive tech.
 */
export function GameTicker({ games }: { games: FeaturedGame[] }) {
  const items = (copy: number) =>
    games.map((game) => (
      <li key={`${copy}-${game.id}`} className={styles.item}>
        <Link href={`/games/${game.id}`} className={styles.link} tabIndex={copy ? -1 : undefined} data-sport={game.sport}>
          <SportIcon sport={game.sport} size={22} />
          <span className={styles.title}>{game.title}</span>
          <span className={styles.when}>{game.relativeTimeLabel}</span>
          {game.remainingSpots > 0 && <span className={styles.spots}>{game.remainingSpots} yer</span>}
        </Link>
      </li>
    ))

  return (
    <section className={styles.band} aria-label="Tezliklə başlayan oyunlar" data-marquee>
      <div data-marquee-skew>
        <div data-marquee-track style={{ '--marquee-duration': `${Math.max(24, games.length * 6)}s` } as CSSProperties}>
          <ul className={styles.list}>{items(0)}</ul>
          <ul className={styles.list} aria-hidden="true">
            {items(1)}
          </ul>
        </div>
      </div>
    </section>
  )
}
