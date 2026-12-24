import { reliabilityPercent } from '@/lib/attendance'
import { cardLevel, cardSubline, isCleanName } from '@/lib/player-card'
import type { getPublicProfile } from '@/lib/profile-queries'
import type { cardClubOf } from '@/lib/teams'

type PublicProfile = NonNullable<Awaited<ReturnType<typeof getPublicProfile>>>
/** The parts of a profile a card is made of, so "Profilim" can build one before it is switched on. */
type Profile = Pick<PublicProfile, 'fullName' | 'initials' | 'card' | 'elo' | 'reliability' | 'mvpVotes'> & {
  stats: Pick<PublicProfile['stats'], 'cardGames' | 'playedBySport'>
  record: Pick<PublicProfile['record'], 'form'>
}
type Club = Awaited<ReturnType<typeof cardClubOf>>

/** The sport a card is drawn for, and the player's rating in it. */
type Main = { sport: string; sportLabel: string | null; rating: number | null }

/**
 * What a card says at every size; a small one, in a list, says no more. Null when there is no card to draw:
 * it is off, or the name (set before the check existed) fails the swear-word check.
 */
export function smallCardFacts(owner: Pick<Profile, 'fullName' | 'initials' | 'card'>, cardGames: number, main: Main, club: Club) {
  if (!owner.card || !isCleanName(owner.fullName)) return null
  const position = main.sport === 'football' ? owner.card.position : null
  return {
    ...main,
    name: owner.fullName,
    shirtName: owner.fullName.split(/\s+/).at(-1)!.toLocaleUpperCase('az'),
    initials: owner.initials,
    number: owner.card.number,
    position,
    level: cardLevel(cardGames),
    subline: cardSubline(main, position?.label, owner.card.arena),
    club: club && { name: club.name, color: club.color, accent: club.accent },
  }
}

export type SmallCardFacts = NonNullable<ReturnType<typeof smallCardFacts>>

/**
 * What a player's full card says, for the profile page and the image alike. Null like `smallCardFacts`.
 */
export function cardFacts(profile: Profile, club: Club) {
  // The sport of the rating is the player's main one (`elo` is sorted by games); with no rating yet, the most played.
  const elo = profile.elo[0]
  const most = [...profile.stats.playedBySport].sort((a, b) => b.playedCount - a.playedCount)[0]
  const main = elo ?? (most.playedCount > 0 ? most : null)
  const played = profile.stats.cardGames
  const facts = smallCardFacts(profile, played, { sport: main?.sport ?? 'football', sportLabel: main?.label ?? null, rating: elo?.rating ?? null }, club)

  return facts && {
    ...facts,
    stats: [
      { value: String(played), label: 'Oyun' },
      { value: profile.reliability ? `${reliabilityPercent(profile.reliability)}%` : '—', label: 'İştirak' },
      { value: String(profile.mvpVotes), label: 'MVP' },
    ],
    form: profile.record.form,
  }
}

export type CardFacts = NonNullable<ReturnType<typeof cardFacts>>

/** Google saves a 96px picture address; a card shows it far larger, so ask for one `size` pixels wide. */
export const cardPhotoUrl = (url: string | null, size = 1036) => url?.replace(/^(https:\/\/lh3\.googleusercontent\.com\/.+)=s96-c$/, `$1=s${size}-c`) ?? null
