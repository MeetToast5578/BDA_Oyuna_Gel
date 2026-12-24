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

/**
 * What a player's card says, for the profile page and the image alike. Null when there is no card to
 * draw: it is off, or the name (set before the check existed) fails the swear-word check.
 */
export function cardFacts(profile: Profile, club: Club) {
  if (!profile.card || !isCleanName(profile.fullName)) return null

  // The sport of the rating is the player's main one (`elo` is sorted by games); with no rating yet, the most played.
  const elo = profile.elo[0]
  const most = [...profile.stats.playedBySport].sort((a, b) => b.playedCount - a.playedCount)[0]
  const main = elo ?? (most.playedCount > 0 ? most : null)
  const sport = main?.sport ?? 'football'
  const sportLabel = main?.label ?? null
  const played = profile.stats.cardGames

  return {
    name: profile.fullName,
    shirtName: profile.fullName.split(/\s+/).at(-1)!.toLocaleUpperCase('az'),
    initials: profile.initials,
    number: profile.card.number,
    sport,
    sportLabel,
    rating: elo?.rating ?? null,
    level: cardLevel(played),
    subline: cardSubline({ sport, sportLabel }, profile.card.position?.label, profile.card.arena),
    stats: [
      { value: String(played), label: 'Oyun' },
      { value: profile.reliability ? `${reliabilityPercent(profile.reliability)}%` : '—', label: 'İştirak' },
      { value: String(profile.mvpVotes), label: 'MVP' },
    ],
    form: profile.record.form,
    club: club && { name: club.name, color: club.color, accent: club.accent },
  }
}

export type CardFacts = NonNullable<ReturnType<typeof cardFacts>>

/** Google saves a 96px picture address; the card shows it far larger, so ask for a sharp one. */
export const cardPhotoUrl = (url: string | null) => url?.replace(/^(https:\/\/lh3\.googleusercontent\.com\/.+)=s96-c$/, '$1=s1036-c') ?? null
