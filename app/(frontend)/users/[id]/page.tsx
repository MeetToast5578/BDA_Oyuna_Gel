import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache, Suspense, type CSSProperties } from 'react'

import { BackLink } from '@/components/games/BackLink'
import { EmptyState } from '@/components/games/EmptyState'
import { GameCard } from '@/components/games/GameCard'
import grid from '@/components/games/GamesGrid.module.css'
import section from '@/components/games/GamesSection.module.css'
import { PublicProfileSkeleton } from '@/components/games/skeletons'
import styles from '@/components/profile/Profile.module.css'
import { ProfileIdentity } from '@/components/profile/ProfileIdentity'
import card from '@/components/profile/PlayerCard.module.css'
import { CardFace } from '@/components/profile/CardFace'
import { ReportCard } from '@/components/profile/ReportCard'
import { EloPanel } from '@/components/profile/EloPanel'
import { GameHistory } from '@/components/profile/GameHistory'
import { RecordPanel } from '@/components/profile/RecordPanel'
import { ProfileStats, reliabilitySummary } from '@/components/profile/ProfileStats'
import { buttonClass } from '@/components/ui/button'
import { Icon } from '@/components/ui/Icon'
import { cardFacts, cardPhotoUrl } from '@/lib/card-facts'
import { cardQr } from '@/lib/card-qr'
import { getPayloadClient } from '@/lib/game-queries'
import { CARD_FORMATS } from '@/lib/player-card'
import { getPublicProfile } from '@/lib/profile-queries'
import { getCurrentUser } from '@/lib/session'
import { cardClubOf } from '@/lib/teams'

type Props = { params: Promise<{ id: string }> }

/** Shared by generateMetadata and the page within one request. */
const loadProfile = cache(async (rawId: string) => {
  const userId = Number(rawId)
  if (!Number.isSafeInteger(userId) || userId <= 0) return null
  return getPublicProfile(userId)
})

// A profile carries a private person's name and photo: players find each other through games, not
// through search engines.
const NOT_INDEXED = { index: false, follow: false }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await loadProfile((await params).id)
  if (!profile) return { title: 'Oyunçu tapılmadı', robots: NOT_INDEXED }
  const description = `${profile.fullName} OyunaGəl-də oyunlar təşkil edir.`
  return {
    title: profile.fullName,
    description,
    robots: NOT_INDEXED,
    // A shared link shows the player's card; with no card, nothing here, so the site's own picture stays.
    ...(cardFacts(profile, null) && {
      openGraph: {
        title: profile.fullName,
        description,
        type: 'website',
        images: [{ url: `/api/v1/users/${profile.id}/card?format=link`, ...CARD_FORMATS.link, alt: `${profile.fullName} — OyunaGəl oyunçu kartı` }],
      },
    }),
  }
}

/**
 * Another player's profile, reached from a host's name. The label is static, so the page shows at
 * once; the person streams in. Only what a game card already shows about a host is here — never an
 * email or phone number (`getPublicProfile` doesn't return them).
 */
export default function PublicProfilePage({ params }: Props) {
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.intro}>
        <BackLink fallback="/games" className={section.back}>
          Geri qayıt
        </BackLink>
        {/* The person's name is the h1, as a game's title is on "Oyun Detalı". */}
        <p className={styles.title}>Oyunçu profili</p>
      </div>

      <Suspense fallback={<PublicProfileSkeleton />}>
        <PublicProfileContent params={params} />
      </Suspense>
    </div>
  )
}

async function PublicProfileContent({ params }: Props) {
  const profile = await loadProfile((await params).id)
  if (!profile) notFound()
  const games = profile.hostedGames
  const club = profile.card ? await cardClubOf(await getPayloadClient(), Number(profile.id)) : null
  const facts = cardFacts(profile, club)

  const identity = (
    <ProfileIdentity
      person={profile}
      headingLevel="h1"
      facts={
        profile.reliability && (
          <li className={styles.reliabilityFact}>
            Etibarlılıq: {reliabilitySummary(profile.reliability)}
          </li>
        )
      }
    />
  )
  const stats = (
    <ProfileStats
      tiles={[
        { value: profile.stats.totalPlayed, label: 'oynanılan oyun' },
        { value: profile.counts.hostedPast + profile.counts.hostingUpcoming, label: 'təşkil edilən oyun' },
        { value: profile.stats.upcoming, label: 'qarşıdakı oyun' },
      ]}
      stats={profile.stats}
      reliability={null}
      emptyText={`${profile.firstName} hələ heç bir oyunda iştirak etməyib.`}
    />
  )

  return (
    <>
      {facts ? (
        <div className={`${styles.overview} ${styles.withCard} fade`}>
          <section className={card.stage} aria-label="Oyunçu kartı">
            <div className={card.lead} data-tilt>
              <div className={card.face} role="img" aria-label={`${profile.fullName} — OyunaGəl oyunçu kartı, səviyyə: ${facts.level.label}`}>
                <CardFace
                  facts={facts}
                  ball={`/icons/sport-${facts.sport}.webp`}
                  photo={cardPhotoUrl(profile.avatarUrl)}
                  logo={club?.logoUrl ?? null}
                  qr={await cardQr(profile.id)}
                />
              </div>
            </div>
            <Suspense fallback={null}>
              <ReportOthersCard userId={profile.id} />
            </Suspense>
          </section>
          <div className={styles.overviewMain}>
            {identity}
            {stats}
          </div>
        </div>
      ) : (
        <div className={`${styles.overview} fade`}>
          {identity}
          {stats}
        </div>
      )}

      <RecordPanel record={profile.record} clubs={profile.clubs} emptyClubs={`${profile.firstName} heç bir komandada deyil.`} />
      <EloPanel elo={profile.elo} emptyText={`${profile.firstName} hələ təsdiqlənmiş hesabı olan oyun oynamayıb.`} />
      <GameHistory history={profile.history} emptyText={`${profile.firstName} hələ oyun oynamayıb.`} />

      {/* Its own boundary, so the session lookup never holds up the profile. */}
      <Suspense fallback={null}>
        <OwnProfileNotice userId={profile.id} />
      </Suspense>

      <section className={`${styles.hosted} fade`} aria-labelledby="hosted-title">
        <h2 id="hosted-title" className={section.title}>
          Təşkil etdiyi oyunlar
        </h2>
        {games.length === 0 ? (
          <EmptyState
            title="Hazırda açıq oyunu yoxdur"
            text={`${profile.firstName} yeni oyun yaradanda burada görünəcək.`}
            action={
              <Link href="/games" className={buttonClass('primary', 'md')}>
                Açıq oyunlara bax
              </Link>
            }
          />
        ) : (
          <ul className={grid.grid}>
            {games.map((game, index) => (
              <li key={game.id} className="reveal" style={{ '--i': index } as CSSProperties}>
                <GameCard game={game} priority={index < 3} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** The report link, on everyone's card but your own. */
async function ReportOthersCard({ userId }: { userId: string }) {
  const user = await getCurrentUser()
  return String(user?.id) === userId ? null : <ReportCard userId={userId} />
}

/** Tells a signed-in player they are looking at their own public profile, and where to edit it. */
async function OwnProfileNotice({ userId }: { userId: string }) {
  const user = await getCurrentUser()
  if (!user || String(user.id) !== userId) return null
  return (
    <p className={styles.notice}>
      Bu sizin ictimai profilinizdir — digər oyunçular onu belə görür.
      <Link href="/profile" className={styles.noticeLink}>
        Profilimə keç <Icon name="next" size={16} />
      </Link>
    </p>
  )
}
