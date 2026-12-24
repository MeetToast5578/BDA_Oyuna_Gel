import Image from 'next/image'
import type { CSSProperties } from 'react'

import { initialsOf } from '@/lib/game-backend'
import type { ClubLook } from '@/lib/teams'
import styles from './Teams.module.css'

/** A club's badge: its logo, or its initials on its own colour (its sport's, for a club without one). Decorative: the name stands beside it. */
export function ClubCrest({ name, sport, look, size }: { name: string; sport: string; look?: ClubLook; size: number }) {
  return (
    <span
      className={styles.crest}
      data-sport={sport}
      aria-hidden="true"
      style={{ width: size, height: size * 1.12, fontSize: size * 0.36, '--crest': look?.color ?? undefined, '--crest-ink': look?.color ? (look.accent ?? undefined) : undefined } as CSSProperties}
    >
      {look?.logoUrl ? <Image src={look.logoUrl} alt="" width={size} height={size} sizes={`${size}px`} /> : initialsOf(name)}
    </span>
  )
}
