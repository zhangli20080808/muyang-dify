import { createDatabase } from './data-source'
async function main() {
  const db = createDatabase()
  try {
    await db.initialize()
    console.log(
      `TypeORM connection and metadata validated: ${db.entityMetadatas.length} entities; no client generation required.`,
    )
  } finally {
    if (db.isInitialized) await db.destroy()
  }
}
main().catch(() => {
  console.error('Database check failed; check configuration and schema.')
  process.exitCode = 1
})
