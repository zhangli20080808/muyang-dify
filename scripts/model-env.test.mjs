import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const modelNames = [
  ...readFileSync('packages/config/src/index.ts', 'utf8').matchAll(/^\s+(MODEL_\w+):/gm),
].map((m) => m[1])
test('Turbo forwards every declared MODEL variable to API and Worker, excluding web', () => {
  const env = {
    ...process.env,
    ...Object.fromEntries(modelNames.map((name) => [name, 'environment-test-only'])),
  }
  const raw = execFileSync('pnpm', ['exec', 'turbo', 'run', 'dev', '--dry=json'], {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30000,
    maxBuffer: 5 * 1024 * 1024,
  })
  const plan = JSON.parse(raw)
  for (const name of ['@zhiliu/api', '@zhiliu/worker']) {
    const task = plan.tasks.find((t) => t.package === name)
    assert.ok(task, `${name} task exists`)
    const forwarded = new Set(
      (task.environmentVariables.passthrough ?? []).map((entry) => entry.split('=')[0]),
    )
    for (const modelName of modelNames)
      assert.ok(forwarded.has(modelName), `${name} must receive ${modelName}`)
  }
  const web = plan.tasks.find((t) => t.package === '@zhiliu/web')
  assert.ok(
    !(web.environmentVariables.passthrough ?? []).some((entry) =>
      entry.startsWith('MODEL_API_KEY='),
    ),
  )
})
