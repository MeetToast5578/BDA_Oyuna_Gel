import { getImageProps } from 'next/image'
import Link from 'next/link'

import { Avatar } from '@/components/games/bits'
import { cardPhotoUrl } from '@/lib/card-facts'
import type { ListedPlayer } from '@/lib/cards'
import { CardFace } from './CardFace'
import styles from './PlayerCard.module.css'

/** A player's card at the size of a list; fills the width it is given. */
export function SmallCard({ player, card }: { player: ListedPlayer; card: NonNullable<ListedPlayer['card']> }) {
  const photo = cardPhotoUrl(player.avatarUrl, 480)
  return (
    <div className={`${styles.face} ${styles.small}`} role="img" aria-label={`${card.name}, ${card.level.label} səviyyə, reytinq: ${card.rating ?? 'yeni oyunçu'}`}>
      {/* Through the image optimiser like the avatars: an upload is far larger than this card. */}
      <CardFace facts={card} ball={`/icons/sport-${card.sport}.webp`} photo={photo && getImageProps({ src: photo, alt: '', width: 240, height: 185 }).props.src} />
    </div>
  )
}

/** A player as a tile that opens their profile: their small card, or the picture and name of one who has no card. */
export function PlayerTile({ player, you = false }: { player: ListedPlayer; you?: boolean }) {
  return (
    <Link href={you ? '/profile' : `/users/${player.id}`} className={styles.tile} data-tilt>
      {player.card ? (
        <SmallCard player={player} card={player.card} />
      ) : (
        <span className={styles.plain}>
          <Avatar person={player} size={64} decorative />
          <span className={styles.plainName}>{player.name}</span>
        </span>
      )}
    </Link>
  )
}
