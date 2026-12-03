/**
 * Why `npm run seed` must not run here, or null when it may. The seed wipes games, venues and teams.
 * A Vercel preview build is where sample data is meant to be written (`vercel-build`); anywhere else the
 * database has to be on this machine, or `ALLOW_SEED=1` says a disposable remote one is meant.
 */
export function seedRefusal(env: Record<string, string | undefined>) {
  if (env.VERCEL_ENV === 'production') return 'refusing to run on the production deployment'
  if (env.VERCEL_ENV === 'preview' || env.ALLOW_SEED === '1') return null
  let host = ''
  try {
    host = new URL(env.DATABASE_URL ?? '').hostname
  } catch {
    // No usable DATABASE_URL: treated as not local below.
  }
  if (['localhost', '127.0.0.1', '[::1]'].includes(host)) return null
  return `the database is not on this machine (${host || 'no DATABASE_URL'}); set ALLOW_SEED=1 if it is a disposable one`
}
