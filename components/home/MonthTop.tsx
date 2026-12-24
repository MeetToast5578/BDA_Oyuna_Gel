import Link from 'next/link'
import { connection } from 'next/server'

import { SportIcon } from '@/components/games/bits'
import { SPORT_LABELS, SPORT_ORDER } from '@/components/games/sports'
import { SmallCard } from '@/components/profile/SmallCard'
import { Icon } from '@/components/ui/Icon'
import { cardsFor } from '@/lib/cards'
import { startOfBakuMonth } from '@/lib/game-backend'
import { cachedPlayerStandings } from '@/lib/records-cached'
import styles from './MonthTop.module.css'

/** "Ayın ən yaxşıları": the first three players of each sport this month, the leader as their card if they made one; nothing until someone has a result. */
export async function MonthTop() {
  // The month comes from the clock, so this is request-time work.
  await connection()
  const since = startOfBakuMonth(new Date())
  const boards = (
    await Promise.all(
      SPORT_ORDER.map(async (sport) => {
        const top = (await cachedPlayerStandings(sport, since.toISOString())).slice(0, 3)
        return { sport, top, leader: top[0] && (await cardsFor([Number(top[0].id)], sport))[top[0].id] }
      }),
    )
  ).filter((board) => board.top.length > 0)
  if (boards.length === 0) return null

  return (
    <section className={`container scroll-reveal ${styles.section}`} aria-labelledby="month-top-title">
      <div className={styles.head}>
        <h2 id="month-top-title" className={styles.title}>
          Ayın ən yaxşıları
        </h2>
        <Link href="/leaderboard?period=month" className={styles.all}>
          Reytinqə bax <Icon name="next" size={16} />
        </Link>
      </div>
      <div className={styles.boards}>
        {boards.map(({ sport, top, leader }) => (
          <Link key={sport} href={`/leaderboard?sport=${sport}&period=month`} className={styles.board} data-sport={sport} data-spotlight>
            <h3 className={styles.sport}>
              <SportIcon sport={sport} size={20} /> {SPORT_LABELS[sport]}
            </h3>
            <ol className={styles.list}>
              {top.map((player, index) => (
                <li key={player.id} className={styles.row}>
                  {/* The row below names them, so the picture stays silent. */}
                  {index === 0 && leader?.card && (
                    <div className={styles.card} aria-hidden="true">
                      <SmallCard player={leader} card={leader.card} />
                    </div>
                  )}
                  <span className={`${styles.rank} ${styles[`rank${index + 1}`]}`}>{index + 1}</span>
                  <span className={styles.name}>{player.name}</span>
                  <span className={styles.points}>{player.record.points} xal</span>
                </li>
              ))}
            </ol>
          </Link>
        ))}
      </div>
    </section>
  )
}
