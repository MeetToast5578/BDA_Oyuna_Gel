import type { CollectionConfig } from 'payload'

import { isAdmin } from './access'

/**
 * "MVP": one vote per player per game, for another player of that game (lib/mvp.ts). Written by
 * PUT /api/v1/games/{id}/mvp only, so the rules (who may vote, for whom, until when) live in one place.
 * The links aren't required: deleting a game or an account sets them to null instead of failing, and
 * the daily cleanup removes the rows left that way.
 */
export const MvpVotes: CollectionConfig = {
  slug: 'mvp-votes',
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  admin: {
    defaultColumns: ['game', 'voter', 'candidate', 'createdAt'],
    description: 'Players’ votes for the best player of a game. Created by the vote endpoint.',
  },
  // Also the ON CONFLICT target in lib/mvp.ts: a player has one vote per game, and may change it.
  indexes: [{ fields: ['game', 'voter'], unique: true }],
  fields: [
    { name: 'game', type: 'relationship', relationTo: 'games', index: true },
    { name: 'voter', type: 'relationship', relationTo: 'users' },
    { name: 'candidate', type: 'relationship', relationTo: 'users', index: true },
  ],
}
