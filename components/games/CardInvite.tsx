'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'

import { buttonClass } from '@/components/ui/button'
import detail from './GameDetail.module.css'
import styles from './MvpVote.module.css'

const KEY = 'oyuna-card-invite'
const never = () => () => {}
const answeredBefore = () => {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    // Storage blocked: an invitation that can't remember its answer would come back every time.
    return true
  }
}

/**
 * Invites a player to make their card, on a game whose result just counted for them, until they answer
 * once. shortcut: the answer is kept in this browser only; save it on the account if people see it twice.
 */
export function CardInvite() {
  const before = useSyncExternalStore(never, answeredBefore, () => true)
  const [answered, setAnswered] = useState(false)
  if (before || answered) return null

  function answer() {
    localStorage.setItem(KEY, '1')
    setAnswered(true)
  }

  return (
    <section className={detail.panel} aria-labelledby="card-invite-title">
      <h2 id="card-invite-title" className={detail.panelLabel}>
        Oyunçu kartınız hazırdır
      </h2>
      <p className={styles.note}>Nəticəniz təsdiqləndi. Reytinqiniz və nəticələriniz olan kartı yaradın, dostlarınızla paylaşın.</p>
      <p className={styles.inviteActions}>
        <Link href="/profile#oyuncu-karti" className={buttonClass('primary', 'md')} onClick={answer}>
          Kartıma bax
        </Link>
        <button type="button" className={buttonClass('outlineDark', 'md')} onClick={answer}>
          İndi yox
        </button>
      </p>
    </section>
  )
}
