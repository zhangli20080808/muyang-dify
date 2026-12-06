import { createDatabase, WorkerHeartbeat } from '@zhiliu/database'
import { config } from '@zhiliu/config'
import { randomUUID } from 'node:crypto'
config()
const db = createDatabase()
const id = randomUUID()
let stopping = false
let timer: ReturnType<typeof setTimeout>
async function tick() {
  try {
    if (!db.isInitialized) await db.initialize()
    await db.getRepository(WorkerHeartbeat).upsert({ id, updatedAt: new Date() }, ['id'])
  } catch {
    console.error('Worker heartbeat failed; retrying.')
  }
  if (!stopping) timer = setTimeout(tick, 5000)
}
async function shutdown() {
  if (stopping) return
  stopping = true
  clearTimeout(timer)
  if (db.isInitialized) {
    await db.getRepository(WorkerHeartbeat).delete({ id })
    await db.destroy()
  }
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
void tick()
console.log('Worker started: foundation heartbeat only; workflow jobs arrive in phase 3.')
