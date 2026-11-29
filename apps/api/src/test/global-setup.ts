import { execFileSync } from 'node:child_process'
import { URL } from 'node:url'

export default async function globalSetup(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) return

  let databaseName: string
  try {
    databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\/+/, ''))
  } catch {
    throw new Error('API tests require a valid DATABASE_URL. Refusing to run integration tests.')
  }

  if (!databaseName.toLowerCase().includes('test')) {
    throw new Error(
      `Refusing to run API tests against database "${databaseName}". ` +
      'DATABASE_URL must point to a database whose name includes "test".'
    )
  }

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  })
}
