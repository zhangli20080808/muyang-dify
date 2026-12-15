import 'reflect-metadata'
import { chapters } from '../../apps/web/src/app/learn/course'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createApp } from '../../apps/api/src/bootstrap'
import {
  createDatabase,
  WorkspaceMember,
  WorkflowRelease,
  AppApiKey,
} from '../../packages/database/src'
import { WorkflowRunner } from '../../apps/worker/src/workflow-runner'
import { OpenAICompatibleGateway } from '../../packages/workflow-engine/src'
async function main() {
  delete process.env.DISABLE_REGISTRATION
  const original = process.env.DATABASE_URL!,
    admin = createDatabase()
  await admin.initialize()
  const schema = 'publications_' + randomUUID().replaceAll('-', ''),
    url = new URL(original)
  await admin.query(`CREATE SCHEMA "${schema}"`)
  url.searchParams.set('options', '-csearch_path=' + schema)
  process.env.DATABASE_URL = url.toString()
  process.env.MODEL_ENCRYPTION_KEY ||= 'ab'.repeat(32)
  process.env.MODEL_API_KEY ||= 'fixture-only'
  process.env.MODEL_IDS = 'deepseek-flash'
  const db = createDatabase()
  await db.initialize()
  await db.runMigrations()
  const app = await createApp()
  await app.listen(0, '127.0.0.1')
  const base = (await app.getUrl()) + '/api/v1'
  async function call(
    path: string,
    token = '',
    method = 'GET',
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    const r = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: r.status, data: r.status === 204 ? null : await r.json(), headers: r.headers }
  }
  async function register() {
    const r = await call('/auth/register', '', 'POST', {
      email: `release-${randomUUID()}@test.local`,
      password: 'Release-test-password-1208!',
      name: '发布验收',
    })
    assert.equal(r.status, 201)
    const token = r.data.data.accessToken
    const w = (await call('/workspaces', token)).data.data[0].id
    return { token, w, user: r.data.data.user.id }
  }
  try {
    const owner = await register(),
      viewer = await register(),
      other = await register(),
      editor = await register()
    for (const [u, role] of [
      [viewer, 'viewer'],
      [editor, 'editor'],
    ] as const)
      await db.getRepository(WorkspaceMember).save({ workspaceId: owner.w, userId: u.user, role })
    const created = await call(`/workspaces/${owner.w}/apps`, owner.token, 'POST', {
      name: '第五期隔离验收',
      type: 'workflow',
    })
    const id = created.data.data.id,
      root = `/workspaces/${owner.w}/apps/${id}`,
      invoke = `/invoke/apps/${id}/runs`
    let draft = await call(root + '/workflow/draft', owner.token)
    assert.equal((await call(root + '/releases', owner.token, 'POST', { revision: 1 })).status, 400)
    const definition = draft.data.data.definition,
      llm = definition.nodes.find((n: any) => n.kind === 'llm')
    llm.config.model = 'deepseek-flash'
    llm.config.systemPrompt = 'Return a short answer.'
    const saved = await call(
      root + '/workflow/draft',
      owner.token,
      'PUT',
      { definition, schemaVersion: 1 },
      { 'If-Match': draft.headers.get('etag')! },
    )
    assert.equal(saved.status, 200)
    const revision = saved.data.data.revision
    assert.equal((await call(root + '/releases', owner.token, 'POST', { revision: 1 })).status, 412)
    assert.equal((await call(root + '/releases', viewer.token, 'POST', { revision })).status, 403)
    assert.equal((await call(root + '/releases', editor.token, 'POST', { revision })).status, 403)
    assert.equal((await call(root + '/releases', other.token)).status, 404)
    const published = await Promise.all([
      call(root + '/releases', owner.token, 'POST', { revision }),
      call(root + '/releases', owner.token, 'POST', { revision }),
    ])
    assert.ok(published.every((r) => r.status === 201))
    assert.equal(published[0].data.data.id, published[1].data.data.id)
    const release = published[0].data.data
    assert.equal(release.version, 1)
    await assert.rejects(
      db.query('UPDATE "WorkflowRelease" SET version=99 WHERE id=$1', [release.id]),
    )
    const info = await call(root + '/published', viewer.token)
    assert.equal(info.status, 200)
    assert.equal(info.data.data.releaseId, release.id)
    assert.equal(info.data.data.definition, undefined)
    assert.equal(info.data.data.inputs[0].name, 'query')
    process.env.DISABLE_REGISTRATION = 'true'
    assert.equal(
      (
        await call('/auth/register', '', 'POST', {
          name: '关闭注册',
          email: 'closed@example.com',
          password: 'closed-form-test-only!',
        })
      ).status,
      403,
    )
    delete process.env.DISABLE_REGISTRATION
    // 课程显示顺序不参与进度主键，所有可见章节都必须能在服务端保存。
    assert.equal(new Set(chapters.map((c) => c.id)).size, chapters.length)
    for (const chapter of chapters) {
      assert.equal(
        (
          await call('/learning/progress/' + chapter.id, editor.token, 'PUT', {
            status: 'learning',
          })
        ).status,
        200,
        chapter.id,
      )
    }
    assert.equal(
      (await call('/learning/progress/06-09', viewer.token, 'PUT', { status: 'new' })).status,
      400,
    )
    const progressPath = '/learning/progress/11-01'
    for (const status of ['learning', 'review'])
      assert.equal((await call(progressPath, viewer.token, 'PUT', { status })).status, 200)
    assert.equal((await call(progressPath, viewer.token, 'PUT', { status: 'bad' })).status, 400)
    const marks = (await call('/learning/progress', viewer.token)).data.data
    assert.equal(marks.length, 1)
    assert.equal(marks[0].status, 'review')
    assert.deepEqual((await call('/learning/progress', owner.token)).data.data, [])
    const notePath = '/learning/chapters/11-01/notes'
    const note = await call(notePath, viewer.token, 'POST', { title: '笔记', content: '100%' })
    assert.equal(note.status, 201)
    assert.equal((await call('/learning/notes?search=%25', viewer.token)).data.data.length, 1)
    assert.deepEqual((await call('/learning/notes', owner.token)).data.data, [])
    assert.equal(
      (await call(notePath + '/' + note.data.data.id, owner.token, 'DELETE')).status,
      404,
    )
    const conversationId = randomUUID()
    const run = await call(root + '/published/runs', viewer.token, 'POST', {
      releaseId: release.id,
      conversationId,
      inputs: { query: 'Phase five test' },
    })
    assert.equal(run.status, 202, JSON.stringify(run.data))
    assert.equal(run.data.data.definition, undefined)
    assert.equal(
      (await call(root + '/published/runs/' + run.data.data.id, owner.token)).status,
      404,
    )
    assert.equal(
      (await call(root + '/published/runs/' + run.data.data.id, other.token)).status,
      404,
    )
    assert.equal(
      (
        await call(root + '/published/runs', viewer.token, 'POST', {
          releaseId: release.id,
          inputs: { unknown: 'bad' },
        })
      ).status,
      400,
    )
    const follow = (releaseId: string) =>
      call(root + '/published/runs', viewer.token, 'POST', {
        conversationId,
        releaseId,
        inputs: { query: 'repeat' },
      })
    assert.equal((await follow(release.id)).status, 409)
    assert.equal((await call(root + '/runs/' + run.data.data.id, owner.token)).status, 404)
    const runner = new WorkflowRunner(db, {
      async generate(r) {
        return { content: 'fixture:' + r.userPrompt, usage: { inputTokens: 2, outputTokens: 3 } }
      },
    })
    await runner.runOnce()
    const result = await call(root + '/published/runs/' + run.data.data.id, viewer.token)
    assert.equal(result.data.data.status, 'succeeded')
    assert.ok(result.data.data.output.answer.includes('Phase five test'))
    assert.equal((await call(root + '/published/runs', viewer.token)).data.data.length, 1)
    assert.equal((await follow(release.id)).status, 202)
    await runner.runOnce()
    const chats = root + '/published/runs?conversationId=' + conversationId
    const turns = (await call(chats, viewer.token)).data.data
    assert.equal(turns.length, 2)
    assert.match(turns[0].output.answer, /Phase five test/)
    assert.deepEqual((await call(chats, owner.token)).data.data, [])
    // Edit and publish v2; old releases and key bindings keep the original snapshot.
    definition.nodes.find((n: any) => n.kind === 'llm').config.userPrompt = 'v2 {{start.query}}'
    draft = await call(root + '/workflow/draft', owner.token)
    const updated = await call(
      root + '/workflow/draft',
      owner.token,
      'PUT',
      { definition, schemaVersion: 1 },
      { 'If-Match': draft.headers.get('etag')! },
    )
    assert.equal((await call(root + '/published', viewer.token)).data.data.releaseId, release.id)
    const release2 = (
      await call(root + '/releases', owner.token, 'POST', { revision: updated.data.data.revision })
    ).data.data
    assert.equal(release2.version, 2)
    assert.equal((await follow(release2.id)).status, 409)
    assert.equal(
      (
        await call(root + '/published/runs', viewer.token, 'POST', {
          releaseId: release.id,
          inputs: { query: 'old' },
        })
      ).status,
      412,
    )
    const originalRelease = await db
      .getRepository(WorkflowRelease)
      .findOneByOrFail({ id: release.id })
    assert.notEqual(JSON.stringify(originalRelease.definition), JSON.stringify(definition))
    assert.equal((await call(root + '/api-keys', viewer.token)).status, 403)
    assert.equal(
      (
        await call(root + '/api-keys', editor.token, 'POST', {
          name: '禁止',
          releaseId: release.id,
        })
      ).status,
      403,
    )
    const keyResult = await call(root + '/api-keys', owner.token, 'POST', {
      name: '系统 A',
      releaseId: release.id,
      rateLimitPerMinute: 1,
    })
    assert.equal(keyResult.status, 201)
    const key = keyResult.data.data
    assert.ok(key.apiKey.startsWith('zlk_'))
    const revealPath = root + '/api-keys/' + key.id + '/reveal'
    const revealed = await call(revealPath, owner.token, 'POST')
    assert.equal(revealed.status, 200)
    assert.equal(revealed.data.data.apiKey, key.apiKey)
    assert.equal(revealed.headers.get('cache-control'), 'no-store')
    assert.equal((await call(revealPath, viewer.token, 'POST')).status, 403)
    assert.equal((await call(revealPath, editor.token, 'POST')).status, 403)
    assert.equal((await call(revealPath, other.token, 'POST')).status, 404)
    assert.equal((await call(revealPath, key.apiKey, 'POST')).status, 401)
    const encrypted = await db
      .getRepository(AppApiKey)
      .createQueryBuilder('k')
      .addSelect('k.encryptedToken')
      .where('k.id=:id', { id: key.id })
      .getOneOrFail()
    assert.ok(encrypted.encryptedToken?.startsWith('v1.'))
    assert.ok(!encrypted.encryptedToken?.includes(key.apiKey))
    await db.getRepository(AppApiKey).update(key.id, { encryptedToken: null })
    assert.equal(
      (await call(revealPath, owner.token, 'POST')).data.error.code,
      'KEY_NOT_RECOVERABLE',
    )
    await db.getRepository(AppApiKey).update(key.id, { encryptedToken: encrypted.encryptedToken })

    const storage = await db
      .getRepository(AppApiKey)
      .createQueryBuilder('k')
      .addSelect('k.tokenHash')
      .where('k.id=:id', { id: key.id })
      .getOneOrFail()
    assert.notEqual(storage.tokenHash, key.apiKey)
    assert.ok(
      !JSON.stringify((await call(root + '/api-keys', owner.token)).data).includes(key.apiKey),
    )
    assert.equal(
      (await call(invoke, owner.token, 'POST', { inputs: { query: 'JWT is not app key' } })).status,
      401,
    )
    assert.equal((await call(root + '/releases', key.apiKey)).status, 401)
    assert.equal(
      (await call('/invoke/apps/wrong-app/runs', key.apiKey, 'POST', { inputs: {} })).status,
      401,
    )
    assert.equal(
      (await call(invoke, key.apiKey, 'POST', { inputs: { query: 'x' }, releaseId: release2.id }))
        .status,
      400,
    )
    const raced = await Promise.all([
      call(invoke, key.apiKey, 'POST', { inputs: { query: 'One' } }),
      call(invoke, key.apiKey, 'POST', { inputs: { query: 'Two' } }),
    ])
    assert.deepEqual(raced.map((r) => r.status).sort(), [202, 429])
    const apiRun = raced.find((r) => r.status === 202)!.data.data
    assert.equal(apiRun.releaseId, release.id)
    assert.equal((await call(root + '/runs/' + apiRun.id, viewer.token)).status, 404)
    assert.ok(
      !(await call(root + '/runs', viewer.token)).data.data.some((r: any) => r.id === apiRun.id),
    )
    await runner.runOnce()
    const apiResult = await call(invoke + '/' + apiRun.id, key.apiKey)
    assert.equal(apiResult.data.data.status, 'succeeded')
    assert.equal(apiResult.data.data.definition, undefined)
    const key2 = (
      await call(root + '/api-keys', owner.token, 'POST', {
        name: '系统 B',
        releaseId: release2.id,
      })
    ).data.data
    assert.equal((await call(invoke + '/' + apiRun.id, key2.apiKey)).status, 404)
    await db.getRepository(AppApiKey).update({ id: key2.id }, { expiresAt: new Date(0) })
    assert.equal(
      (await call(root + '/api-keys/' + key2.id + '/reveal', owner.token, 'POST')).data.error.code,
      'KEY_INACTIVE',
    )
    assert.equal(
      (await call(invoke, key2.apiKey, 'POST', { inputs: { query: 'expired' } })).status,
      401,
    )
    assert.equal((await call(root + '/api-keys/' + key.id, other.token, 'DELETE')).status, 404)
    assert.equal((await call(root + '/api-keys/' + key.id, owner.token, 'DELETE')).status, 204)
    assert.equal((await call(revealPath, owner.token, 'POST')).data.error.code, 'KEY_INACTIVE')
    assert.equal((await call(invoke + '/' + apiRun.id, key.apiKey)).status, 401)
    const emergency = (
      await call(root + '/api-keys', owner.token, 'POST', {
        name: '停止发布测试',
        releaseId: release2.id,
      })
    ).data.data
    assert.equal((await call(root + '/published', owner.token, 'DELETE')).status, 204)
    assert.equal(
      (await call(invoke, emergency.apiKey, 'POST', { inputs: { query: 'stopped' } })).status,
      409,
    )
    assert.equal((await call(root + '/published', viewer.token)).status, 404)
    await call(root + '/releases', owner.token, 'POST', { revision: updated.data.data.revision })
    await call(root, owner.token, 'DELETE')
    assert.equal(
      (await call(invoke, emergency.apiKey, 'POST', { inputs: { query: 'archived' } })).status,
      409,
    )
    await call(root + '/restore', owner.token, 'POST')
    await db
      .getRepository(WorkspaceMember)
      .update({ workspaceId: owner.w, userId: owner.user }, { role: 'editor' })
    assert.equal(
      (await call(invoke, emergency.apiKey, 'POST', { inputs: { query: 'lost admin' } })).status,
      401,
    )
    await db
      .getRepository(WorkspaceMember)
      .update({ workspaceId: owner.w, userId: owner.user }, { role: 'owner' })
    if (process.env.LIVE_PUBLISH_TEST === 'true') {
      const gateway = new OpenAICompatibleGateway({
        baseUrl: process.env.MODEL_BASE_URL ?? 'https://api.deepseek.com',
        apiKey: process.env.MODEL_API_KEY!,
        models: ['deepseek-flash'],
        disableThinking: true,
        tokenParameter: 'max_tokens',
        maxTokens: 128,
      })
      const fresh = await call(root + '/published', owner.token)
      const real = await call(root + '/published/runs', owner.token, 'POST', {
        releaseId: fresh.data.data.releaseId,
        inputs: { query: 'Reply only OK.' },
      })
      assert.equal(real.status, 202)
      await new WorkflowRunner(db, gateway).runOnce()
      const realResult = await call(root + '/published/runs/' + real.data.data.id, owner.token)
      assert.equal(realResult.data.data.status, 'succeeded', realResult.data.data.errorCode)
      assert.ok(realResult.data.data.output.answer)
      console.log(
        'PASS real DeepSeek published application generation (no response text or keys logged).',
      )
    }
    console.log(
      'PASS release immutability, concurrent publish, draft isolation, viewer use, private history, version conflict, hashed/fixed-version keys, atomic rate limit, expiry, revoke, stop/archive and role loss. API → Worker → result fixture passed.',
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
