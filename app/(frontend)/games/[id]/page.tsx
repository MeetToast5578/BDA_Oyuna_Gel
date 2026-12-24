import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { cache, Suspense, ViewTransition } from 'react'

import { Avatar, LevelBadge, ProgressBar, SportBadge } from '@/components/games/bits'
import { BackLink } from '@/components/games/BackLink'
import { CoverImage } from '@/components/games/CoverImage'
import { DeclineClub } from '@/components/games/DeclineClub'
import { HostInvites } from '@/components/games/HostInvites'
import styles from '@/components/games/GameDetail.module.css'
import { JoinPanel } from '@/components/games/JoinPanel'
import { KickoffRing } from '@/components/games/KickoffRing'
import { PlayersButton } from '@/components/games/PlayersButton'
import { CardInvite } from '@/components/games/CardInvite'
import { MvpVote } from '@/components/games/MvpVote'
import mvpStyles from '@/components/games/MvpVote.module.css'
import { ResultPanel } from '@/components/games/ResultPanel'
import { ShareButton } from '@/components/games/ShareButton'
import { GameDetailSkeleton } from '@/components/games/skeletons'
import { PlayerTile } from '@/components/profile/SmallCard'
import { buttonClass } from '@/components/ui/button'
import { Icon } from '@/components/ui/Icon'
import { googleCalendarUrl } from '@/lib/calendar'
import { cardsFor } from '@/lib/cards'
import { isUpcoming, matchupLabel, shareText } from '@/lib/game-backend'
import { getGameDetail, getPayloadClient } from '@/lib/game-queries'
import { listGameInvites } from '@/lib/invites'
import { getMvpBallot, getMvpWinners } from '@/lib/mvp'
import { formatPhone } from '@/lib/phone'
import { loginHref } from '@/lib/safe-redirect'
import { getCurrentUser } from '@/lib/session'
import { SITE_URL } from '@/lib/site-url'

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Shared by generateMetadata and the page within one request. */
const loadGame = cache(async (rawId: string) => {
  const gameId = Number(rawId)
  if (!Number.isSafeInteger(gameId) || gameId <= 0) return null
  // The session lookup and the game reads run side by side; only the "joined?" check waits for the user.
  const userPromise = getCurrentUser()
  const [game, user] = await Promise.all([
    getGameDetail(
      gameId,
      userPromise.then((user) => user?.id ?? null),
    ),
    userPromise,
  ])
  return game ? { game, user } : null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadGame((await params).id)
  if (!loaded) return { title: 'Oyun tapılmadı' }
  const { game } = loaded
  const description = `${game.sportLabel} · ${game.venue.label} · ${game.dateLabel}, ${game.timeLabel} · ${game.currentCount}/${game.maxCount} oyunçu`
  // The image comes from opengraph-image.tsx next to this page.
  return { title: game.title, description, openGraph: { title: game.title, description, type: 'website' } }
}

/**
 * The page chrome is static, so a click on a game shows it at once with a placeholder. Everything
 * below it hangs off who is asking (the join panel, the host controls, the host's phone) and streams.
 */
export default function GameDetailPage({ params, searchParams }: Props) {
  return (
    <div className={`container-wide ${styles.page}`}>
      <BackLink fallback="/" className={styles.back}>
        Geri qayıt
      </BackLink>

      <Suspense fallback={<GameDetailSkeleton />}>
        <GameDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function GameDetailContent({ params, searchParams }: Props) {
  const { id } = await params
  const loaded = await loadGame(id)
  if (!loaded) notFound()
  const { game, user } = loaded

  const canJoin = game.status === 'open' && !game.viewer.joined && !game.viewer.isHost
  const query = await searchParams
  const wantsToJoin = query.join === '1'
  // A link to one side (see the share buttons) opens the join form with that side picked.
  const linkedSide = query.side === 'home' || query.side === 'away' ? query.side : undefined
  // "Qoşul" on a card while signed out: sign in first, then come back with the join modal open.
  // proxy.ts already sends visitors without a session cookie; this catches an expired one.
  if (wantsToJoin && canJoin && !user) redirect(loginHref(`/games/${game.id}?join=1${linkedSide ? `&side=${linkedSide}` : ''}`))

  const location = [game.venue.name, game.venue.district].filter(Boolean).join(', ')
  const { participants, host } = game
  // Once it has started, the page describes a game that happened rather than one to join.
  const upcoming = isUpcoming(game.status)
  const gameUrl = `${SITE_URL}/games/${game.id}`
  const sideLabels = { home: game.teams.home?.name ?? 'A komandası', away: game.teams.away?.name ?? 'B komandası' }
  // Only the host sees who has been invited, and only while the game can still be joined.
  const invites = game.viewer.isHost && upcoming ? await listGameInvites(await getPayloadClient(), Number(game.id)) : null
  const googleCalendar = googleCalendarUrl(game, gameUrl)
  // Players of a game that has started pick its best player; the ballot says whether voting is still open.
  const mvp = user && !upcoming && (game.viewer.joined || game.viewer.isHost) ? await getMvpBallot(await getPayloadClient(), Number(game.id), user.id) : null

  return (
    <div className={`${styles.layout} sport-page fade`} data-sport={game.sport}>
      <div className={styles.column}>
        <section className={styles.card} aria-labelledby="game-title">
          <div className={styles.cover}>
            {/* Same name as the game card's photo: opening a card morphs its photo into this one. */}
            <ViewTransition name={`game-cover-${game.id}`} share="morph" default="none">
              <div className={styles.coverPhoto}>
                <CoverImage
                  src={game.coverImage.fullUrl}
                  fallbackSrc={game.coverImage.fallbackUrl}
                  alt=""
                  sizes="(max-width: 859px) 100vw, 701px"
                  priority
                />
              </div>
            </ViewTransition>
            <div className={styles.coverBadges}>
              <SportBadge sport={game.sport} label={game.sportLabel} />
              <LevelBadge level={game.level} label={game.levelLabel} />
            </div>
          </div>
          <div className={styles.summary}>
            <h1 id="game-title" className={styles.title}>
              {game.title}
            </h1>
            {matchupLabel(game.teams) && <p className={styles.muted}>{matchupLabel(game.teams)}</p>}
            <ul className={styles.facts}>
              <li>
                <Icon name="calendar" />
                <span className="visually-hidden">Tarix:</span> {game.dateLabel}
              </li>
              <li>
                <Icon name="clock" />
                <span className="visually-hidden">Saat:</span> {game.timeLabel}
              </li>
              {location && (
                <li>
                  <Icon name="pin" />
                  <span className="visually-hidden">Məkan:</span>{' '}
                  {game.venue.id ? (
                    <Link href={`/venues/${game.venue.id}`} className={styles.venueLink}>
                      {location}
                    </Link>
                  ) : (
                    location
                  )}
                </li>
              )}
            </ul>
            {upcoming && <KickoffRing startsAt={game.startsAt} />}
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="participants-title">
          <h2 id="participants-title" className={styles.panelLabel}>
            İştirakçılar
          </h2>
          <p className={styles.headline}>
            <span className={styles.headlineCount}>{game.currentCount}</span>
            <span className={styles.headlineOf}>/ {game.maxCount} iştirakçı</span>
          </p>
          <ProgressBar value={game.currentCount} max={game.maxCount} label="Doluluq" className={styles.progress} />
          {/* data-players-target: where a new player's avatar flies to after "Qoşul" (JoinPanel). */}
          <div className={styles.avatars} data-players-target>
            {participants.total > 0 ? (
              <PlayersButton
                gameId={game.id}
                gameTitle={game.title}
                people={participants.preview}
                total={participants.total}
                size={34}
                overlap={9}
              />
            ) : (
              <p className={styles.muted}>Hələ heç kim qoşulmayıb. İlk sən ol!</p>
            )}
          </div>
        </section>

        {!upcoming && (
          <Suspense fallback={null}>
            <GameMvp gameId={game.id} sport={game.sport} viewerId={user ? String(user.id) : null} />
          </Suspense>
        )}
      </div>

      <aside className={`${styles.column} ${styles.aside}`} aria-label="Təşkilatçı və qoşulma">
        <section className={styles.panel} aria-labelledby="host-title">
          <h2 id="host-title" className={styles.panelLabel}>
            Host
          </h2>
          {host.id ? (
            <Link href={`/users/${host.id}`} className={`${styles.host} ${styles.hostLink}`}>
              <Avatar person={host} size={42} decorative />
              <span className={styles.hostName}>{host.name}</span>
              <Icon name="next" size={18} className={styles.hostArrow} />
            </Link>
          ) : (
            <div className={styles.host}>
              <Avatar person={host} size={42} decorative />
              <p className={styles.hostName}>{host.name}</p>
            </div>
          )}
          {host.phone ? (
            <>
              {/* Players get a tap-to-call link; the host is looking at their own number, so it is plain text. */}
              {game.viewer.isHost ? (
                <p className={styles.phone}>
                  <span className="visually-hidden">Nömrəniz:</span>
                  {formatPhone(host.phone)}
                </p>
              ) : (
                <a className={styles.phone} href={`tel:${host.phone}`}>
                  <span className="visually-hidden">Təşkilatçının nömrəsi:</span>
                  {formatPhone(host.phone)}
                </a>
              )}
              <p className={styles.hostNote}>
                {game.viewer.isHost
                  ? 'Oyunu siz yaratmısınız · Bu nömrə qoşulan oyunçulara görünür'
                  : upcoming
                    ? 'Oyunu yaradıb · Oyuna gələcəyinizi təsdiq etmək üçün təşkilatçı ilə əlaqə saxlayın'
                    : 'Oyunu təşkil edib'}
              </p>
            </>
          ) : (
            <p className={styles.hostNote}>
              {upcoming ? 'Oyunu yaradıb · Əlaqə oyuna qoşulduqdan sonra görünür' : 'Oyunu təşkil edib'}
            </p>
          )}
          {/* Only filled in for the host and players who joined, like the number. */}
          {game.groupLink && (
            <a className={styles.groupLink} href={game.groupLink} target="_blank" rel="noopener noreferrer">
              {game.groupLink.includes('t.me/') ? 'Telegram qrupuna qoşul' : 'WhatsApp qrupuna qoşul'}
              <Icon name="external" size={14} />
            </a>
          )}
        </section>

        {game.viewer.isHost && (
          <div className={styles.hostActions}>
            {upcoming && (
              <Link href={`/games/${game.id}/edit`} className={buttonClass('outlinePrimary', 'lg', { block: true })}>
                Oyunu redaktə et
              </Link>
            )}
            {/* Most groups play the same slot every week: the next one starts from this one's settings. */}
            <Link href={`/games/new?from=${game.id}`} className={buttonClass(upcoming ? 'outlineDark' : 'primary', 'lg', { block: true })}>
              Bu oyunu təkrarla
            </Link>
          </div>
        )}

        {invites && (
          <HostInvites gameId={game.id} initial={invites} sideLabels={sideLabels} clubs={{ home: Boolean(game.teams.home), away: Boolean(game.teams.away) }} />
        )}

        {game.viewer.canDeclineClub && (
          <DeclineClub gameId={game.id} clubName={(game.hostSide === 'home' ? game.teams.away : game.teams.home)?.name ?? ''} />
        )}

        {/* Keyed like the create form: a page kept mounted since a profile change prefills the new number. */}
        <JoinPanel key={user?.phoneNumber ?? 'no-phone'} game={game} user={user} autoOpen={wantsToJoin && canJoin} initialSide={linkedSide} />

        {/* The score of a game that is over: entered by the host, confirmed from the other side. */}
        {(game.status === 'finished' || game.result) && <ResultPanel game={game} />}

        {/* A ballot means they played this game and were not marked absent. */}
        {mvp && game.result?.status === 'confirmed' && !user?.hasCard && <CardInvite />}

        {mvp?.open && <MvpVote gameId={game.id} initial={mvp} />}

        {upcoming && (
          <section className={styles.panel} aria-label="Paylaş">
            <ShareButton
              title={game.title}
              text={shareText(game)}
              url={gameUrl}
              sideLinks={
                game.status === 'open'
                  ? [
                      { label: `${game.teams.home?.name ?? 'A komandası'} üçün link`, url: `${gameUrl}?join=1&side=home` },
                      { label: `${game.teams.away?.name ?? 'B komandası'} üçün link`, url: `${gameUrl}?join=1&side=away` },
                    ]
                  : []
              }
            />
            {/* Only for those coming: the calendar reminds them two hours before kick-off. */}
            {(game.viewer.joined || game.viewer.isHost) && (
              <p className={styles.calendarLinks}>
                <a href={`/api/v1/games/${game.id}/calendar`} download>
                  Təqvimə əlavə et
                </a>
                {googleCalendar && (
                  <a href={googleCalendar} target="_blank" rel="noopener noreferrer">
                    Google Calendar
                  </a>
                )}
              </p>
            )}
          </section>
        )}
      </aside>
    </div>
  )
}

/** "Oyunun MVP-si": the players' choice, once the week of voting is over; both on a tie. */
async function GameMvp({ gameId, sport, viewerId }: { gameId: string; sport: string; viewerId: string | null }) {
  const winners = await getMvpWinners(await getPayloadClient(), Number(gameId))
  const players = await cardsFor(winners, sport)
  const shown = winners.flatMap((id) => players[id] ?? [])
  if (shown.length === 0) return null
  return (
    <section className={styles.panel} aria-labelledby="mvp-title">
      <h2 id="mvp-title" className={styles.panelLabel}>
        {shown.length > 1 ? 'Oyunun MVP-ləri' : 'Oyunun MVP-si'}
      </h2>
      <ul className={mvpStyles.winners}>
        {shown.map((player) => (
          <li key={player.id}>
            <PlayerTile player={player} you={player.id === viewerId} />
          </li>
        ))}
      </ul>
      <p className={styles.muted}>Oyunçuların səsverməsi ilə seçilib.</p>
    </section>
  )
}
