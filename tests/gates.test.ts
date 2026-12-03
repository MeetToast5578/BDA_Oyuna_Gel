import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GET as reminders } from '@/app/api/cron/reminders/route'
import { config, proxy } from '@/proxy'

afterEach(() => vi.unstubAllEnvs())

const visit = (path: string, cookie?: string) => proxy(new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie } : {} }))
/** Where a response sends the visitor, or null when it lets them through. */
const redirectedTo = (response: Response) => (response.status === 307 ? new URL(response.headers.get('location') ?? '').pathname + new URL(response.headers.get('location') ?? '').search : null)

describe('sign-in redirect (proxy.ts)', () => {
  it('sends a signed-out visitor to the login page, remembering where they were going', () => {
    expect(redirectedTo(visit('/profile'))).toBe('/login?next=%2Fprofile')
    expect(redirectedTo(visit('/games/new?sport=tennis&level=high'))).toBe('/login?next=%2Fgames%2Fnew%3Fsport%3Dtennis%26level%3Dhigh')
    expect(redirectedTo(visit('/games/12?join=1'))).toBe('/login?next=%2Fgames%2F12%3Fjoin%3D1')
  })

  it('lets a visitor with either session cookie through, and a plain game page for anyone', () => {
    expect(redirectedTo(visit('/profile', 'google_session=abc'))).toBeNull()
    expect(redirectedTo(visit('/notifications', 'payload-token=abc'))).toBeNull()
    expect(redirectedTo(visit('/games/12'))).toBeNull()
  })

  it('covers every page that needs an account', () => {
    const paths = config.matcher.filter((entry): entry is string => typeof entry === 'string')
    for (const page of ['/profile', '/notifications', '/venues/suggest', '/games/new', '/teams/new', '/teams/join/:code', '/games/:id/edit']) expect(paths).toContain(page)
    expect(config.matcher).toContainEqual({ source: '/games/:id', has: [{ type: 'query', key: 'join', value: '1' }] })
  })
})

describe('reminders cron (/api/cron/reminders)', () => {
  const call = (authorization?: string) => reminders(new Request('http://localhost/api/cron/reminders', { headers: authorization ? { authorization } : {} }))

  it('refuses everyone without the secret, including when none is configured', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    expect((await call()).status).toBe(401)
    expect((await call('Bearer wrong')).status).toBe(401)
    expect((await call('s3cret')).status).toBe(401)

    // No secret set: a caller sending the word "undefined" or an empty bearer must not match it.
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('Bearer undefined')).status).toBe(401)
    expect((await call('Bearer ')).status).toBe(401)
  })
})
