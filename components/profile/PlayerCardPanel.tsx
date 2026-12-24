'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

import detail from '@/components/games/GameDetail.module.css'
import { buttonClass } from '@/components/ui/button'
import form from '@/components/ui/form.module.css'
import { ApiError, patchJson } from '@/lib/api-client'
import type { MyProfile } from '@/lib/api-types'
import { CARD_POSITIONS, cardLevel, gamesToNextLevel } from '@/lib/player-card'
import styles from './PlayerCard.module.css'

/**
 * "Oyunçu kartım" on "Profilim": the owner turns the card on and picks position, number and home
 * pitch; everything else on it (games, attendance, rating, level) the platform counts. Once saved,
 * shows the card and downloads it as an Instagram post or story.
 */
export function PlayerCardPanel({
  userId,
  card,
  venues,
  played,
}: {
  userId: string
  card: MyProfile['card']
  venues: { id: number; name: string }[]
  played: number
}) {
  const router = useRouter()
  const id = useId()
  const [enabled, setEnabled] = useState(card.enabled)
  const [position, setPosition] = useState(card.position ?? '')
  const [number, setNumber] = useState(card.number?.toString() ?? '')
  const [arenaId, setArenaId] = useState(card.arenaId?.toString() ?? '')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  // Bumped after a save so the preview reloads; 0 on first render keeps server and client HTML equal.
  const [version, setVersion] = useState(0)
  const [savedOn, setSavedOn] = useState(card.enabled)

  const level = cardLevel(played)
  const next = gamesToNextLevel(played)
  const image = (format: 'post' | 'story', extra = '') => `/api/v1/users/${userId}/card?format=${format}${extra}`

  async function save() {
    setPending(true)
    setStatus('')
    try {
      await patchJson('/api/v1/me', {
        cardEnabled: enabled,
        cardPosition: position || null,
        cardNumber: number.trim() ? Number(number) : null,
        cardArenaId: arenaId ? Number(arenaId) : null,
      })
      setSavedOn(enabled)
      setVersion(Date.now())
      setStatus('Yadda saxlanıldı')
      router.refresh()
    } catch (error) {
      setStatus(error instanceof ApiError ? error.message : 'Yadda saxlamaq alınmadı, yenidən yoxlayın')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className={`${detail.panel} fade`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={detail.panelLabel}>
        Oyunçu kartım
      </h2>
      <div className={styles.panel}>
        <div className={styles.form}>
          <label className={form.check}>
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            <span>
              <strong>Oyunçu kartımı yarat.</strong> Adınız, şəkliniz və statistikanız kartda görünəcək; kartdakı QR kod profilinizi açır.
            </span>
          </label>

          <div className={styles.fields}>
            <div className={form.field}>
              <label className={form.label} htmlFor={`${id}-position`}>
                Mövqe
              </label>
              <select id={`${id}-position`} className={form.input} value={position} onChange={(event) => setPosition(event.target.value as typeof position)}>
                <option value="">Seçilməyib</option>
                {CARD_POSITIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={form.field}>
              <label className={form.label} htmlFor={`${id}-number`}>
                Nömrə (1–99)
              </label>
              <input
                id={`${id}-number`}
                className={form.input}
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                value={number}
                onChange={(event) => setNumber(event.target.value)}
              />
            </div>
            <div className={form.field}>
              <label className={form.label} htmlFor={`${id}-arena`}>
                Sevdiyim meydan
              </label>
              <select id={`${id}-arena`} className={form.input} value={arenaId} onChange={(event) => setArenaId(event.target.value)}>
                <option value="">Seçilməyib</option>
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>
                    {venue.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className={styles.hint}>
            Səviyyəniz: <strong>{level.label}</strong> ({played} oyun)
            {next ? ` · ${next.label} üçün ${next.games} oyun qalıb.` : ' · ən yüksək səviyyə.'} Oyun sayını, iştirakı və reytinqi yalnız platforma hesablayır; gəlmədiyiniz və başqa heç kimin oynamadığı oyunlar sayılmır.
          </p>

          <div className={styles.actions}>
            <button type="button" className={buttonClass('primary', 'md')} onClick={save} disabled={pending}>
              {pending ? 'Saxlanılır…' : 'Yadda saxla'}
            </button>
            <span className={styles.hint} aria-live="polite">
              {status}
            </span>
          </div>

          {savedOn && (
            <div className={styles.actions}>
              <a className={buttonClass('outlinePrimary', 'md')} href={image('post', '&download=1')} download>
                Instagram post (1080×1350)
              </a>
              <a className={buttonClass('outlinePrimary', 'md')} href={image('story', '&download=1')} download>
                Story (1080×1920)
              </a>
            </div>
          )}
        </div>

        {savedOn && (
          <div className={styles.preview}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a generated PNG, never resized by next/image */}
            <img src={image('post', `&v=${version}`)} alt="Oyunçu kartınızın önizləməsi" width={1080} height={1350} />
          </div>
        )}
      </div>
    </section>
  )
}
