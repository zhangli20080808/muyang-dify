import { KnowledgeStore } from '@zhiliu/knowledge'
import { WorkflowRunner } from './workflow-runner'
import { OpenAICompatibleGateway } from '@zhiliu/workflow-engine'
import { createDatabase, WorkerHeartbeat } from '@zhiliu/database'
import { config } from '@zhiliu/config'
import { randomUUID } from 'node:crypto'
const settings = config()
const db = createDatabase()
const id = randomUUID()
const runner = new WorkflowRunner(
  db,
  new OpenAICompatibleGateway({
    baseUrl: settings.MODEL_BASE_URL,
    apiKey: settings.MODEL_API_KEY ?? '',
    models: settings.MODEL_IDS.split(',').map((s) => s.trim()),
    timeoutMs: settings.MODEL_TIMEOUT_MS,
    maxTokens: settings.MODEL_MAX_TOKENS,
    tokenParameter: settings.MODEL_TOKEN_PARAMETER,
    disableThinking: settings.MODEL_DISABLE_THINKING === 'true',
  }),
)
let activeRun: Promise<unknown> | undefined
let stopping = false
let timer: ReturnType<typeof setTimeout>
async function tick() {
  try {
    if (!db.isInitialized) await db.initialize()
    await db.getRepository(WorkerHeartbeat).upsert({ id, updatedAt: new Date() }, ['id'])
    if (!stopping && !activeRun) {
      activeRun = runner
        .runOnce()
        .then(() => new KnowledgeStore(db, settings).runOnce())
        .catch(() => console.error('Workflow worker failed; retrying queue poll.'))
        .finally(() => {
          activeRun = undefined
        })
    }
  } catch {
    console.error('Worker heartbeat failed; retrying.')
  }
  if (!stopping) timer = setTimeout(tick, 5000)
}
async function shutdown() {
  if (stopping) return
  stopping = true
  clearTimeout(timer)
  runner.stop()
  await activeRun
  if (db.isInitialized) {
    await db.getRepository(WorkerHeartbeat).delete({ id })
    await db.destroy()
  }
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
void tick()
console.log('Worker started: heartbeat and workflow queue enabled.')
