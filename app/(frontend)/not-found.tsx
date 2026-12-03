import Link from 'next/link'

import { ToplariPartlat } from '@/components/games/ToplariPartlat'
import { BallMascot, HoopGame } from '@/components/site/NotFoundPlay'
import { buttonClass } from '@/components/ui/button'
import styles from '@/components/site/NotFound.module.css'

/** The site's 404: a ball whose eyes follow you, and a little court to throw the balls around on. */
export default function NotFound() {
  return (
    <div className={`container ${styles.page}`}>
      <BallMascot />
      <div className={styles.copy}>
        <h1 className={styles.title}>Səhifə tapılmadı</h1>
        <p className={styles.text}>Axtardığınız oyun və ya səhifə mövcud deyil, ya da silinib.</p>
      </div>
      <Link href="/" className={buttonClass('primary', 'md')} data-magnetic>
        Ana səhifəyə qayıt
      </Link>
      <ToplariPartlat />
      <HoopGame />
    </div>
  )
}
