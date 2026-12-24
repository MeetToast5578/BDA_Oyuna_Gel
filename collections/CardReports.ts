import type { CollectionConfig } from 'payload'

import { isAdmin } from './access'

/**
 * "Şikayət et" on a player's public card: a name or photo someone finds unsuitable. An admin reads
 * it here and, if it is right, switches the player's card off under Users. Sent through
 * /api/v1/users/{id}/report only; one report per reporter and player.
 */
export const CardReports: CollectionConfig = {
  slug: 'card-reports',
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  admin: {
    defaultColumns: ['reportedUser', 'reason', 'status', 'reporter', 'createdAt'],
    description: 'Player cards people reported. To act on one, untick "Card enabled" on the user, then mark it handled.',
  },
  indexes: [{ fields: ['reportedUser', 'reporter'], unique: true }],
  fields: [
    // Not required: deleting either account sets the link to null instead of failing on a NOT NULL column.
    { name: 'reportedUser', type: 'relationship', relationTo: 'users', index: true },
    { name: 'reporter', type: 'relationship', relationTo: 'users' },
    {
      name: 'reason',
      type: 'select',
      required: true,
      options: [
        { label: 'Name', value: 'name' },
        { label: 'Photo', value: 'photo' },
        { label: 'Other', value: 'other' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Handled', value: 'handled' },
      ],
    },
  ],
}
