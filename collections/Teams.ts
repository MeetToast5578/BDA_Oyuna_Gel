import type { CollectionConfig } from 'payload'

import { isHexColor } from '../lib/player-card'
import { isAdmin, isAdminField } from './access'

/** Clubs: a named team of members that can stand on a side of a game (docs/teams-and-stats-plan.md). */
export const Teams: CollectionConfig = {
  slug: 'teams',
  // Without rules Payload lets any signed-in user edit or delete any team. Clubs will be written
  // through /api/v1 with `overrideAccess` (docs/teams-and-stats-plan.md, Phase 5), like games.
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  admin: {
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'shortName',
      type: 'text',
    },
    {
      name: 'sport',
      type: 'select',
      required: true,
      options: [
        { label: 'Football', value: 'football' },
        { label: 'Basketball', value: 'basketball' },
        { label: 'Tennis', value: 'tennis' },
      ],
    },
    {
      name: 'members',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
    },
    {
      name: 'captain',
      type: 'relationship',
      relationTo: 'users',
      admin: {
        description: 'Empty once the last member leaves; the club stays so its old games keep their record.',
      },
    },
    {
      // Club-branded player cards (lib/player-card.ts): members of a club with a colour get their card in
      // its colours and logo. Set by admins only, for partner clubs, so the branding is never self-served.
      name: 'cardColor',
      type: 'text',
      validate: (value: string | null | undefined) => !value || isHexColor(value) || 'Use a colour like #0b5d3b.',
      admin: {
        description: 'Card colour, e.g. #0b5d3b. Dark enough for white text. Leave empty for the normal Bronze/Silver/Gold card.',
      },
    },
    {
      name: 'cardAccent',
      type: 'text',
      validate: (value: string | null | undefined) => !value || isHexColor(value) || 'Use a colour like #f4c430.',
      admin: { description: 'Card accent colour for the level badge and small text. White when empty.' },
    },
    {
      name: 'cardLogo',
      type: 'upload',
      relationTo: 'media',
      admin: { description: 'Club logo on the card; a PNG with a transparent background looks best.' },
    },
    {
      name: 'inviteCode',
      type: 'text',
      unique: true,
      access: {
        read: isAdminField,
      },
      admin: {
        description: 'Secret code in the invite link. Shown to the captain by the club endpoint, and here to admins only.',
      },
    },
  ],
}