import type { CollectionConfig, FieldAccess } from 'payload'

import { invalidateGamesCache } from '../lib/cache-tags'
import { isAdmin } from './access'

/**
 * The host's own contact details: the host and admins only. Joined players see them through /api/v1
 * (which reads with `overrideAccess` and checks the viewer itself); Payload's own REST route, which is
 * open to everyone for reading games, must not.
 */
const hostOrAdminField: FieldAccess = ({ req, doc }) => {
  const user = req.user as { id: number | string; role?: string } | null
  if (!user) return false
  if (user.role === 'admin') return true
  const host = doc?.host as { id?: number | string } | number | string | undefined
  return (typeof host === 'object' ? host?.id : host) === user.id
}

export const Games: CollectionConfig = {
  slug: 'games',
  // Every write the site makes goes through /api/v1, which validates it and then writes with
  // `overrideAccess`. Payload's own REST route (/api/games) is for the admin panel only: open to
  // hosts, it let them set `status`, `availablePlayers` or a past `scheduledAt` past every rule.
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  defaultPopulate: {
    host: true,
  },
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    { name: 'isDemo', type: 'checkbox', defaultValue: false, admin: { description: 'Labelled example only; joining is disabled.' } },
    { name: 'demoKey', type: 'text', unique: true, admin: { readOnly: true, description: 'Stable key used by the add-only demo refresh.' } },
    {
      name: 'title',
      type: 'text',
      required: true,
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
      name: 'coverImage',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Cover shown on game cards, served as thumbnail and full-size WebP.',
      },
    },
    {
      name: 'image',
      type: 'text',
      admin: {
        description: 'Fallback public image path, used when no cover image is uploaded. Without either, the sport\'s default image is used.',
      },
    },
    {
      name: 'arena',
      type: 'relationship',
      relationTo: 'arenas',
      required: true,
    },
    {
      name: 'level',
      type: 'select',
      required: true,
      options: [
        { label: 'Beginner', value: 'beginner' },
        { label: 'Medium', value: 'medium' },
        { label: 'High', value: 'high' },
      ],
    },
    {
      // Every new game gets one (createGame, and the beforeValidate hook below). It is only ever empty
      // on a game that already happened when its host deleted their account: that game stays in the
      // other players' history (deleteMyAccount).
      name: 'host',
      type: 'relationship',
      relationTo: 'users',
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'remindedAt',
      type: 'date',
      admin: {
        readOnly: true,
        description: 'When its players were sent "Oyununuz 2 saata başlayır" (/api/cron/reminders), so they get it once.',
      },
    },
    {
      name: 'attendanceRemindedAt',
      type: 'date',
      admin: {
        readOnly: true,
        description: 'When the host was reminded to mark who came (/api/cron/reminders), so they get it once.',
      },
    },
    {
      name: 'groupLink',
      type: 'text',
      admin: {
        description: 'WhatsApp or Telegram group invite link. Shown only to the host and players who joined; emptied 30 days after the game.',
      },
      access: { read: hostOrAdminField },
    },
    {
      name: 'contactPhone',
      type: 'text',
      admin: {
        description: 'Host\'s contact number. The API only shows it to players who joined and to the host.',
      },
      access: { read: hostOrAdminField },
    },
    {
      name: 'homeTeam',
      type: 'relationship',
      relationTo: 'teams',
    },
    {
      name: 'awayTeam',
      type: 'relationship',
      relationTo: 'teams',
    },
    {
      name: 'scheduledAt',
      type: 'date',
      required: true,
      // Every game list filters and sorts on it.
      index: true,
    },
    {
      name: 'maxPlayers',
      type: 'number',
      min: 1,
      required: true,
    },
    {
      name: 'availablePlayers',
      type: 'number',
      min: 0,
      required: true,
    },
    // Empty until the host reports a score, so an unreported game can't pass for a 0–0 draw.
    {
      name: 'homeScore',
      type: 'number',
    },
    {
      name: 'awayScore',
      type: 'number',
    },
    {
      name: 'resultStatus',
      type: 'select',
      options: [
        { label: 'Reported', value: 'reported' },
        { label: 'Confirmed', value: 'confirmed' },
        { label: 'Disputed', value: 'disputed' },
      ],
    },
    {
      name: 'resultReportedAt',
      type: 'date',
    },
    {
      name: 'resultConfirmedBy',
      type: 'relationship',
      relationTo: 'users',
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'scheduled',
      options: [
        { label: 'Scheduled', value: 'scheduled' },
        { label: 'Live', value: 'live' },
        { label: 'Finished', value: 'finished' },
        { label: 'Cancelled', value: 'cancelled' },
      ],
    },
  ],
  hooks: {
    beforeValidate: [
      ({ data, operation, req }) => {
        if (operation === 'create' && data && req.user) {
          data.host = req.user.id

          if (data.availablePlayers === undefined && data.maxPlayers !== undefined) {
            data.availablePlayers = data.maxPlayers
          }
        }

        return data
      },
    ],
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
