import { APIError, type CollectionConfig, type FieldAccess } from 'payload'
import { jwtVerify } from 'jose'

import { invalidateGamesCache } from '../lib/cache-tags'
import { isAdmin, isAdminOrSelf } from './access'

const MIN_PASSWORD_LENGTH = 8

const adminOnlyField: FieldAccess = ({ req }) => (req.user as { role?: string } | undefined)?.role === 'admin'

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: ({ req }) => (req.user as { role?: string } | undefined)?.role === 'admin',
    // Google is the only way to sign up: the OAuth callback creates the account with
    // `overrideAccess`, so nothing needs a public create route.
    create: isAdmin,
    // Accounts hold emails and phone numbers: users only see their own.
    read: isAdminOrSelf,
    // The site edits profiles through /api/v1/me (validated, `overrideAccess`). Letting users write
    // their own row here let them set their email and password, then catch that address's first
    // Google sign-in, and skip the phone checks.
    update: isAdmin,
    delete: isAdmin,
  },
  admin: {
    useAsTitle: 'email',
  },
  hooks: {
    beforeOperation: [
      ({ args, operation }) => {
        if (operation === 'create' || operation === 'update' || operation === 'resetPassword') {
          const password = (args as { data?: { password?: unknown } }).data?.password
          if (typeof password === 'string' && password.length < MIN_PASSWORD_LENGTH) {
            throw new APIError(`Şifrə minimum ${MIN_PASSWORD_LENGTH} simvol olmalıdır.`, 400, undefined, true)
          }
        }
        return args
      },
    ],
    // An admin switching a reported card off, or correcting a name, takes it off every page at once.
    afterChange: [
      ({ doc, previousDoc, operation }) => {
        if (operation === 'update' && (doc.cardEnabled !== previousDoc?.cardEnabled || doc.fullName !== previousDoc?.fullName)) invalidateGamesCache()
        return doc
      },
    ],
  },
  auth: {
    // Payload's defaults, spelled out: 5 wrong passwords lock the account for 10 minutes.
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000,
    strategies: [
      {
        name: 'google',
        authenticate: async ({ headers, payload }) => {
          const cookieHeader = headers.get('cookie')
          const token = cookieHeader
            ?.split(';')
            .map((cookie) => cookie.trim())
            .find((cookie) => cookie.startsWith('google_session='))
            ?.split('=')[1]

          if (!token || !process.env.PAYLOAD_SECRET) {
            return { user: null }
          }

          try {
            const { payload: claims } = await jwtVerify(
              decodeURIComponent(token),
              new TextEncoder().encode(process.env.PAYLOAD_SECRET),
            )
            const result = await payload.find({
              collection: 'users',
              where: {
                googleId: {
                  equals: claims.sub,
                },
              },
              limit: 1,
            })

            const user = result.docs[0]
            // Issued before the person last signed out: the cookie was copied, or the sign-out is meant to end it.
            const signedOut = user?.sessionsValidFrom != null && (claims.iat ?? 0) * 1000 < Date.parse(user.sessionsValidFrom)
            return {
              user: user && !signedOut ? { ...user, collection: 'users' } : null,
            }
          } catch {
            return { user: null }
          }
        },
      },
    ],
  },
  fields: [
    {
      name: 'phoneNumber',
      type: 'text',
      unique: true,
    },
    {
      name: 'role',
      type: 'select',
      defaultValue: 'user',
      options: [
        { label: 'User', value: 'user' },
        { label: 'Admin', value: 'admin' },
      ],
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
    },
    {
      name: 'fullName',
      type: 'text',
      required: true,
    },
    {
      // "E-poçt bildirişləri" on the profile: emails about games this user joined (lib/notify.ts).
      name: 'emailNotifications',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'profilePicture',
      type: 'upload',
      relationTo: 'media',
    },
    {
      // Google profile picture, set at Google sign-in. Admin-only so users can't point it at
      // arbitrary hosts (next.config.ts only allows Google's image host).
      name: 'avatarUrl',
      type: 'text',
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: {
        readOnly: true,
      },
    },
    {
      // Times the user left a game within LATE_LEAVE_HOURS of kick-off (lib/attendance.ts); each
      // counts as half a no-show in "Etibarlılıq". Written by the leave route only.
      name: 'lateCancellations',
      type: 'number',
      defaultValue: 0,
      min: 0,
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: {
        readOnly: true,
        description: 'Last-minute cancellations (left a game within 3 hours of kick-off).',
      },
    },
    {
      // Player card (lib/player-card.ts). Off until the player turns it on: the card puts their name and
      // photo behind a public QR link. Edited through /api/v1/me like the rest of the profile.
      name: 'cardEnabled',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'cardPosition',
      type: 'select',
      options: [
        { label: 'Qapıçı', value: 'gk' },
        { label: 'Müdafiəçi', value: 'def' },
        { label: 'Yarımmüdafiəçi', value: 'mid' },
        { label: 'Hücumçu', value: 'fwd' },
      ],
    },
    {
      name: 'cardNumber',
      type: 'number',
      min: 1,
      max: 99,
    },
    {
      name: 'cardArena',
      type: 'relationship',
      relationTo: 'arenas',
    },
    {
      // Signing out ends every Google session issued before this moment: the session is a signed token with
      // no server-side record, so this is how a copied cookie stops working. Written by the logout route only.
      name: 'sessionsValidFrom',
      type: 'date',
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
    {
      name: 'googleId',
      type: 'text',
      unique: true,
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: {
        hidden: true,
      },
    },
  ]
}
