import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { PrismaClient } from '../../packages/database/src/index'
const exec = promisify(execFile),
  db = new PrismaClient()
async function main() {
  const before = await db.workspace.findUniqueOrThrow({ where: { id: 'workspace_default' } })
  const users = await db.user.count()
  await db.$disconnect()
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
      await db.$queryRaw`SELECT 1`
      connected = true
      break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
  assert.ok(connected, 'PostgreSQL should recover')
  const after = await db.workspace.findUniqueOrThrow({ where: { id: 'workspace_default' } })
  assert.equal(after.name, before.name)
  assert.equal(after.createdAt.toISOString(), before.createdAt.toISOString())
  assert.equal(await db.user.count(), users)
  await db.$disconnect()
  console.log('PASS: administrator and workspace retained after project PostgreSQL restart.')
}
main().catch((error: Error) => {
  console.error('Persistence check failed:', error.name)
  process.exitCode = 1
})
