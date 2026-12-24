import Link from 'next/link'

import { Avatar } from '@/components/games/bits'
import { FormPills } from '@/components/profile/RecordPanel'
import type { ListedPlayer } from '@/lib/cards'
import type { WinLossRecord } from '@/lib/team-logic'
import styles from './Teams.module.css'

export type StandingRow = { id: string; href?: string; name: string; record: WinLossRecord; /** Set for a person: their picture, with their card's level as a ring. */ player?: ListedPlayer }

const MEDALS = [styles.gold, styles.silver, styles.bronze]

/** A league table in the order given: played, wins, draws, losses, goals, points and the last five results (goals and form hide on phones, so points stay in view). */
export function StandingsTable({
  caption,
  nameHeader,
  rows,
  mine = [],
  mineLabel = 'Siz',
}: {
  caption: string
  nameHeader: string
  rows: StandingRow[]
  /** The viewer's own rows (themselves, or their clubs), highlighted with `mineLabel`. */
  mine?: string[]
  mineLabel?: string
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">
              <abbr title="Sıra">#</abbr>
            </th>
            <th scope="col">{nameHeader}</th>
            <th scope="col">
              <abbr title="Oyun">O</abbr>
            </th>
            <th scope="col">
              <abbr title="Qələbə">Q</abbr>
            </th>
            <th scope="col">
              <abbr title="Heç-heçə">H</abbr>
            </th>
            <th scope="col">
              <abbr title="Məğlubiyyət">M</abbr>
            </th>
            <th scope="col" className={styles.wide}>
              <abbr title="Vurulan və buraxılan qol">Q:B</abbr>
            </th>
            <th scope="col">
              <abbr title="Xal: qələbə 3, heç-heçə 1">Xal</abbr>
            </th>
            <th scope="col" className={styles.wide}>
              Forma
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id} className={mine.includes(row.id) ? styles.mine : undefined}>
              <td>
                <span className={`${styles.rank} ${MEDALS[index] ?? ''}`}>{index + 1}</span>
              </td>
              <td>
                {row.player ? (
                  <Link href={row.href ?? `/users/${row.id}`} className={styles.person}>
                    <Avatar person={row.player} size={28} level={row.player.card?.level.key} decorative />
                    <span>
                      {row.name}
                      {row.player.card && <span className="visually-hidden">, {row.player.card.level.label} səviyyə</span>}
                    </span>
                  </Link>
                ) : row.href ? (
                  <Link href={row.href}>{row.name}</Link>
                ) : (
                  <span>{row.name}</span>
                )}
                {mine.includes(row.id) && <span className={styles.mineTag}>{mineLabel}</span>}
              </td>
              <td>{row.record.played}</td>
              <td>{row.record.wins}</td>
              <td>{row.record.draws}</td>
              <td>{row.record.losses}</td>
              <td className={styles.wide}>
                {row.record.scored}:{row.record.conceded}
              </td>
              <td className={styles.points}>{row.record.points}</td>
              <td className={styles.wide}>
                <FormPills form={row.record.form} small />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
