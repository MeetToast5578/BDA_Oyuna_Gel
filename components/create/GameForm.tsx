'use client'

import { trackAction } from '@/lib/analytics'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'

import { apiFetch, ApiError, patchJson, postJson } from '@/lib/api-client'
import type { CreateGameRequest, CurrentUser, GameCard as GameCardData, GameDetail, Venue } from '@/lib/api-types'
import {
  addDays,
  DATE_FORMATS,
  formatDateInput,
  formatDateText,
  formatTimeInput,
  formatTimeText,
  parseDateText,
  parseTimeText,
  TIME_FORMATS,
  type DateFormat,
  type TimeFormat,
} from '@/lib/date-input'
import {
  BAKU_UTC_OFFSET,
  formatBakuDateKey,
  formatBakuShortDate,
  formatBakuTime,
  LEVEL_LABELS,
  MIN_MAX_PLAYERS,
  normalizePhone,
  normalizeVenue,
  parseGroupLink,
  PLAYER_COUNT_STEP,
  repeatDateKey,
  SPORT_META,
} from '@/lib/game-backend'
import { formatLocalPhone, PHONE_ERROR, PHONE_PREFIX } from '@/lib/phone'
import { phoneSource, type PhoneSource } from '@/lib/profile-form'
import { loginHref } from '@/lib/safe-redirect'
import type { ClubOption } from '@/lib/teams'
import { expireSession } from '@/lib/session-actions'
import { Avatar, LevelBars, SportIcon } from '@/components/games/bits'
import { GameCard } from '@/components/games/GameCard'
import { LEVEL_OPTIONS, SPORT_LABELS, SPORT_ORDER } from '@/components/games/sports'
import { buttonClass } from '@/components/ui/button'
import form from '@/components/ui/form.module.css'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { PhoneProfileNote } from '@/components/ui/PhoneProfileNote'
import { PlayerPicker, type FoundPlayer } from '@/components/games/PlayerPicker'
import invitesStyles from '@/components/games/Invites.module.css'
import danger from '@/components/ui/danger.module.css'
import styles from './GameForm.module.css'
import pickers from './Pickers.module.css'
import { CalendarPopover, TimePopover } from './Pickers'
import { TeamSheet } from './TeamSheet'
import { VenuePicker } from './VenuePicker'

/** One-tap answers: when most games here kick off, and the usual players a side in each sport. */
const EVENING = ['18:00', '19:00', '20:00', '21:00', '22:00']
const TEAM_SIZES: Record<string, number[]> = { football: [5, 6, 7, 11], basketball: [3, 4, 5], tennis: [1, 2] }
const NO_VENUE = normalizeVenue({ name: 'Meydança' })

type Field = 'hostPhone' | 'venue' | 'date' | 'time' | 'currentCount' | 'maxCount' | 'title' | 'groupLink'
type Errors = Partial<Record<Field, string>>

const MAX_COUNT_ERROR = 'Maksimum iştirakçı sayı cüt olmalı və bu idman növünün limitini keçməməlidir.'
const GROUP_LINK_ERROR = 'WhatsApp (chat.whatsapp.com/…) və ya Telegram (t.me/…) qrup linki daxil edin.'
const CURRENT_COUNT_ERROR = 'Mövcud iştirakçı sayı ən azı 1 (siz) olmalı və maksimumdan az olmalıdır.'

/** API error codes of `POST /api/v1/games` → the field they belong to and an Azerbaijani message. */
const API_ERRORS: Record<string, { field?: Field; message: string }> = {
  INVALID_VENUE: { field: 'venue', message: 'Meydança seçin.' },
  VENUE_NOT_FOUND: { field: 'venue', message: 'Meydança tapılmadı. Başqa meydança seçin.' },
  VENUE_SPORT_MISMATCH: { field: 'venue', message: 'Bu meydançada seçilmiş idman növü oynanmır.' },
  INVALID_DATE: { field: 'date', message: 'Tarix və saatı daxil edin.' },
  DATE_IN_PAST: { field: 'time', message: 'Oyunun vaxtı gələcəkdə olmalıdır.' },
  DATE_TOO_FAR: { field: 'date', message: 'Oyunu ən çox bir il irəlidən təyin etmək olar.' },
  TOO_MANY_GAMES: { message: 'Eyni anda ən çox 20 qarşıdan gələn oyununuz ola bilər. Əvvəlcə birini silin.' },
  INVALID_MAX_COUNT: { field: 'maxCount', message: MAX_COUNT_ERROR },
  INVALID_CURRENT_COUNT: { field: 'currentCount', message: CURRENT_COUNT_ERROR },
  INVALID_PHONE: { field: 'hostPhone', message: PHONE_ERROR },
  INVALID_GROUP_LINK: { field: 'groupLink', message: GROUP_LINK_ERROR },
  PHONE_REQUIRED: { field: 'hostPhone', message: 'Telefon nömrənizi yazın.' },
  MAX_COUNT_BELOW_PLAYERS: { field: 'maxCount', message: 'Oyunda artıq bu qədər oyunçu var — limiti aşağı sala bilməzsiniz.' },
  NOT_GAME_HOST: { message: 'Yalnız oyunun təşkilatçısı bu oyunu dəyişə bilər.' },
  GAME_STARTED: { message: 'Oyun artıq başlayıb — onu dəyişmək və ya silmək mümkün deyil.' },
  NOT_A_MEMBER: { message: 'Seçilən komandanın üzvü olmayan oyunçu həmin tərəfdədir. Ev sahibi komandada isə siz üzv olmalısınız.' },
  TEAM_SPORT_MISMATCH: { message: 'Seçilən komanda bu idman növünü oynamır.' },
  SAME_TEAM: { message: 'A və B komandaları eyni ola bilməz.' },
  TEAM_NOT_FOUND: { message: 'Komanda tapılmadı.' },
  GAME_NOT_FOUND: { message: 'Oyun tapılmadı.' },
  INVALID_SPORT: { message: 'İdman növünü seçin.' },
  INVALID_LEVEL: { message: 'Oyun səviyyəsini seçin.' },
}

