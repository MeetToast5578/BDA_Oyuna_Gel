'use client'

import { useId, useState } from 'react'

import { ApiError, apiFetch } from '@/lib/api-client'
import type { MvpBallot } from '@/lib/mvp'
import { Avatar } from './bits'
import detail from './GameDetail.module.css'
import styles from './MvpVote.module.css'

/**
 * "MVP seç": the players of a game that has started pick its best player, one vote each, changeable
 * for a week. The votes are counted on the player's card, the game's page names the winner once voting
 * closes, and nobody sees who voted for whom.
 */
export function MvpVote({ gameId, initial }: { gameId: string; initial: MvpBallot }) {
  const id = useId()
  const [ballot, setBallot] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function vote(candidateId: number) {
    if (busy || candidateId === ballot.myVote) return
    setBusy(true)
    setMessage('')
    try {
      setBallot(await apiFetch<MvpBallot>(`/api/v1/games/${gameId}/mvp`, { method: 'PUT', body: JSON.stringify({ candidateId }) }))
      setMessage('Səsiniz qeydə alındı')
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : 'Səsi yadda saxlamaq alınmadı, yenidən yoxlayın')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={detail.panel} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={detail.panelLabel}>
        Oyunun ən yaxşısı (MVP)
      </h2>
      <p className={styles.note}>
        Kim daha yaxşı oynadı?{' '}
        {ballot.resultPublic
          ? 'Səsiniz oyunçu kartındakı MVP sayına əlavə olunur, səsvermə bitəndə qalib bu səhifədə görünür; kimin kimə səs verdiyini heç kim görmür.'
          : 'Səsiniz yalnız oyunçu kartındakı MVP sayına əlavə olunur; kimin kimə səs verdiyini heç kim görmür.'}
      </p>
      <ul className={styles.list}>
        {ballot.candidates.map((candidate) => (
          <li key={candidate.id}>
            <button type="button" className={styles.choice} aria-pressed={ballot.myVote === candidate.id} disabled={busy} onClick={() => vote(candidate.id)}>
              <Avatar person={candidate} size={32} decorative />
              <span className={styles.name}>{candidate.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.note} aria-live="polite">
        {message}
      </p>
    </section>
  )
}
