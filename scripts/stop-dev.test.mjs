import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { stopDev } from './stop-dev.mjs'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'zhiliu-dev-stop-'))
  await writeFile(
    join(root, 'next'),
    `
    const net = require('node:net')
    const { spawn } = require('node:child_process')
    const worker = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port, worker: worker.pid }))
  `,
  )
  const child = spawn(process.execPath, [join(root, 'next'), 'dev'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  })
  const exited = once(child, 'exit')
  const [info] = await once(child, 'message')
  return {
    root,
    child,
    info,
    exited,
    async close() {
      for (const pid of [child.pid, info.worker]) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch (error) {
          if (error.code !== 'ESRCH') throw error
        }
      }
      await exited
      await rm(root, { recursive: true, force: true })
    },
  }
}

test('stops the project listener and its background worker, then permits repeated cleanup', async () => {
  const f = await fixture()
  try {
    await stopDev({ root: f.root, ports: [f.info.port] })
    await f.exited
    assert.throws(() => process.kill(f.info.worker, 0), { code: 'ESRCH' })
    await stopDev({ root: f.root, ports: [f.info.port] })
  } finally {
    await f.close()
  }
})

test('refuses to kill another project using the requested port', async () => {
  const f = await fixture()
  const otherRoot = await mkdtemp(join(tmpdir(), 'zhiliu-unrelated-'))
  try {
    await assert.rejects(stopDev({ root: otherRoot, ports: [f.info.port] }), /仍被进程/)
    assert.doesNotThrow(() => process.kill(f.child.pid, 0))
    assert.doesNotThrow(() => process.kill(f.info.worker, 0))
  } finally {
    await f.close()
    await rm(otherRoot, { recursive: true, force: true })
  }
})
