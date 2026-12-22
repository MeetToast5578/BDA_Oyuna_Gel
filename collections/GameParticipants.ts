import type { CollectionConfig } from 'payload'

import { invalidateGamesCache } from '../lib/cache-tags'
import { isAdmin, isAdminField, isAdminOrParticipant } from './access'

/** One row per player who joined a game. Written by POST /api/v1/games/[id]/join (lib/join-game.ts). */
export const GameParticipants: CollectionConfig = {
  slug: 'game-participants',
  access: {
    read: isAdminOrParticipant,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  admin: {
    defaultColumns: ['game', 'user', 'createdAt'],
    description: 'Players who joined a game. Created by the join endpoint, which also decrements the game\'s available spots.',
  },
  // Also the ON CONFLICT target in lib/join-game.ts: a user can hold at most one spot per game.
  indexes: [{ fields: ['game', 'user'], unique: true }],
  fields: [
    {
      name: 'game',
      type: 'relationship',
      relationTo: 'games',
      required: true,
      index: true,
    },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
    },
    {
      name: 'name',
      type: 'text',
      admin: {
        description:
          "Name the player gave in step 1 of the join form. The site shows the account's name, and this one only once the account is gone.",
      },
    },
    {
      name: 'side',
      type: 'select',
      required: true,
      options: [
        { label: 'Home', value: 'home' },
        { label: 'Away', value: 'away' },
      ],
      admin: {
        description: 'Which half of the game the player is on. Each side holds half of maxPlayers (lib/team-logic.ts).',
      },
    },
    {
      name: 'attendance',
      type: 'select',
      options: [
        { label: 'Came', value: 'came' },
        { label: 'Absent', value: 'absent' },
      ],
      admin: {
        description: 'Marked by the host after kick-off (up to 7 days): did the player come? Empty means not marked. Feeds "Etibarlılıq" on profiles.',
      },
    },
    {
      name: 'promotedAt',
      type: 'date',
      admin: {
        readOnly: true,
        description: 'Set when the player took a spot that came back to a full game from its waitlist, not by joining.',
      },
    },
    {
      name: 'phone',
      type: 'text',
      access: {
        read: isAdminField,
      },
      admin: {
        description: 'Number the player gave in the join form. Visible to admins, and to the host when "Phone Shared" is on.',
      },
    },
    {
      name: 'phoneShared',
      type: 'checkbox',
      defaultValue: false,
      access: { read: isAdminField },
      admin: {
        readOnly: true,
        description: 'The form told the player that the host sees the number. Off for numbers given before hosts could see them.',
      },
    },
  ],
  hooks: {
    afterChange: [({ doc }) => {
      invalidateGamesCache()
      return doc
    }],
    afterDelete: [({ doc }) => {
      invalidateGamesCache()
      return doc
    }],
  },
}
