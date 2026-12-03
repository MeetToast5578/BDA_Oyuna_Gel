import 'dotenv/config'
import { afterAll, beforeEach, vi } from 'vitest'

// Outside a Next.js request there is no cache to hint at: `cacheLife` would throw, so the hints do nothing and the
// cached reads run plain (the cache itself is Next's, and not what these tests are about).
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  cacheLife: () => {},
  cacheTag: () => {},
  revalidateTag: () => {},
}))

// Tests create games, clubs and joins far faster than a person would. Each test starts with fresh
// rate-limit budgets (files run one at a time, see vitest.config.ts, so nothing else is counting).
// `pg` is the driver @payloadcms/db-postgres already brings.
if (process.env.DATABASE_URL) {
  const { default: pg } = await import('pg')
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  beforeEach(async () => {
    await client.query('DELETE FROM rate_limits')
  })
  afterAll(async () => {
    await client.end()
  })
}
