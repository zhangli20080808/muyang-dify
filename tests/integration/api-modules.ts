import 'reflect-metadata'
import { spawn } from 'node:child_process'
import { db } from '../../packages/database/src/index'
import { createApp } from '../../apps/api/src/bootstrap'

// Start a fresh Nest application so the checks exercise module wiring and DI,
// independently of any developer server already listening on the normal port.
async function main() {
  const app = await createApp()
  try {
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    for (const file of ['foundation', 'registration']) {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(process.execPath, ['--import', 'tsx', `tests/integration/${file}.ts`], {
          env: { ...process.env, API_URL: base },
          stdio: 'inherit',
        })
        child.on('error', reject)
        child.on('exit', (code) =>
          code === 0 ? resolve() : reject(new Error(`${file} checks exited with ${code}`)),
        )
      })
    }
  } finally {
    await app.close()
    await db.$disconnect()
  }
}
main().catch((error: Error) => {
  console.error('API module checks failed:', error.message)
  process.exitCode = 1
})
