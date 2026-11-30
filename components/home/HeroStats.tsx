import { DEFAULT_CITY, heroStats } from '@/lib/game-backend'
import { getSiteStats } from '@/lib/game-queries'
import styles from './HeroStats.module.css'

/** Live numbers under the hero buttons, as one quiet line: "38 açıq oyun · 12 meydança". */
export async function HeroStats() {
  const stats = heroStats(await getSiteStats(DEFAULT_CITY))
  if (stats.length === 0) return null
  return (
    <ul className={styles.stats} aria-label="OyunaGəl rəqəmlərlə">
      {stats.map((stat) => (
        <li key={stat.key} className={styles.stat}>
          <span className={styles.value}>{stat.value}</span> {stat.label}
        </li>
      ))}
    </ul>
  )
}

/** Same height as the real line, so nothing moves when the numbers arrive. */
export function HeroStatsSkeleton() {
  return <div className={`${styles.skeleton} skeleton`} aria-hidden="true" />
}
