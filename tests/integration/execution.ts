import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createDatabase, WorkflowRun, WorkspaceMember } from '../../packages/database/src/index'
import { createApp } from '../../apps/api/src/bootstrap'
import { WorkflowRunner } from '../../apps/worker/src/workflow-runner'
import { ExecutionError, type ModelGateway } from '../../packages/workflow-engine/src/index'
async function main() {
  const admin = createDatabase(),
    schema = 'execution_' + randomUUID().replaceAll('-', '')
  await admin.initialize()
  const originalUrl = process.env.DATABASE_URL!,
    testUrl = new URL(originalUrl)
  testUrl.searchParams.set('options', '-csearch_path=' + schema)
  await admin.query(`CREATE SCHEMA "${schema}"`)
  process.env.DATABASE_URL = testUrl.toString()
  process.env.MODEL_API_KEY = 'fixture-secret-only'
  process.env.MODEL_IDS = 'unit-model'
  const db = createDatabase(),
    app = await createApp()
  try {
    await db.initialize()
    await db.runMigrations()
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    async function call(
      path: string,
      token = '',
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ) {
      const r = await fetch(base + '/api/v1' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return { status: r.status, data: r.status === 204 ? undefined : await r.json() }
    }
    async function account(name: string) {
      const r = await call('/auth/register', '', 'POST', {
        name,
        email: randomUUID() + '@test.local',
        password: 'Execution-fixture-test-only!',
      })
      assert.equal(r.status, 201)
      const token = r.data.data.accessToken,
        spaces = await call('/workspaces', token)
      return { token, id: r.data.data.user.id, w: spaces.data.data[0].id }
    }
    const user = await account('执行验收'),
      other = await account('隔离验收'),
      token = user.token,
      root = `/workspaces/${user.w}/apps`
    const a = await call(root, token, 'POST', { name: '执行测试', type: 'workflow' })
    assert.equal(a.status, 201)
    const path = root + '/' + a.data.data.id
    const draft = await call(path + '/workflow/draft', token),
      d = draft.data.data.definition
    d.nodes[1].config.model = 'unit-model'
    d.nodes[1].config.userPrompt = 'old snapshot {{start.query}}'
    assert.equal(
      (
        await call(
          path + '/workflow/draft',
          token,
          'PUT',
          { schemaVersion: 1, definition: d },
          { 'If-Match': '"1"' },
        )
      ).status,
      200,
    )
    const models = await call(`/workspaces/${user.w}/models`, token)
    assert.deepEqual(models.data.data, { configured: true, legacyConfigured: true, connections: [], models: ['unit-model'] })
    assert.ok(!JSON.stringify(models).includes('fixture-secret-only'))
    assert.equal(
      (await call(path + '/runs', token, 'POST', { revision: 1, inputs: { query: 'x' } })).status,
      412,
    )
    assert.equal(
      (await call(path + '/runs', token, 'POST', { revision: 2, inputs: { query: 2 } })).status,
      400,
    )
    const created = await call(path + '/runs', token, 'POST', {
      revision: 2,
      inputs: { query: 'hello' },
    })
    assert.equal(created.status, 202)
    const id = created.data.data.id
    d.nodes[1].config.userPrompt = 'new snapshot'
    assert.equal(
      (
        await call(
          path + '/workflow/draft',
          token,
          'PUT',
          { schemaVersion: 1, definition: d },
          { 'If-Match': '"2"' },
        )
      ).status,
      200,
    )
    let calls = 0
    const model: ModelGateway = {
      generate: async (r) => {
        calls++
        assert.equal(r.userPrompt, 'old snapshot hello')
        await r.onDelta?.('fixture partial')
        return { content: 'fixture output', usage: { inputTokens: 3, outputTokens: 2 } }
      },
    }
    const one = new WorkflowRunner(db, model),
      two = new WorkflowRunner(db, model)
    const claimed = await Promise.all([one.runOnce(), two.runOnce()])
    assert.equal(claimed.filter(Boolean).length, 1)
    assert.equal(calls, 1)
    const completed = await call(path + '/runs/' + id, token)
    assert.equal(completed.data.data.status, 'succeeded')
    assert.deepEqual(completed.data.data.output, { answer: 'fixture output' })
    assert.equal(completed.data.data.nodes.length, 3)
    assert.equal((await call(path + '/runs/' + id, other.token)).status, 404)
    await db
      .getRepository(WorkspaceMember)
      .save({ workspaceId: user.w, userId: other.id, role: 'viewer' })
    assert.equal((await call(path + '/runs/' + id, other.token)).status, 200)
    assert.equal(
      (await call(path + '/runs', other.token, 'POST', { revision: 3, inputs: { query: 'x' } }))
        .status,
      403,
    )
    assert.equal((await call(path + '/runs/' + id + '/cancel', other.token, 'POST')).status, 403)
    const events = await fetch(base + '/api/v1' + path + '/runs/' + id + '/events', {
      headers: { Authorization: 'Bearer ' + token },
    })
    assert.equal(events.headers.get('content-type')?.startsWith('text/event-stream'), true)
    const stream = await events.text()
    assert.ok(stream.includes('event: complete'))
    assert.equal((stream.match(/event: node/g) ?? []).length, 7)
    const replay = await fetch(base + '/api/v1' + path + '/runs/' + id + '/events?after=7', {
      headers: { Authorization: 'Bearer ' + token },
    })
    assert.ok(!(await replay.text()).includes('event: node'))
    const next = await call(path + '/runs', token, 'POST', {
        revision: 3,
        inputs: { query: 'cancel' },
      }),
      nextId = next.data.data.id
    const cancelled = new WorkflowRunner(db, {
      generate: async (r) =>
        new Promise((resolve, reject) => {
          r.signal.addEventListener('abort', () => reject(new ExecutionError('CANCELLED')), {
            once: true,
          })
          if (r.signal.aborted) reject(new ExecutionError('CANCELLED'))
        }),
    })
    const running = cancelled.runOnce()
    for (let i = 0; i < 100; i++) {
      const state = await db.getRepository(WorkflowRun).findOneByOrFail({ id: nextId })
      if (state.status === 'running') break
      await new Promise((r) => setTimeout(r, 10))
    }
    await call(path + '/runs/' + nextId + '/cancel', token, 'POST')
    await running
    assert.equal((await call(path + '/runs/' + nextId, token)).data.data.status, 'cancelled')
    const queued = await call(path + '/runs', token, 'POST', {
      revision: 3,
      inputs: { query: 'queued cancel' },
    })
    await call(path + '/runs/' + queued.data.data.id + '/cancel', token, 'POST')
    assert.equal(
      (await call(path + '/runs/' + queued.data.data.id, token)).data.data.status,
      'cancelled',
    )
    const lost = await call(path + '/runs', token, 'POST', {
      revision: 3,
      inputs: { query: 'lost' },
    })
    await db
      .getRepository(WorkflowRun)
      .update(
        { id: lost.data.data.id },
        { status: 'running', workerId: 'lost', leaseExpiresAt: new Date(0) },
      )
    await one.runOnce()
    assert.equal(
      (await call(path + '/runs/' + lost.data.data.id, token)).data.data.errorCode,
      'WORKER_LOST',
    )
    console.log(
      'PASS execution: isolated schema, snapshots, claim-once, inputs, roles, SSE replay, cancel, worker-loss recovery. Model responses are fixtures, not a real provider call.',
    )
  } finally {
    await app.close()
    if (db.isInitialized) await db.destroy()
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
    await admin.destroy()
    process.env.DATABASE_URL = originalUrl
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : 'Execution checks failed')
  process.exitCode = 1
})
