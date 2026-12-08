import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createApp } from '../../apps/api/src/bootstrap'
import {
  createDatabase,
  ModelConnection,
  User,
  Session,
  WorkspaceMember,
  Workspace,
  App,
  In,
} from '../../packages/database/src'
import { WorkflowRunner } from '../../apps/worker/src/workflow-runner'
import { OpenAICompatibleGateway } from '../../packages/workflow-engine/src'
async function main() {
  const admin = createDatabase()
  await admin.initialize()
  const schema = 'models_' + randomUUID().replaceAll('-', '')
  const original = process.env.DATABASE_URL!
  const url = new URL(original)
  url.searchParams.set('options', '-csearch_path=' + schema)
  await admin.query(`CREATE SCHEMA "${schema}"`)
  process.env.DATABASE_URL = url.toString()
  const db = createDatabase()
  await db.initialize()
  await db.runMigrations()
  const app = await createApp()
  await app.listen(0, '127.0.0.1')
  const base = await app.getUrl()
  const users: string[] = [],
    spaces: string[] = []
  async function call(
    path: string,
    token = '',
    method = 'GET',
    body?: unknown,
    extra: Record<string, string> = {},
  ) {
    const response = await fetch(base + '/api/v1' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return {
      status: response.status,
      body: response.status === 204 ? null : await response.json(),
      headers: response.headers,
    }
  }
  try {
    async function register() {
      const r = await call('/auth/register', '', 'POST', {
        name: '模型验收',
        email: `models-${randomUUID()}@test.local`,
        password: 'Models-test-1207-Only!',
      })
      assert.equal(r.status, 201)
      users.push(r.body.data.user.id)
      const token = r.body.data.accessToken
      const list = await call('/workspaces', token)
      const w = list.body.data[0].id
      spaces.push(w)
      return { token, w, user: r.body.data.user.id }
    }
    const owner = await register(),
      other = await register(),
      viewer = await register()
    await db
      .getRepository(WorkspaceMember)
      .save(
        db
          .getRepository(WorkspaceMember)
          .create({ userId: viewer.user, workspaceId: owner.w, role: 'viewer' }),
      )
    const root = `/workspaces/${owner.w}/model-connections`
    let r = await call(root, viewer.token, 'POST', {})
    assert.ok([400, 403].includes(r.status))
    const input = {
      name: '验收连接',
      baseUrl: 'https://api.deepseek.com',
      apiKey: process.env.LIVE_MODEL_TEST === 'true' ? process.env.MODEL_API_KEY : 'fixture-only',
      models: ['deepseek-flash'],
    }
    r = await call(root, owner.token, 'POST', input)
    assert.equal(r.status, 201, JSON.stringify(r.body))
    const connection = r.body.data
    assert.equal(connection.apiProtocol, 'chat_completions')
    assert.equal(connection.keyMask, '••••••••')
    assert.equal(connection.apiKey, undefined)
    assert.equal(connection.encryptedKey, undefined)
    r = await call(root, viewer.token)
    assert.equal(r.status, 200)
    assert.equal(r.body.data.length, 1)
    assert.equal(r.body.data[0].encryptedKey, undefined)
    r = await call(root + '/' + connection.id, other.token, 'PATCH', { name: '越权' })
    assert.equal(r.status, 404)
    r = await call(root + '/' + connection.id, viewer.token, 'PATCH', { name: '越权' })
    assert.equal(r.status, 403)
    const stored = await db
      .getRepository(ModelConnection)
      .createQueryBuilder('c')
      .addSelect('c.encryptedKey')
      .where('c.id=:id', { id: connection.id })
      .getOneOrFail()
    assert.notEqual(stored.encryptedKey, input.apiKey)
    r = await call(root + '/' + connection.id, owner.token, 'PATCH', { name: '已改名' })
    assert.equal(r.status, 200)
    const retained = await db
      .getRepository(ModelConnection)
      .createQueryBuilder('c')
      .addSelect('c.encryptedKey')
      .where('c.id=:id', { id: connection.id })
      .getOneOrFail()
    assert.equal(retained.encryptedKey, stored.encryptedKey)
    r = await call(root, owner.token, 'POST', { ...input, baseUrl: 'http://127.0.0.1:5432' })
    assert.equal(r.status, 400)
    r = await call(`/workspaces/${owner.w}/models`, owner.token)
    assert.ok(r.body.data.connections.some((c: any) => c.connectionId === connection.id))
    if (process.env.LIVE_MODEL_TEST === 'true') {
      r = await call(root + '/' + connection.id + '/test', owner.token, 'POST', {
        model: 'deepseek-flash',
      })
      assert.equal(r.status, 200)
      assert.equal(r.body.data.ok, true, JSON.stringify(r.body))
      const created = await call(`/workspaces/${owner.w}/apps`, owner.token, 'POST', {
        name: '模型闭环',
        type: 'workflow',
      })
      const appRoot = `/workspaces/${owner.w}/apps/${created.body.data.id}`
      const draft = await call(appRoot + '/workflow/draft', owner.token)
      const definition = draft.body.data.definition
      const llm = definition.nodes.find((n: any) => n.kind === 'llm')
      llm.config.model = 'deepseek-flash'
      llm.config.connectionId = connection.id
      llm.config.systemPrompt = 'Reply OK.'
      const saved = await call(
        appRoot + '/workflow/draft',
        owner.token,
        'PUT',
        { schemaVersion: 1, definition },
        { 'If-Match': draft.headers.get('etag')! },
      )
      assert.equal(saved.status, 200)
      const run = await call(appRoot + '/runs', owner.token, 'POST', {
        revision: saved.body.data.revision,
        inputs: { query: 'Reply OK.' },
      })
      assert.equal(run.status, 202, JSON.stringify(run.body))
      const runner = new WorkflowRunner(
        db,
        new OpenAICompatibleGateway({
          baseUrl: 'https://unreachable.invalid',
          apiKey: '',
          models: [],
        }),
      )
      await runner.runOnce()
      const detail = await call(appRoot + '/runs/' + run.body.data.id, owner.token)
      assert.equal(detail.body.data.status, 'succeeded', JSON.stringify(detail.body.data.errorCode))
      assert.ok(detail.body.data.output)
      console.log('PASS real encrypted-connection test and API → Worker → DeepSeek run.')
    }
    r = await call(root, owner.token, 'POST', { ...input, apiProtocol: 'unknown' })
    assert.equal(r.status, 400)
    r = await call(root + '/' + connection.id, owner.token, 'PATCH', { apiProtocol: 'responses' })
    assert.equal(r.status, 200)
    assert.equal(r.body.data.apiProtocol, 'responses')
    const changed = await db
      .getRepository(ModelConnection)
      .createQueryBuilder('c')
      .addSelect('c.encryptedKey')
      .where('c.id=:id', { id: connection.id })
      .getOneOrFail()
    assert.equal(changed.encryptedKey, stored.encryptedKey)
    r = await call(`/workspaces/${owner.w}/models`, owner.token)
    assert.equal(r.body.data.connections[0].apiProtocol, 'responses')
    const originalFetch = globalThis.fetch
    try {
      let captured = false
      globalThis.fetch = (async (url, init) => {
        if (String(url).startsWith('https://api.deepseek.com/')) {
          captured = true
          assert.equal(String(url), 'https://api.deepseek.com/responses')
          const payload = JSON.parse(init!.body as string)
          assert.equal(payload.store, false)
          assert.equal(payload.temperature, undefined)
          return Response.json({
            status: 'completed',
            output: [{ type: 'message', content: [{ type: 'output_text', text: 'OK' }] }],
          })
        }
        return originalFetch(url, init)
      }) as typeof fetch
      r = await call(root + '/' + connection.id + '/test', owner.token, 'POST', {
        model: 'deepseek-flash',
      })
      assert.equal(r.status, 200)
      assert.equal(r.body.data.ok, true)
      assert.equal(captured, true)
      globalThis.fetch = (async (url, init) =>
        String(url).startsWith('https://api.deepseek.com/')
          ? Response.json(
              { error: { type: 'insufficient_quota', message: 'private' } },
              { status: 429 },
            )
          : originalFetch(url, init)) as typeof fetch
      r = await call(root + '/' + connection.id + '/test', owner.token, 'POST', {
        model: 'deepseek-flash',
      })
      assert.equal(r.body.data.ok, false)
      assert.equal(r.body.data.errorCode, 'MODEL_QUOTA_EXCEEDED')
      assert.ok(!JSON.stringify(r.body).includes('private'))
    } finally {
      globalThis.fetch = originalFetch
    }

    r = await call(root + '/' + connection.id, owner.token, 'PATCH', { enabled: false })
    assert.equal(r.status, 200)
    r = await call(`/workspaces/${owner.w}/models`, owner.token)
    assert.equal(r.body.data.connections.length, 0)
    console.log(
      'PASS model connection encryption, redaction, preserve-key update, cross-space isolation, viewer permissions, endpoint policy, catalog and disable.',
    )
  } finally {
    await app.close()
    await db.destroy()
    process.env.DATABASE_URL = original
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
    await admin.destroy()
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
