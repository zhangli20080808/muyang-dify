import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  createDatabase,
  User,
  Session,
  Workspace,
  WorkspaceMember,
  In,
} from '../../packages/database/src/index'
const exec = promisify(execFile),
  db = createDatabase()
async function main() {
  await db.initialize()
  const before = await db
    .getRepository(Workspace)
    .findOneOrFail({ where: { id: 'workspace_default' } })
  const users = await db.getRepository(User).count()
  if (db.isInitialized) await db.destroy()
  await exec('docker', [
    'compose',
    '--env-file',
    '.env',
    '-f',
    'infra/compose.dev.yml',
    'restart',
    'postgres',
  ])
  let connected = false
  for (let i = 0; i < 30; i++) {
    try {
      if (!db.isInitialized) await db.initialize()
      await db.query('SELECT 1')
      connected = true
      break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
  assert.ok(connected, 'PostgreSQL should recover')
  const after = await db
    .getRepository(Workspace)
    .findOneOrFail({ where: { id: 'workspace_default' } })
  assert.equal(after.name, before.name)
  assert.equal(after.createdAt.toISOString(), before.createdAt.toISOString())
  assert.equal(await db.getRepository(User).count(), users)
  if (db.isInitialized) await db.destroy()
  console.log('PASS: administrator and workspace retained after project PostgreSQL restart.')
}
main().catch((error: Error) => {
  console.error('Persistence check failed:', error.name)
  process.exitCode = 1
})