/** Smallest legal "maksimum" for a game: even, and never below the players already in it. */
function minMaxFor(currentCount: number) {
  return Math.max(MIN_MAX_PLAYERS, Math.ceil(currentCount / PLAYER_COUNT_STEP) * PLAYER_COUNT_STEP)
}

function venueOffers(venue: Venue, sport: string) {
  return venue.sportTypes.length === 0 || venue.sportTypes.includes(sport)
}

/** Whether a Baku-local date ("2026-09-19") and time ("19:30") has already passed. */
function hasPassed(date: string, time: string) {
  return new Date(`${date}T${time}:00${BAKU_UTC_OFFSET}`).getTime() <= Date.now()
}

/** A row of one-tap answers; the field beside it still takes any other. */
function QuickPicks({
  label,
  options,
  value,
  onPick,
}: {
  label: string
  options: { value: string; label: string; above?: string; name?: string; disabled?: boolean }[]
  value: string
  onPick: (value: string) => void
}) {
  return (
    <div className={styles.quick} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.quickPick}
          aria-pressed={option.value === value}
          aria-label={option.name}
          disabled={option.disabled}
          onClick={() => onPick(option.value)}
        >
          {option.above && <span className={styles.quickAbove}>{option.above}</span>}
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** − value + control for a player count. The <output> announces each new value to screen readers. */
function Stepper({
  id,
  value,
  min,
  max,
  step,
  onChange,
  describedBy,
}: {
  id: string
  value: number
  min: number
  max: number
  step: number
  onChange: (next: number) => void
  describedBy?: string
}) {
  return (
    <div className={styles.stepper}>
      <button
        type="button"
        className={styles.stepButton}
        onClick={() => onChange(value - step)}
        disabled={value - step < min}
        aria-label={`${step} nəfər azalt`}
      >
        <Icon name="minus" size={18} />
      </button>
      <output id={id} className={styles.stepValue} aria-describedby={describedBy}>
        {value}
      </output>
      <button
        type="button"
        className={styles.stepButton}
        onClick={() => onChange(value + step)}
        disabled={value + step > max}
        aria-label={`${step} nəfər artır`}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  )
}

/**
 * "Yeni oyun yarat": the questions in the order a host thinks of them, beside the card players will see,
 * which fills in as they are answered. All form state lives here, so sport and level have one source of truth.
 */
export function GameForm({
  user,
  today,
  initialSport,
  initialVenue,
  game,
  template,
  teams = [],
  recentVenues = [],
}: {
  user: CurrentUser
  today: string
  initialSport?: string
  /** "Burada oyun yarat" on a venue's page: that venue, already chosen. */
  initialVenue?: Venue
  /** Set to edit that game instead of creating one. Only its host ever gets this far. */
  game?: GameDetail
  /** "Bu oyunu təkrarla": a new game starting from this one's settings, a week (or more) later. */
  template?: GameDetail
  /** The clubs a side can be given: all with members, `mine` where the host is a member. */
  teams?: ClubOption[]
  /** Where this host last created games. */
  recentVenues?: Venue[]
}) {
  const editing = game !== undefined
  // What the fields start from: the game being edited, or the one being repeated.
  const base = game ?? template
  const router = useRouter()
  const baseId = useId()
  const ids = Object.fromEntries(
    ['name', 'phone', 'date', 'time', 'current', 'max', 'title', 'venue', 'incomplete', 'homeTeam', 'awayTeam', 'groupLink'].map((key) => [
      key,
      `${baseId}-${key}`,
    ]),
  ) as Record<
    'name' | 'phone' | 'date' | 'time' | 'current' | 'max' | 'title' | 'venue' | 'incomplete' | 'homeTeam' | 'awayTeam' | 'groupLink',
    string
  >

  const [sport, setSport] = useState(
    base?.sport ?? (initialSport && SPORT_ORDER.includes(initialSport) ? initialSport : 'football'),
  )
  const [level, setLevel] = useState(base?.level ?? 'medium')
  // The club on each side, as a club id; "" leaves the side open to anyone.
  const [homeTeam, setHomeTeam] = useState(base?.teams.home?.id ?? '')
  const [awayTeam, setAwayTeam] = useState(base?.teams.away?.id ?? '')
  // People the host named to invite, each to a side. Sent with the game; nothing is invited before it is saved.
  const [pickerOpen, setPickerOpen] = useState(false)
  const [invitees, setInvitees] = useState<{ player: FoundPlayer; side: 'home' | 'away' }[]>([])
  // The side the host plays on, with their guests. Chosen when creating; an edit keeps it (the host moves like anyone).
  const [hostSide, setHostSide] = useState<'home' | 'away'>(base?.hostSide ?? 'home')
  // Read once: afterwards the person opens and closes the section themselves.
  const [optionalOpen] = useState(() => Boolean(base?.teams.home || base?.teams.away))
  const [venue, setVenue] = useState<Venue | null>(base?.venue ?? initialVenue ?? null)
  // Date and time are kept as typed; the API values ("2026-09-19", "19:30") are derived from the text
  // and the chosen format, so switching format or picking an answer just rewrites the text.
  const [dateFormat, setDateFormat] = useState<DateFormat>('dd.mm.yyyy')
  const [dateText, setDateText] = useState(() =>
    formatDateText(game?.startsAt ? formatBakuDateKey(new Date(game.startsAt)) : template?.startsAt ? repeatDateKey(template.startsAt, today) : today, 'dd.mm.yyyy'),
  )
  const [timeFormat, setTimeFormat] = useState<TimeFormat>('24h')
  const [timeText, setTimeText] = useState(() =>
    base?.startsAt ? (formatBakuTime(base.startsAt) ?? '') : '',
  )
  const date = parseDateText(dateText, dateFormat) ?? ''
  const time = parseTimeText(timeText, timeFormat) ?? ''
  // Which popover is open, and whether it was opened from its button (so focus moves into it).
  const [picker, setPicker] = useState<{ field: 'date' | 'time'; fromButton: boolean } | null>(null)
  const dateField = useRef<HTMLDivElement>(null)
  const timeField = useRef<HTMLDivElement>(null)
  const dateButton = useRef<HTMLButtonElement>(null)
  const timeButton = useRef<HTMLButtonElement>(null)
  // The host is the first player, so at least one spot is taken.
  // Both counts are set with − / + steppers only, so they are always in range: current from 1 to
  // maxCount − 1, max even and within the sport's limit.
  // When editing, the count is whoever has joined by now and is not the host's to set.
  const [currentCount, setCurrentCount] = useState(game?.currentCount ?? 1)
  const [maxCount, setMaxCount] = useState(() => base?.maxCount ?? SPORT_META[sport].defaultPlayers)
  const sportMax = SPORT_META[sport].maxPlayers
  // The host stands on one side, so that side's club must be one of theirs; the other side may be any club of the sport.
  const clubsOfSport = teams.filter((team) => team.sport === sport)
  const choicesFor = (side: 'home' | 'away') =>
    clubsOfSport.filter(
      (team) =>
        team.id !== (side === 'home' ? awayTeam : homeTeam) &&
        (side !== hostSide || team.mine || team.id === (side === 'home' ? homeTeam : awayTeam)),
    )
  const sideLabels = {
    home: clubsOfSport.find((team) => team.id === homeTeam)?.name ?? 'A komandası',
    away: clubsOfSport.find((team) => team.id === awayTeam)?.name ?? 'B komandası',
  }
  const homeChoices = choicesFor('home')
  const awayChoices = choicesFor('away')
  const minMaxCount = editing ? minMaxFor(currentCount) : MIN_MAX_PLAYERS
  // Only the digits after the fixed +994 prefix, formatted as "77 538 60 04".
  const [hostPhone, setHostPhone] = useState(formatLocalPhone(game?.host.phone ?? user.phoneNumber ?? ''))
  // Creating remembers the number on the profile (see PhoneProfileNote); editing a game's number doesn't.
  const phoneNote: PhoneSource = editing ? 'none' : phoneSource(user.phoneNumber, hostPhone)
  const [savePhone, setSavePhone] = useState(false)
  const [title, setTitle] = useState(base?.title ?? '')
  const [groupLink, setGroupLink] = useState(base?.groupLink ?? '')

  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [sportNotice, setSportNotice] = useState('')
  // Set by the first change anywhere in the form; leaving the page after that asks first.
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    if (!dirty || pending) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, pending])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Named beside the button, in the form's order; formats are checked on submit.
  const missing = [!venue && 'meydança', !dateText.trim() && 'tarix', !timeText.trim() && 'saat', !hostPhone.trim() && 'telefon nömrəsi'].filter(Boolean)

  /** The game as its card will show it, straight from the fields. */
  const defaultTitle = `${SPORT_LABELS[sport]} oyunu`
  const cover =
    game && game.sport === sport && venue?.id === game.venue.id
      ? game.coverImage
      : { thumbnailUrl: venue?.imageUrl ?? SPORT_META[sport].image, fullUrl: '', fallbackUrl: SPORT_META[sport].image }
  const preview: GameCardData = {
    id: 'preview',
    title: title.trim() || defaultTitle,
    sport,
    sportLabel: SPORT_LABELS[sport],
    level,
    levelLabel: LEVEL_LABELS[level],
    // No ids: nothing in the preview is a link.
    venue: { ...(venue ?? NO_VENUE), id: null },
    district: venue?.district ?? null,
    startsAt: null,
    dateLabel: date ? formatBakuShortDate(`${date}T12:00:00${BAKU_UTC_OFFSET}`) : 'Tarix',
    timeLabel: time || 'Saat',
    relativeTimeLabel: '',
    currentCount,
    maxCount,
    remainingSpots: maxCount - currentCount,
    status: 'open',
    teams: { home: homeTeam ? { id: homeTeam, name: sideLabels.home } : null, away: awayTeam ? { id: awayTeam, name: sideLabels.away } : null },
    coverImageUrl: cover.thumbnailUrl,
    coverImage: cover,
    host: { id: null, name: user.fullName, initials: user.initials, avatarUrl: user.avatarUrl },
  }

  function chooseSport(next: string) {
    setSport(next)
    const cleared: string[] = []
    // A club plays one sport, so one of another sport can't stay on a side.
    if (homeTeam && teams.find((team) => team.id === homeTeam)?.sport !== next) {
      setHomeTeam('')
      cleared.push('komanda')
    }
    if (awayTeam && teams.find((team) => team.id === awayTeam)?.sport !== next) {
      setAwayTeam('')
      if (!cleared.includes('komanda')) cleared.push('komanda')
    }
    // A venue that doesn't host the new sport would be rejected by the API.
    if (venue && !venueOffers(venue, next)) {
      setVenue(null)
      cleared.unshift('meydança')
    }
    setSportNotice(cleared.length ? `${SPORT_LABELS[next]} üçün ${cleared.join(' və ')} seçimi sıfırlandı. Yenidən seçin.` : '')
    // Each sport has its own limit (football 22, basketball 10, tennis 4) and usual size (football 10).
    changeMaxCount(SPORT_META[next].defaultPlayers)
  }

  /** "Mövcud iştirakçı sayı" follows the max down when it would no longer leave a free spot. */
  function changeMaxCount(next: number) {
    setMaxCount(editing ? Math.max(next, minMaxFor(currentCount)) : next)
    // While editing, who is in the game is fixed; only the free spots move.
    if (!editing) setCurrentCount((current) => Math.min(current, next - 1))
    setErrors((current) => ({ ...current, maxCount: undefined, currentCount: undefined }))
  }

  function dateError() {
    if (!dateText.trim()) return 'Tarixi yazın və ya təqvimdən seçin.'
    if (!date) return `Tarixi ${DATE_FORMATS[dateFormat].label} formatında yazın.`
    if (date < today) return 'Keçmiş tarix seçilə bilməz.'
  }

  function timeError() {
    if (!timeText.trim()) return 'Saatı yazın və ya seçin.'
    if (!time) return `Saatı ${TIME_FORMATS[timeFormat].example} formatında yazın.`
    if (date && hasPassed(date, time)) return 'Oyunun vaxtı gələcəkdə olmalıdır.'
  }

  /** On leaving a typed field: tidy a valid value into the chosen format ("19.9.26" → "19.09.2026"), else flag it. */
  function tidyDate() {
    if (date) setDateText(formatDateText(date, dateFormat))
    const problem = dateText.trim() ? dateError() : undefined
    if (problem) setErrors((current) => ({ ...current, date: problem }))
  }

  function tidyTime() {
    if (time) setTimeText(time)
    const problem = timeText.trim() ? timeError() : undefined
    if (problem) setErrors((current) => ({ ...current, time: problem }))
  }

  /** Rewrites a valid value in the new format; half-typed text is re-masked so its separators follow too. */
  function changeDateFormat(next: DateFormat) {
    setDateText(date ? formatDateText(date, next) : formatDateInput(dateText, next))
    setDateFormat(next)
    setErrors((current) => ({ ...current, date: undefined }))
  }

  function changeTimeFormat(next: TimeFormat) {
    if (time) setTimeText(formatTimeText(time, next))
    setTimeFormat(next)
    setErrors((current) => ({ ...current, time: undefined }))
  }

  function togglePicker(field: 'date' | 'time') {
    setPicker((current) => (current?.field === field ? null : { field, fromButton: true }))
  }

  function closePicker(refocus: boolean) {
    const button = picker?.field === 'date' ? dateButton.current : timeButton.current
    setPicker(null)
    if (refocus) button?.focus()
  }

  function validate(): Errors {
    const found: Errors = {}
    if (!normalizePhone(`${PHONE_PREFIX}${hostPhone}`)) {
      found.hostPhone = hostPhone.trim() ? PHONE_ERROR : 'Telefon nömrənizi yazın.'
    }
    if (!venue?.id) found.venue = 'Meydança seçin.'
    if (parseGroupLink(groupLink) === undefined) found.groupLink = GROUP_LINK_ERROR
    const dateProblem = dateError()
    if (dateProblem) found.date = dateProblem
    const timeProblem = timeError()
    if (timeProblem) found.time = timeProblem
    return found
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) {
      // Submit is a discrete event, so React has committed the error state by the next frame.
      const formElement = event.currentTarget
      requestAnimationFrame(() => formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const body: CreateGameRequest = {
      sport,
      level,
      venueId: Number(venue!.id),
      scheduledDate: date,
      scheduledTime: time,
      currentCount,
      maxCount,
      hostPhone: `${PHONE_PREFIX} ${hostPhone}`,
      homeTeamId: homeTeam ? Number(homeTeam) : null,
      awayTeamId: awayTeam ? Number(awayTeam) : null,
      ...(editing ? {} : { hostSide }),
      ...(!editing && invitees.length > 0 ? { invites: invitees.map(({ player, side }) => ({ userId: Number(player.id), side })) } : {}),
      ...(title.trim() ? { title: title.trim() } : {}),
      // Sent even when empty, so an edit can remove it.
      groupLink: groupLink.trim() || null,
      ...(phoneNote === 'differs' && savePhone ? { saveToProfile: true } : {}),
    }

    setPending(true)
    try {
      const saved = editing
        ? await patchJson<{ game: GameDetail; savedToProfile?: boolean }>(`/api/v1/games/${game.id}`, body)
        : await postJson<{ game: GameDetail; savedToProfile?: boolean }>('/api/v1/games', body)
      // The number is the profile's now: the header and the next form must not keep the old one.
      if (!editing) trackAction('game_created', saved.game.sport)
      if (saved.savedToProfile) await expireSession()
      router.push(`/games/${saved.game.id}`)
      router.refresh()
    } catch (err) {
      setPending(false)
      if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') {
        router.push(loginHref(editing ? `/games/${game.id}/edit` : '/games/new'))
        return
      }
      const known = err instanceof ApiError ? API_ERRORS[err.code] : undefined
      const fallback = editing ? 'Oyunu yeniləmək mümkün olmadı.' : 'Oyun yaratmaq mümkün olmadı.'
      if (known?.field) setErrors({ [known.field]: known.message })
      else setFormError(known?.message ?? (err instanceof Error ? err.message : fallback))
    }
  }

  async function remove() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await apiFetch(`/api/v1/games/${game!.id}`, { method: 'DELETE' })
      setConfirmOpen(false)
      // Back to the homepage: the game this page was editing no longer exists.
      router.replace('/')
      router.refresh()
    } catch (err) {
      setDeleting(false)
      const known = err instanceof ApiError ? API_ERRORS[err.code] : undefined
      setDeleteError(known?.message ?? (err instanceof Error ? err.message : 'Oyunu silmək mümkün olmadı.'))
    }
  }

  /** Updates a field and drops its error, so a corrected field stops showing the old message. */
  const edit = (field: Field, set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => {
    set(event.target.value)
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const invalid = (field: Field) => (errors[field] ? true : undefined)
  const describe = (field: Field, id: string) => (errors[field] ? `${id}-error` : undefined)
  const fieldError = (field: Field, id: string) =>
    errors[field] ? (
      <p id={`${id}-error`} className={form.fieldError}>
        {errors[field]}
      </p>
    ) : null


  const formBody = (
    // shortcut: only reloads, closing the tab and typed URLs ask before losing the form; in-app links don't (Next has no navigation guard), add one if hosts complain.
    <form className={`${styles.gameForm} sport-page`} data-sport={sport} onSubmit={submit} onChange={() => setDirty(true)} noValidate>
      <div className={styles.main}>
        <section className={styles.section} aria-labelledby="sport-section">
          <h2 id="sport-section" className={styles.sectionTitle}>
            İdman növü
          </h2>
          <div className={styles.choices} role="radiogroup" aria-labelledby="sport-section">
            {SPORT_ORDER.map((value) => (
              <label key={value} data-sport={value} className={`${styles.choice} ${styles.sportChoice}`}>
                <input type="radio" name="sport" value={value} checked={sport === value} onChange={() => chooseSport(value)} />
                <span className={styles.sportIcon}>
                  <SportIcon sport={value} size={32} />
                </span>
                <span className={styles.choiceLabel}>{SPORT_LABELS[value]}</span>
              </label>
            ))}
          </div>
          <p className={styles.notice} role="status">
            {sportNotice}
          </p>
        </section>

        <section className={styles.section} aria-labelledby="place-section">
          <h2 id="place-section" className={styles.sectionTitle}>
            Yer və vaxt
          </h2>
          <VenuePicker
            sport={sport}
            recent={recentVenues.filter((recent) => venueOffers(recent, sport))}
            value={venue}
            onChange={(next) => {
              setVenue(next)
              setDirty(true)
              setErrors((current) => ({ ...current, venue: undefined }))
            }}
            error={errors.venue}
            errorId={`${ids.venue}-error`}
          />

          <div className={form.row}>
            {/* One tap for the usual answers; any other date or time is typed, or picked from the popover. */}
            <div className={form.field}>
              <div className={styles.labelRow}>
                <label htmlFor={ids.date} className={form.labelSmall}>
                  Tarix
                </label>
                <span className={pickers.select}>
                  <select
                    aria-label="Tarix formatı"
                    value={dateFormat}
                    onChange={(event) => changeDateFormat(event.target.value as DateFormat)}
                  >
                    {Object.entries(DATE_FORMATS).map(([value, { label }]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </span>
              </div>
              <QuickPicks
                label="Yaxın günlər"
                value={date}
                options={Array.from({ length: 7 }, (_, index) => {
                  const day = addDays(today, index)
                  const [weekday, number] = (formatBakuShortDate(`${day}T12:00:00${BAKU_UTC_OFFSET}`) ?? '').split(', ')
                  return { value: day, label: String(Number(day.slice(8))), above: ['Bu gün', 'Sabah'][index] ?? weekday, name: `${['Bu gün', 'Sabah'][index] ?? weekday}, ${number}` }
                })}
                onPick={(next) => {
                  setDateText(formatDateText(next, dateFormat))
                  setErrors((current) => ({ ...current, date: undefined, time: undefined }))
                }}
              />
              <div ref={dateField} className={form.inputWrap}>
                <input
                  id={ids.date}
                  className={`${form.input} ${form.inputCompact} ${form.withIcon}`}
                  autoComplete="off"
                  placeholder={DATE_FORMATS[dateFormat].label}
                  value={dateText}
                  onChange={edit('date', (value) => setDateText(formatDateInput(value, dateFormat)))}
                  onClick={() => setPicker({ field: 'date', fromButton: false })}
                  onBlur={tidyDate}
                  required
                  aria-invalid={invalid('date')}
                  aria-describedby={describe('date', ids.date)}
                />
                <button
                  ref={dateButton}
                  type="button"
                  className={styles.pickerButton}
                  onClick={() => togglePicker('date')}
                  aria-label="Təqvimdən seç"
                  aria-haspopup="dialog"
                  aria-expanded={picker?.field === 'date'}
                  aria-controls={`${ids.date}-picker`}
                >
                  <Icon name="calendar" />
                </button>
                {picker?.field === 'date' && (
                  <CalendarPopover
                    id={`${ids.date}-picker`}
                    anchor={dateField}
                    autoFocus={picker.fromButton}
                    onClose={closePicker}
                    value={date}
                    today={today}
                    onSelect={(next) => {
                      setDateText(formatDateText(next, dateFormat))
                      setErrors((current) => ({ ...current, date: undefined }))
                      closePicker(true)
                    }}
                  />
                )}
              </div>
              {fieldError('date', ids.date)}
            </div>
            <div className={form.field}>
              <div className={styles.labelRow}>
                <label htmlFor={ids.time} className={form.labelSmall}>
                  Saat
                </label>
                <div className={pickers.toggle} role="radiogroup" aria-label="Saat formatı">
                  {Object.entries(TIME_FORMATS).map(([value, { label }]) => (
                    <label key={value} className={pickers.toggleOption}>
                      <input
                        type="radio"
                        name={`${ids.time}-format`}
                        value={value}
                        checked={timeFormat === value}
                        onChange={() => changeTimeFormat(value as TimeFormat)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
              <QuickPicks
                label="Axşam saatları"
                value={time}
                options={EVENING.map((value) => ({ value, label: formatTimeText(value, timeFormat), disabled: date !== '' && hasPassed(date, value) }))}
                onPick={(next) => {
                  setTimeText(formatTimeText(next, timeFormat))
                  setErrors((current) => ({ ...current, time: undefined }))
                }}
              />
              <div ref={timeField} className={form.inputWrap}>
                <input
                  id={ids.time}
                  className={`${form.input} ${form.inputCompact} ${form.withIcon}`}
                  autoComplete="off"
                  placeholder={`məs. ${TIME_FORMATS[timeFormat].example}`}
                  value={timeText}
                  onChange={edit('time', (value) => setTimeText(formatTimeInput(value)))}
                  onClick={() => setPicker({ field: 'time', fromButton: false })}
                  onBlur={tidyTime}
                  required
                  aria-invalid={invalid('time')}
                  aria-describedby={describe('time', ids.time)}
                />
                <button
                  ref={timeButton}
                  type="button"
                  className={styles.pickerButton}
                  onClick={() => togglePicker('time')}
                  aria-label="Saatı seç"
                  aria-haspopup="dialog"
                  aria-expanded={picker?.field === 'time'}
                  aria-controls={`${ids.time}-picker`}
                >
                  <Icon name="clock" />
                </button>
                {picker?.field === 'time' && (
                  <TimePopover
                    id={`${ids.time}-picker`}
                    anchor={timeField}
                    autoFocus={picker.fromButton}
                    onClose={closePicker}
                    value={time}
                    format={timeFormat}
                    isPast={(candidate) => date !== '' && hasPassed(date, candidate)}
                    onSelect={(next, done) => {
                      setTimeText(formatTimeText(next, timeFormat))
                      setErrors((current) => ({ ...current, time: undefined }))
                      if (done) closePicker(true)
                    }}
                  />
                )}
              </div>
              {fieldError('time', ids.time)}
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="players-section">
          <h2 id="players-section" className={styles.sectionTitle}>
            Oyunçular
          </h2>
          <QuickPicks
            label="Komandaların ölçüsü"
            value={String(maxCount)}
            options={TEAM_SIZES[sport].map((size) => ({ value: String(size * 2), label: `${size}×${size}`, name: `Hər tərəfdə ${size} nəfər`, disabled: size * 2 < minMaxCount }))}
            onPick={(next) => changeMaxCount(Number(next))}
          />
          <div className={styles.counts}>
            <div className={form.field}>
              <label htmlFor={ids.current} className={form.labelSmall}>
                Mövcud iştirakçı sayı
              </label>
              {editing ? (
                <>
                  {/* Who is in the game is decided by who joined, not by the host editing a number. */}
                  <output id={ids.current} className={styles.readOnlyCount}>
                    {currentCount}
                  </output>
                  <p id={`${ids.current}-hint`} className={form.hint}>
                    Qoşulan oyunçular · dəyişdirilə bilməz
                  </p>
                </>
              ) : (
                <>
                  {/* From 1 (the host) up to one below the max, so at least one spot stays free. */}
                  <Stepper
                    id={ids.current}
                    value={currentCount}
                    min={1}
                    max={maxCount - 1}
                    step={1}
                    onChange={(next) => {
                      setCurrentCount(next)
                      setErrors((current) => ({ ...current, currentCount: undefined }))
                    }}
                    describedBy={[`${ids.current}-hint`, describe('currentCount', ids.current)]
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <p id={`${ids.current}-hint`} className={form.hint}>
                    Siz də daxil olmaqla
                  </p>
                  {fieldError('currentCount', ids.current)}
                </>
              )}
            </div>
            <div className={form.field}>
              <label htmlFor={ids.max} className={form.labelSmall}>
                Maksimum iştirakçı sayı
              </label>
              {/* Two equal sides, so it moves by 2. */}
              <Stepper
                id={ids.max}
                value={maxCount}
                min={minMaxCount}
                max={sportMax}
                step={PLAYER_COUNT_STEP}
                onChange={changeMaxCount}
                describedBy={[`${ids.max}-hint`, describe('maxCount', ids.max)].filter(Boolean).join(' ')}
              />
              <p id={`${ids.max}-hint`} className={form.hint}>
                Hər tərəfdə {maxCount / 2} · ən çox {sportMax}
                {editing ? ` · ən az ${minMaxCount} (qoşulanlar)` : ''}
              </p>
              {fieldError('maxCount', ids.max)}
            </div>
          </div>

          <fieldset className={form.field}>
            <legend className={`${form.labelSmall} ${styles.legend}`}>Səviyyə</legend>
            <div className={`${styles.choices} ${styles.levels}`}>
              {LEVEL_OPTIONS.map((option) => (
                <label key={option.value} className={`${styles.choice} ${styles.levelChoice} ${styles.barsChoice}`}>
                  <input
                    type="radio"
                    name="level"
                    value={option.value}
                    checked={level === option.value}
                    onChange={() => setLevel(option.value)}
                  />
                  <LevelBars level={option.value} />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          {/* Most games need neither, so they wait behind one line; a game that has clubs opens with them shown. */}
          <details className={styles.optional} open={optionalOpen}>
            <summary className={styles.optionalSummary}>Komandalar və oyunçular (istəyə bağlı)</summary>
            <fieldset className={form.field}>
              <legend className={`${form.labelSmall} ${styles.legend}`}>
                Komandalar
              </legend>
              {clubsOfSport.length === 0 ? (
                <p className={form.hint}>
                  {SPORT_LABELS[sport]} üçün hələ komanda yoxdur. İki komanda arasında oyun üçün{' '}
                  <a href={`/teams/new?sport=${sport}`} target="_blank" rel="noopener noreferrer">
                    komanda yaradın
                  </a>{' '}
                  (yeni səhifədə açılır, bu forma itmir).
                </p>
              ) : (
                <>
                  {!editing && (
                    <div className={`${styles.choices} ${styles.levels} ${styles.hostSideChoices}`} role="radiogroup" aria-label="Siz hansı komandadasınız?">
                      {(['home', 'away'] as const).map((side) => (
                        <label key={side} className={`${styles.choice} ${styles.levelChoice} ${styles.hostSideChoice}`}>
                          <input type="radio" name="hostSide" value={side} checked={hostSide === side} onChange={() => setHostSide(side)} />
                          {side === 'home' ? 'Mən A komandasındayam' : 'Mən B komandasındayam'}
                        </label>
                      ))}
                    </div>
                  )}
                  <div className={form.row}>
                    <div className={form.field}>
                      <label htmlFor={ids.homeTeam} className={form.labelSmall}>
                        A komandası{hostSide === 'home' ? ' (siz)' : ''}
                      </label>
                      <select
                        id={ids.homeTeam}
                        className={`${form.input} ${form.inputCompact}`}
                        value={homeTeam}
                        onChange={(event) => setHomeTeam(event.target.value)}
                      >
                        <option value="">Açıq — hər kəs oynaya bilər</option>
                        {homeChoices.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name} · {team.memberCount} üzv
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={form.field}>
                      <label htmlFor={ids.awayTeam} className={form.labelSmall}>
                        B komandası{hostSide === 'away' ? ' (siz)' : ''}
                      </label>
                      <select
                        id={ids.awayTeam}
                        className={`${form.input} ${form.inputCompact}`}
                        value={awayTeam}
                        onChange={(event) => setAwayTeam(event.target.value)}
                      >
                        <option value="">Açıq — hər kəs oynaya bilər</option>
                        {awayChoices.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name} · {team.memberCount} üzv
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className={form.hint}>Komanda seçilən tərəfdə yalnız həmin komandanın üzvləri oynaya bilər.</p>
                </>
              )}
            </fieldset>

            {!editing && (
              <fieldset className={form.field}>
                <legend className={`${form.labelSmall} ${styles.legend}`}>
                  Oyunçular
                </legend>
                <TeamSheet
                  labels={sideLabels}
                  maxCount={maxCount}
                  host={{ name: user.fullName, initials: user.initials, avatarUrl: user.avatarUrl }}
                  hostSide={hostSide}
                  guests={currentCount - 1}
                  invitees={invitees}
                  onMove={(playerId) =>
                    setInvitees((current) => current.map((item) => (item.player.id === playerId ? { ...item, side: item.side === 'home' ? 'away' : 'home' } : item)))
                  }
                  onRemove={(playerId) => setInvitees((current) => current.filter((item) => item.player.id !== playerId))}
                />
                <div className={invitesStyles.actions}>
                  <button
                    type="button"
                    className={buttonClass('outlinePrimary', 'md')}
                    disabled={invitees.length >= maxCount - 1}
                    onClick={() => setPickerOpen(true)}
                    aria-haspopup="dialog"
                  >
                    + Oyunçu əlavə et
                  </button>
                </div>
                <p className={form.hint}>
                  Seçdiyiniz oyunçulara dəvət gedir: qəbul edib oyuna qoşulanda yerləri ayrılır, dəvət yer tutmur. Fikrinizi dəyişsəniz
                  oyunçunu siyahıdan silə və ya o biri komandaya keçirə bilərsiniz. Oyun yaradıldıqdan sonra da əlavə edə bilərsiniz.
                </p>
                <PlayerPicker
                  open={pickerOpen}
                  onClose={() => setPickerOpen(false)}
                  sideLabels={sideLabels}
                  defaultSide={hostSide}
                  taken={invitees.map(({ player }) => player.id)}
                  onAdd={(players, side) =>
                    setInvitees((current) => [
                      ...current,
                      ...players.filter((player) => !current.some((item) => item.player.id === player.id)).map((player) => ({ player, side })),
                    ])
                  }
                />
              </fieldset>
            )}
          </details>
        </section>

        <section className={styles.section} aria-labelledby="extra-section">
          <h2 id="extra-section" className={styles.sectionTitle}>
            Ad və qrup (istəyə bağlı)
          </h2>
          <div className={form.row}>
            <div className={form.field}>
              <label htmlFor={ids.title} className={form.labelSmall}>
                Oyunun adı
              </label>
              <input
                id={ids.title}
                className={`${form.input} ${form.inputCompact}`}
                maxLength={120}
                placeholder="məs. Cümə axşamı futbolu"
                aria-describedby={`${ids.title}-hint`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <p id={`${ids.title}-hint`} className={form.hint}>
                Boş qalsa, “{defaultTitle}” olacaq.
              </p>
            </div>
            <div className={form.field}>
              <label htmlFor={ids.groupLink} className={form.labelSmall}>
                Qrup linki
              </label>
              <input
                id={ids.groupLink}
                type="url"
                inputMode="url"
                className={`${form.input} ${form.inputCompact}`}
                placeholder="https://chat.whatsapp.com/…"
                value={groupLink}
                onChange={edit('groupLink', setGroupLink)}
                aria-invalid={invalid('groupLink')}
                aria-describedby={describe('groupLink', ids.groupLink) ?? `${ids.groupLink}-hint`}
              />
              {fieldError('groupLink', ids.groupLink)}
              <p id={`${ids.groupLink}-hint`} className={form.hint}>
                WhatsApp və ya Telegram qrupu. Yalnız oyuna qoşulanlar görür.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="host-section">
          <h2 id="host-section" className={styles.sectionTitle}>
            Təşkilatçı
          </h2>
          <div className={`${form.row} ${styles.hostRow}`}>
            <p className={styles.hostName}>
              <Avatar person={{ name: user.fullName, initials: user.initials, avatarUrl: user.avatarUrl }} size={44} decorative />
              {user.fullName}
            </p>
            <div className={form.field}>
              <label htmlFor={ids.phone} className={form.labelSmall}>
                Telefon nömrəniz
              </label>
              <PhoneInput
                id={ids.phone}
                compact
                value={hostPhone}
                onChange={(value) => {
                  setHostPhone(value)
                  if (errors.hostPhone) setErrors((current) => ({ ...current, hostPhone: undefined }))
                }}
                required
                invalid={invalid('hostPhone')}
                describedBy={[phoneNote === 'none' ? '' : `${ids.phone}-note`, describe('hostPhone', ids.phone)]
                  .filter(Boolean)
                  .join(' ')}
              />
              <PhoneProfileNote
                id={`${ids.phone}-note`}
                source={phoneNote}
                save={savePhone}
                onSaveChange={setSavePhone}
              />
              {fieldError('hostPhone', ids.phone)}
              <p className={form.hint}>Nömrəni yalnız oyuna qoşulanlar görür.</p>
            </div>
          </div>
        </section>
      </div>

      {/* What the form adds up to, beside the button that publishes it; on a phone it is the last look before that. */}
      <aside className={styles.aside} aria-labelledby="preview-title">
        <h2 id="preview-title" className={styles.sectionTitle}>
          Oyunçular belə görəcək
        </h2>
        <GameCard game={preview} context="preview" priority />
        {formError && (
          <p className={form.alert} role="alert">
            {formError}
          </p>
        )}
        {Object.values(errors).some(Boolean) && !formError && (
          <p className="visually-hidden" role="alert">
            Formda səhvlər var. Qeyd olunan xanaları düzəldin.
          </p>
        )}
        <button
          type="submit"
          className={buttonClass('primary', 'xl', { block: true })}
          // Never disabled for missing fields: pressing it marks and focuses the first one to fill in.
          disabled={pending}
          aria-busy={pending}
          aria-describedby={missing.length > 0 ? ids.incomplete : undefined}
        >
          {editing
            ? pending
              ? 'Yadda saxlanılır…'
              : 'Dəyişiklikləri yadda saxla'
            : pending
              ? 'Dərc olunur…'
              : 'Oyunu dərc et'}
        </button>
        {missing.length > 0 && (
          <p id={ids.incomplete} className={`${form.hint} ${styles.missing}`}>
            Qalıb: {missing.join(', ')}
          </p>
        )}
      </aside>
    </form>
  )

  if (!editing) return formBody

  return (
    <>
      {formBody}
      <section className={danger.dangerZone} aria-labelledby="danger-zone">
        <h2 id="danger-zone" className={danger.dangerTitle}>
          Oyunu sil
        </h2>
        <p className={danger.dangerText}>
          Oyun birdəfəlik silinir və qoşulan {game.currentCount} oyunçu yerini itirir. Bu əməliyyat geri qaytarıla
          bilməz.
        </p>
        {deleteError && !confirmOpen && (
          <p className={form.alert} role="alert">
            {deleteError}
          </p>
        )}
        <button
          type="button"
          className={buttonClass('danger', 'lg', { className: danger.dangerButton })}
          onClick={() => {
            setDeleteError(null)
            setConfirmOpen(true)
          }}
          aria-haspopup="dialog"
        >
          Oyunu sil
        </button>
      </section>

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!deleting) setConfirmOpen(false)
        }}
        title="Oyunu silmək istəyirsiniz?"
      >
        <div className={danger.confirm}>
          <p className={danger.dangerText}>
            <strong>{game.title}</strong> silinəcək və qoşulan {game.currentCount} oyunçu yerini itirəcək. Bu
            əməliyyat geri qaytarıla bilməz.
          </p>
          {deleteError && (
            <p className={form.alert} role="alert">
              {deleteError}
            </p>
          )}
          <div className={danger.confirmActions}>
            {/* Focus starts on the way out, so Enter never deletes a game by accident. */}
            <button
              type="button"
              className={buttonClass('muted', 'lg')}
              onClick={() => setConfirmOpen(false)}
              disabled={deleting}
              data-autofocus
            >
              İmtina et
            </button>
            <button
              type="button"
              className={buttonClass('danger', 'lg')}
              onClick={remove}
              disabled={deleting}
              aria-busy={deleting}
            >
              {deleting ? 'Silinir…' : 'Bəli, sil'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
