import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { BackLink } from '@/components/games/BackLink'
import section from '@/components/games/GamesSection.module.css'
import { ProfileSkeleton } from '@/components/games/skeletons'
import { AccountSection } from '@/components/profile/AccountSection'
import { DeleteAccount } from '@/components/profile/DeleteAccount'
import { EmailNotifications } from '@/components/profile/EmailNotifications'
import { PushNotifications } from '@/components/profile/PushNotifications'
import { EditProfile, EditProfileButton } from '@/components/profile/EditProfile'
import styles from '@/components/profile/Profile.module.css'
import { PlayerCardPanel } from '@/components/profile/PlayerCardPanel'
import { PendingInvites } from '@/components/profile/PendingInvites'
import { WaitlistPanel } from '@/components/profile/WaitlistPanel'
import { ProfileGames } from '@/components/profile/ProfileGames'
import { ProfileIdentity } from '@/components/profile/ProfileIdentity'
import { ProfileStats } from '@/components/profile/ProfileStats'
import { EloPanel } from '@/components/profile/EloPanel'
import { GameHistory } from '@/components/profile/GameHistory'
import { RecordPanel } from '@/components/profile/RecordPanel'
import { cardFacts, cardPhotoUrl } from '@/lib/card-facts'
import { cardQr } from '@/lib/card-qr'
import { parseProfileTabs, profileTabsQuery } from '@/lib/game-backend'
import { formatPhone } from '@/lib/phone'
import { getPayloadClient } from '@/lib/game-queries'
import { myInvites } from '@/lib/invites'
import { positionOf } from '@/lib/player-card'
import { findMyGames, getMyProfile } from '@/lib/profile-queries'
import { loginHref } from '@/lib/safe-redirect'
import { getCurrentUser } from '@/lib/session'
import { cardClubOf } from '@/lib/teams'
import { myWaitlist } from '@/lib/waitlist'

export const metadata: Metadata = { title: 'Profilim' }

/** Two rows of cards; "Daha çox" adds two more at a time. */
const PAGE_SIZE = 6

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/**
 * "Profilim". The title is static, so a click on the header's profile link shows the page at once;
 * everything about the person streams in behind the placeholder.
 */
export default function ProfilePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.intro}>
        <BackLink fallback="/" className={section.back}>
          Geri qayıt
        </BackLink>
        <div className={styles.introText}>
          <h1 className={styles.title}>Profilim</h1>
          <p className={styles.subtitle}>Hesab məlumatlarınız, statistikanız və oyunlarınız.</p>
        </div>
      </div>

      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function ProfileContent({ searchParams }: { searchParams: SearchParams }) {
  const tabs = parseProfileTabs(await searchParams)
  const user = await getCurrentUser()
  // proxy.ts already sends visitors without a session cookie to /login; this catches an expired one.
  if (!user) redirect(loginHref(`/profile${profileTabsQuery(tabs)}`))

  const [profile, list, invites, waitlist, venues, club, qr] = await Promise.all([
    getMyProfile(user.id),
    findMyGames(user.id, { ...tabs, page: 1, limit: PAGE_SIZE }),
    getPayloadClient().then((payload) => myInvites(payload, user.id)),
    getPayloadClient().then((payload) => myWaitlist(payload, user.id)),
    // The favourite-pitch picker on the player card. shortcut: the first 200 venues by name; page or search it past that.
    getPayloadClient().then(async (payload) =>
      (await payload.find({ collection: 'arenas', select: { name: true }, sort: 'name', limit: 200, depth: 0, overrideAccess: true })).docs.map(
        (arena) => ({ id: arena.id, name: arena.name }),
      ),
    ),
    getPayloadClient().then((payload) => cardClubOf(payload, user.id)),
    cardQr(user.id),
  ])
  // A session that outlived its account (deleted elsewhere) is as good as signed out.
  if (!profile) redirect(loginHref('/profile'))

  // The card as it would look switched on, for the preview; null when the name fails the check.
  const cardPreview = cardFacts(
    {
      ...profile,
      card: { position: positionOf(profile.card.position), number: profile.card.number, arena: venues.find((venue) => venue.id === profile.card.arenaId)?.name ?? null },
    },
    club,
  )

  const facts = (
    <>
      <li>
        <span className="visually-hidden">E-poçt:</span>
        <span className={styles.email}>{profile.email}</span>
      </li>
      <li>
        <span className="visually-hidden">Telefon:</span>
        {profile.phoneNumber ? (
          <span className={styles.phone}>{formatPhone(profile.phoneNumber)}</span>
        ) : (
          <>
            <span className={styles.muted}>Telefon nömrəsi əlavə edilməyib</span>
            <EditProfileButton field="phone" variant="inline">
              Əlavə et
            </EditProfileButton>
          </>
        )}
      </li>
    </>
  )

  return (
    <>
      <div className={`${styles.overview} fade`}>
        <EditProfile profile={profile}>
          <ProfileIdentity
            person={profile}
            facts={facts}
            actions={<EditProfileButton>Profili redaktə et</EditProfileButton>}
          />
        </EditProfile>
        <ProfileStats
          tiles={[
            { value: profile.stats.totalPlayed, label: 'oynanılan oyun' },
            { value: profile.counts.hostedPast + profile.counts.hostingUpcoming, label: 'təşkil edilən oyun' },
            { value: profile.counts.joinedUpcoming + profile.counts.hostingUpcoming, label: 'qarşıdakı oyun' },
          ]}
          stats={profile.stats}
          reliability={profile.reliability}
          emptyText="Hələ heç bir oyunda iştirak etməmisiniz."
        />
      </div>

      <PlayerCardPanel
        userId={profile.id}
        card={profile.card}
        venues={venues}
        played={profile.stats.cardGames}
        preview={cardPreview && { facts: cardPreview, photo: cardPhotoUrl(profile.avatarUrl), logo: club?.logoUrl ?? null, qr }}
      />

      <PendingInvites invites={invites} />
      <WaitlistPanel waitlist={waitlist} />

      <RecordPanel
        record={profile.record}
        clubs={profile.clubs}
        emptyClubs={
          <>
            Hələ heç bir komandada deyilsiniz. <Link href="/teams/new">Komanda yarat</Link> və ya kapitandan dəvət linki istəyin.
          </>
        }
      />

      <EloPanel elo={profile.elo} emptyText="Təsdiqlənmiş hesabı olan ilk oyununuzdan sonra burada görünəcək." />
      <GameHistory history={profile.history} emptyText="Hələ oynanmış oyununuz yoxdur." />

      <ProfileGames
        role={tabs.role}
        when={tabs.when}
        list={list}
        upcomingCounts={{ joined: profile.counts.joinedUpcoming, hosting: profile.counts.hostingUpcoming }}
      />

      <AccountSection email={profile.email}>
        <EmailNotifications email={profile.email} enabled={profile.emailNotifications} />
        <PushNotifications />
        <DeleteAccount hostedGames={profile.counts.hostingUpcoming} />
      </AccountSection>
    </>
  )
}
