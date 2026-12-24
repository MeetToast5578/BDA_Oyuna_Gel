'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from 'react'

import { ProgressBar } from '@/components/games/bits'
import detail from '@/components/games/GameDetail.module.css'
import { buttonClass } from '@/components/ui/button'
import { Icon } from '@/components/ui/Icon'
import form from '@/components/ui/form.module.css'
import { ApiError, patchJson } from '@/lib/api-client'
import type { MyProfile } from '@/lib/api-types'
import type { CardFacts } from '@/lib/card-facts'
import { CARD_POSITIONS, cardLevel, cardSubline, gamesToNextLevel, parseCardUpdate, positionOf } from '@/lib/player-card'
import { CardFace } from './CardFace'
import { expireSession } from '@/lib/session-actions'
import styles from './PlayerCard.module.css'

const never = () => () => {}
const canShareImage = () => Boolean(navigator.canShare?.({ files: [new File([], 'kart.png', { type: 'image/png' })] }))

/**
 * "Oyunçu kartım" on "Profilim": the owner turns the card on and picks position, number and home
 * pitch; everything else on it (games, attendance, rating, level) the platform counts. The card
 * beside the form follows every choice; once saved it can be shared or downloaded.
 */
export function PlayerCardPanel({
  userId,
  card,
  venues,
  played,
  preview,
}: {
  userId: string
  card: MyProfile['card']
  venues: { id: number; name: string }[]
  played: number
  /** The saved card's content, or null when the account's name can't go on one. */
  preview: { facts: CardFacts; photo: string | null; logo: string | null; qr: string } | null
}) {
  const [, startRefresh] = useTransition()
  const id = useId()
  const [enabled, setEnabled] = useState(card.enabled)
  const [position, setPosition] = useState(card.position ?? '')
  const [number, setNumber] = useState(card.number?.toString() ?? '')
  const [arenaId, setArenaId] = useState(card.arenaId?.toString() ?? '')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  const current = `${enabled}-${position}-${number.trim()}-${arenaId}`
  const [saved, setSaved] = useState({ on: card.enabled, choices: current })
  const changed = saved.choices !== current
  const [sharing, setSharing] = useState(false)
  const [shareStatus, setShareStatus] = useState('')
  const readyFile = useRef<{ url: string; file: File } | null>(null)
  const canShare = useSyncExternalStore(never, canShareImage, () => false)

  // The page streams in after the browser has looked for the link's #oyuncu-karti.
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (window.location.hash === '#oyuncu-karti') section.current?.scrollIntoView()
  }, [])

  const level = cardLevel(played)
  const next = gamesToNextLevel(played)
  // The choices are in the address, so a saved change is never answered with the picture cached before it.
  const image = (format: 'post' | 'story', extra = '') => `/api/v1/users/${userId}/card?format=${format}&v=${encodeURIComponent(saved.choices)}${extra}`

  const typed = parseCardUpdate({ cardNumber: number.trim() })
  const facts = preview && {
    ...preview.facts,
    number: typed.ok ? (typed.value.cardNumber ?? null) : null,
    subline: cardSubline(preview.facts, positionOf(position)?.label, venues.find((venue) => String(venue.id) === arenaId)?.name),
  }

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
      setSaved({ on: enabled, choices: current })
      setShareStatus('')
      setStatus('Yadda saxlanıldı')
      // Re-renders the page too, with the card's own facts fresh.
      startRefresh(() => expireSession())
    } catch (error) {
      setStatus(error instanceof ApiError ? error.message : 'Yadda saxlamaq alınmadı, yenidən yoxlayın')
    } finally {
      setPending(false)
    }
  }

  async function share() {
    setSharing(true)
    setShareStatus('')
    try {
      const url = image('post')
      if (readyFile.current?.url !== url) {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`Card image: ${response.status}`)
        readyFile.current = { url, file: new File([await response.blob()], 'oyunagel-kart.png', { type: 'image/png' }) }
      }
      await navigator.share({ files: [readyFile.current.file] })
    } catch (error) {
      const reason = error instanceof DOMException ? error.name : ''
      // A phone opens its share sheet only right after a tap; a slow picture can miss that, and is ready for the next one.
      if (reason === 'NotAllowedError') setShareStatus('Kart hazırdır, paylaşmaq üçün bir də toxunun')
      // AbortError: they closed the sheet.
      else if (reason !== 'AbortError') setShareStatus('Kartı paylaşmaq alınmadı, yenidən yoxlayın')
    } finally {
      setSharing(false)
    }
  }

  return (
    <section ref={section} id="oyuncu-karti" className={`${detail.panel} fade`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={detail.panelLabel}>
        Oyunçu kartım
      </h2>
      <div className={styles.panel}>
        <div className={styles.form}>
          <label className={form.check}>
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            <span>
              <strong>Oyunçu kartımı yarat.</strong> Adınız, şəkliniz və statistikanız kartda görünəcək; kart profilinizdə, reytinqdə, oyun və komanda səhifələrində göstərilir, QR kodu isə profilinizi açır.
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

          {preview && preview.facts.sport !== 'football' && position && <p className={styles.hint}>Mövqe yalnız futbol kartında görünür.</p>}
          {!preview && <p className={styles.hint}>Bu ad kart üçün uyğun deyil. Profilinizdə real adınızı yazın.</p>}

          <div className={styles.level}>
            <p className={styles.levelText}>
              <span>
                <strong>{level.label}</strong> · {played} oyun
              </span>
              <span>{next ? `${next.label} üçün ${next.games} oyun qalıb` : 'Ən yüksək səviyyə'}</span>
            </p>
            <ProgressBar value={played} max={next ? played + next.games : played} label={next ? `${next.label} səviyyəsinə: ${played}/${played + next.games} oyun` : 'Ən yüksək səviyyə'} className={styles.levelBar} />
          </div>
          <p className={styles.hint}>
            Oyun sayını, iştirakı və reytinqi yalnız platforma hesablayır; gəlmədiyiniz və başqa heç kimin oynamadığı oyunlar sayılmır.
          </p>

          <div className={styles.actions}>
            <button type="button" className={buttonClass('primary', 'md')} onClick={save} disabled={pending}>
              {pending ? 'Saxlanılır…' : 'Yadda saxla'}
            </button>
            <span className={styles.hint} aria-live="polite">
              {status}
            </span>
          </div>

          {saved.on && changed && <p className={styles.hint}>Dəyişiklikləri paylaşmaq üçün əvvəlcə yadda saxlayın.</p>}
          {saved.on && preview && !changed && (
            <div className={styles.actions}>
              {canShare && (
                <button type="button" className={buttonClass('primary', 'md')} onClick={share} disabled={sharing}>
                  <Icon name="share" size={18} />
                  {sharing ? 'Hazırlanır…' : 'Kartı paylaş'}
                </button>
              )}
              <a className={buttonClass('outlinePrimary', 'md')} href={image('post', '&download=1')} download>
                Instagram post (1080×1350)
              </a>
              <a className={buttonClass('outlinePrimary', 'md')} href={image('story', '&download=1')} download>
                Story (1080×1920)
              </a>
              <span className={styles.hint} aria-live="polite">
                {shareStatus}
              </span>
            </div>
          )}
        </div>

        {preview && facts && (
          <div className={styles.face} role="img" aria-label="Oyunçu kartınızın önizləməsi">
            <CardFace facts={facts} ball={`/icons/sport-${facts.sport}.webp`} photo={preview.photo} logo={preview.logo} qr={preview.qr} />
          </div>
        )}
      </div>
    </section>
  )
}
