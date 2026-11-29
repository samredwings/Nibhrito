import { execFileSync } from 'node:child_process'
import { URL } from 'node:url'

// Keep legacy route tests in their historical unauthenticated mode by default.
// The chat-loop suite explicitly enables auth while exercising the PIN gate.
if (process.env.NIBHRITO_AUTH === undefined) {
  process.env.NIBHRITO_AUTH = 'off'
}

/**
 * Apply migrations once before the API integration suite. Never allow this
 * suite to point at a developer database: the tests truncate its tables.
 */
export async function setup(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('API integration tests require DATABASE_URL pointing to a disposable test database.')
  }

  let databaseName: string
  try {
    const pathname = new URL(databaseUrl).pathname
    databaseName = decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1))
  } catch {
    throw new Error('API integration tests require a valid DATABASE_URL.')
  }

  if (!databaseName.toLowerCase().includes('test')) {
    throw new Error(
      `Refusing to run API integration tests against database "${databaseName}". ` +
      'The database name must include "test".'
    )
  }

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  })
}

export default setup
