import { createDatabase } from './data-source'
async function main() {
  const db = createDatabase()
  try {
    await db.initialize()
    await db.runMigrations({ transaction: 'all' })
    console.log('TypeORM migrations completed; existing PostgreSQL tables and data preserved.')
  } finally {
    if (db.isInitialized) await db.destroy()
  }
}
main().catch(() => {
  console.error('Database migrate failed; check configuration and schema.')
  process.exitCode = 1
})
