import Link from 'next/link'

import { SportIcon } from '@/components/games/bits'
import { buttonClass } from '@/components/ui/button'
import { RollText } from '@/components/ui/RollText'
import { ScrollWords } from '@/components/ui/ScrollWords'
import styles from './ClosingCta.module.css'

/** Last thing on the home page: one bold invitation to start a game, with the three balls floating. */
export function ClosingCta({ gamesAnchor }: { gamesAnchor: string }) {
  return (
    <section className={`container scroll-reveal ${styles.wrap}`} aria-labelledby="cta-title">
      {/* A floodlight follows the pointer (data-spotlight), the balls drift (data-parallax) and the
          words light up as the band scrolls in (data-words). All from MotionLayer. */}
      <div className={styles.band} data-spotlight data-parallax data-words>
        <div className={styles.balls} aria-hidden="true">
          {['football', 'basketball', 'tennis'].map((sport, index) => (
            <span key={sport} className={styles.ball} data-depth={[30, 46, 22][index]}>
              <SportIcon sport={sport} size={56} />
            </span>
          ))}
        </div>
        <h2 id="cta-title" className={styles.title}>
          <ScrollWords text="Komandanı yığ, oyuna gəl" />
        </h2>
        <p className={styles.text}>
          <ScrollWords text="Oyun yarat, dostlarını linklə çağır və meydançada görüş." />
        </p>
        <div className={styles.actions}>
          <Link href="/games/new" className={buttonClass('accent', 'lg')} data-magnetic>
            <RollText text="Oyun yarat" />
          </Link>
          <a href={`#${gamesAnchor}`} className={buttonClass('outlineLight', 'lg')}>
            Açıq oyunlara bax
          </a>
        </div>
      </div>
    </section>
  )
}
