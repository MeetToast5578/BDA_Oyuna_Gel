import Link from 'next/link'

import { buttonClass } from '@/components/ui/button'
import styles from './ClosingCta.module.css'

/** Last thing on the home page: one invitation to start a game, on a flat ink band. */
export function ClosingCta({ gamesAnchor }: { gamesAnchor: string }) {
  return (
    <section className={`container ${styles.wrap}`} aria-labelledby="cta-title">
      <div className={styles.band}>
        <div className={styles.copy}>
          <h2 id="cta-title" className={styles.title}>
            Komandanı yığ, oyuna gəl
          </h2>
          <p className={styles.text}>Oyun yarat, dostlarını linklə çağır və meydançada görüş.</p>
        </div>
        <div className={styles.actions}>
          <Link href="/games/new" className={buttonClass('accent', 'lg')}>
            Oyun yarat
          </Link>
          <a href={`#${gamesAnchor}`} className={buttonClass('outlineLight', 'lg')}>
            Açıq oyunlara bax
          </a>
        </div>
      </div>
    </section>
  )
}
