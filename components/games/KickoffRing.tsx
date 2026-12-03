'use client'

import { useSyncExternalStore } from 'react'

import styles from './KickoffRing.module.css'

const MINUTE = 60_000
/** The ring shows only in the last day before kick-off, and empties over the last six hours. */
const SHOW_WITHIN = 24 * 60 * MINUTE
const RING_WINDOW = 6 * 60 * MINUTE
const TICK = 30_000

export type KickoffState = { kind: 'later' | 'soon' | 'live'; fraction: number; label: string }

/** What the ring shows `start - now` before kick-off; null when kick-off is more than a day away. */
export function kickoffState(start: number, now: number): KickoffState | null {
  const left = start - now
  if (Number.isNaN(left) || left > SHOW_WITHIN) return null
  if (left <= 0) return { kind: 'live', fraction: 0, label: 'Oyun başladı' }
  const minutes = Math.ceil(left / MINUTE)
  const fraction = Math.min(1, left / RING_WINDOW)
  if (minutes <= 60) return { kind: 'soon', fraction, label: `Tezliklə · ${minutes} dəq qalıb` }
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return { kind: 'later', fraction, label: rest ? `${hours} saat ${rest} dəq qalıb` : `${hours} saat qalıb` }
}

// A clock that ticks every 30 seconds. The server has no "now", so the ring renders after hydration.
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, TICK)
  return () => clearInterval(timer)
}
const readClock = () => Math.floor(Date.now() / TICK) * TICK
const serverClock = () => null

const R = 18
const CIRCUMFERENCE = 2 * Math.PI * R

/** Time left to kick-off as a ring that empties; amber and pulsing in the last hour, green once live. */
export function KickoffRing({ startsAt }: { startsAt: string | null }) {
  const now = useSyncExternalStore(subscribe, readClock, serverClock)
  if (now === null || !startsAt) return null
  const state = kickoffState(Date.parse(startsAt), now)
  if (!state) return null

  return (
    <p className={styles.ring} data-kind={state.kind}>
      <svg viewBox="0 0 44 44" width="40" height="40" aria-hidden="true" focusable="false">
        <circle className={styles.track} cx="22" cy="22" r={R} />
        <circle
          className={styles.progress}
          cx="22"
          cy="22"
          r={R}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - state.fraction)}
        />
      </svg>
      <span className={styles.label}>
        {state.kind !== 'later' && <span className={styles.pulse} aria-hidden="true" />}
        {state.label}
      </span>
    </p>
  )
}
