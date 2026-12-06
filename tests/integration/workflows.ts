import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  createDatabase,
  User,
  Session,
  Workspace,
  WorkspaceMember,
  In,
} from '../../packages/database/src/index'
const db = createDatabase()
import { createApp } from '../../apps/api/src/bootstrap'
async function main() {
  const app = await createApp(),
    suffix = randomUUID(),
    emails = [`phase2-${suffix}@test.local`, `phase2-other-${suffix}@test.local`]
  try {
    if (!db.isInitialized) await db.initialize()
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    async function call(
      path: string,
      token = '',
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ) {
      const res = await fetch(base + '/api/v1' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return {
        status: res.status,
        headers: res.headers,
        json: res.status === 204 ? null : await res.json(),
      }
    }
    const first = await call('/auth/register', '', 'POST', {
        name: '阶段二测试',
        email: emails[0],
        password: 'Phase2-Test-Only-123!',
      }),
      second = await call('/auth/register', '', 'POST', {
        name: '隔离测试',
        email: emails[1],
        password: 'Phase2-Test-Only-123!',
      })
    assert.equal(first.status, 201)
    assert.equal(second.status, 201)
    const token = first.json.data.accessToken,
      other = second.json.data.accessToken,
      userId = first.json.data.user.id,
      otherId = second.json.data.user.id
    const spaces = await call('/workspaces', token),
      w = spaces.json.data[0].id,
      root = `/workspaces/${w}/apps`
    const created = await call(root, token, 'POST', { name: '  测试应用  ', type: 'workflow' })
    assert.equal(created.status, 201)
    assert.equal(created.json.data.name, '测试应用')
    const id = created.json.data.id,
      path = `${root}/${id}`,
      draftPath = path + '/workflow/draft'
    const draft = await call(draftPath, token)
    assert.equal(draft.status, 200)
    assert.equal(draft.json.data.revision, 1)
    const payload = { schemaVersion: 1, definition: draft.json.data.definition },
      etag = draft.headers.get('etag')!
    assert.equal((await call(draftPath, token, 'PUT', payload)).status, 428)
    const concurrent = await Promise.all([
      call(draftPath, token, 'PUT', payload, { 'If-Match': etag }),
      call(draftPath, token, 'PUT', payload, { 'If-Match': etag }),
    ])
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 412])
    assert.equal((await call(draftPath, other)).status, 404)
    await db
      .getRepository(WorkspaceMember)
      .save({ workspaceId: w, userId: otherId, role: 'viewer' })
    assert.equal((await call(draftPath, other)).status, 200)
    assert.equal((await call(draftPath, other, 'PUT', payload, { 'If-Match': '"2"' })).status, 403)
    await db.getRepository(WorkspaceMember).delete({ workspaceId: w, userId: otherId })
    const invalid = structuredClone(payload)
    invalid.definition.nodes.push(invalid.definition.nodes[0])
    assert.equal((await call(draftPath, token, 'PUT', invalid, { 'If-Match': '"2"' })).status, 400)
    assert.equal((await call(path, token, 'PATCH', { name: '已改名' })).status, 200)
    await call(root, token, 'POST', { name: '第二个', type: 'workflow' })
    const page = await call(root + '?limit=1', token)
    assert.equal(page.json.data.length, 1)
    assert.equal(page.json.page.hasMore, true)
    const next = await call(
      root + '?limit=1&cursor=' + encodeURIComponent(page.json.page.nextCursor),
      token,
    )
    assert.notEqual(next.json.data[0].id, page.json.data[0].id)
    assert.equal((await call(path, token, 'DELETE')).status, 204)
    assert.equal((await call(draftPath, token, 'PUT', payload, { 'If-Match': '"2"' })).status, 409)
    assert.equal((await call(root + '?archived=true', token)).json.data.length, 1)
    assert.equal((await call(path + '/restore', token, 'POST')).status, 200)
    assert.equal((await call(draftPath, token)).json.data.revision, 2)
    assert.equal(
      (await call(path + '/workflow/validate', token, 'POST', payload.definition)).json.data.valid,
      false,
    )
    console.log(
      'Phase 2 API passed: transaction, CAS, isolation, viewer, pagination, archive/restore, validation.',
    )
  } finally {
    try {
      const users = await db.getRepository(User).find({
          where: { email: In(emails) },
          select: { id: true },
        }),
        ids = users.map((u) => u.id)
      const memberships = await db.getRepository(WorkspaceMember).find({
        where: { userId: In(ids) },
        select: { workspaceId: true },
      })
      if (memberships.length)
        await db.getRepository(Workspace).delete({ id: In(memberships.map((m) => m.workspaceId)) })
      if (ids.length) await db.getRepository(User).delete({ id: In(ids) })
    } finally {
      await app.close()
      if (db.isInitialized) await db.destroy()
    }
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
