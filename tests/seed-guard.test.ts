import { describe, expect, it } from 'vitest'

import { seedRefusal } from '@/lib/seed-guard'

const remote = 'postgres://user:pw@ep-cool-name-123.eu-central-1.aws.neon.tech/neondb?sslmode=require'

describe('seed guard', () => {
  it('never runs on the production deployment, even when told to', () => {
    expect(seedRefusal({ VERCEL_ENV: 'production', DATABASE_URL: 'postgres://localhost/x', ALLOW_SEED: '1' })).toMatch(/production/)
  })

  it('refuses a remote database from a developer machine, so a pulled live URL cannot be wiped', () => {
    expect(seedRefusal({ DATABASE_URL: remote })).toMatch(/not on this machine/)
    expect(seedRefusal({})).toMatch(/no DATABASE_URL/)
    expect(seedRefusal({ DATABASE_URL: 'not a url' })).toMatch(/no DATABASE_URL/)
  })

  it('runs against a database on this machine', () => {
    for (const url of ['postgres://oyuna:oyuna@localhost:5432/oyuna', 'postgres://oyuna@127.0.0.1:5544/oyuna', 'postgres://u@[::1]/db']) {
      expect(seedRefusal({ DATABASE_URL: url }), url).toBeNull()
    }
  })

  it('runs in a Vercel preview build, and on a remote database only when asked', () => {
    expect(seedRefusal({ VERCEL_ENV: 'preview', DATABASE_URL: remote })).toBeNull()
    expect(seedRefusal({ ALLOW_SEED: '1', DATABASE_URL: remote })).toBeNull()
    expect(seedRefusal({ ALLOW_SEED: 'yes', DATABASE_URL: remote })).toMatch(/not on this machine/)
  })
})
