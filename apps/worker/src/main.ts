import { db } from '@zhiliu/database'
import { config } from '@zhiliu/config'
import { randomUUID } from 'node:crypto'
config()
const id = randomUUID()
let stopping = false
let timer: ReturnType<typeof setTimeout>
async function tick() {
  try {
    await db.workerHeartbeat.upsert({
      where: { id },
      create: { id },
      update: { updatedAt: new Date() },
    })
  } catch {
    console.error('Worker heartbeat failed; retrying.')
  }
  if (!stopping) timer = setTimeout(tick, 5000)
}
async function shutdown() {
  if (stopping) return
  stopping = true
  clearTimeout(timer)
  await db.workerHeartbeat.deleteMany({ where: { id } })
  await db.$disconnect()
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
void tick()
console.log('Worker started: foundation heartbeat only; workflow jobs arrive in phase 3.')
