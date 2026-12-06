import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startInfra } from './infra-up.mjs'
async function fake(t, body) {
  const dir = await mkdtemp(join(tmpdir(), 'zhiliu-docker-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const executable = join(dir, 'docker')
  await writeFile(executable, '#!/bin/sh\n' + body, { mode: 0o755 })
  return { executable, checkTimeoutMs: 5000, startTimeoutMs: 1000 }
}
test('unresponsive Docker engine exits before Compose', async (t) => {
  const opts = await fake(t, 'exec sleep 30')
  await assert.rejects(startInfra({ ...opts, checkTimeoutMs: 200 }), /Docker 引擎未响应/)
})
test('unresponsive Compose times out', async (t) => {
  const opts = await fake(t, 'if [ "$1" = info ]; then exit 0; fi; exec sleep 30')
  await assert.rejects(startInfra(opts), /Compose 启动超时/)
})
test('Compose errors propagate and success finishes', async (t) => {
  const failed = await fake(t, 'if [ "$1" = info ]; then exit 0; fi; exit 2')
  await assert.rejects(startInfra(failed), /退出码 2/)
  const success = await fake(t, 'exit 0')
  await startInfra(success)
})
