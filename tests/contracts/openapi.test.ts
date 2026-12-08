import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const records = JSON.parse(readFileSync('apps/web/src/generated/development.json', 'utf8'))
const load = (name: string) =>
  JSON.parse(readFileSync('apps/web/public/openapi/' + name + '.json', 'utf8'))
const verbs = new Set(['get', 'post', 'put', 'patch', 'delete'])
const keys = (doc: any) =>
  Object.entries(doc.paths).flatMap(([path, operations]: any) =>
    Object.keys(operations)
      .filter((method) => verbs.has(method))
      .map((method) => method.toUpperCase() + ' ' + path),
  )
test('all controller routes appear exactly once in the incremental phase documents', () => {
  const docs = [1, 2, 3, 4, 5].map((n) => load('phase-0' + n)),
    all = load('all'),
    actual = docs.flatMap(keys)
  assert.equal(actual.length, 39)
  assert.equal(new Set(actual).size, 39)
  assert.deepEqual([...actual].sort(), keys(all).sort())
  assert.deepEqual(
    docs.map((d) => keys(d).length),
    [8, 9, 6, 4, 12],
  )
  assert.deepEqual(
    keys(all).sort(),
    records.apis.map((a: any) => a.method + ' ' + a.openapiPath).sort(),
  )
})
test('JWT, If-Match, revision, request schemas and SSE survive OpenAPI generation', () => {
  const first = load('phase-01'),
    second = load('phase-02'),
    third = load('phase-03')
  assert.deepEqual(first.paths['/api/v1/auth/login'].post.security, [])
  assert.deepEqual(first.paths['/api/v1/auth/me'].get.security, [{ BearerAuth: [] }])
  assert.ok(second.components.schemas.CreateApp.required.includes('type'))
  const draft = second.paths['/api/v1/workspaces/{workspaceId}/apps/{appId}/workflow/draft']
  assert.ok(draft.put.parameters.some((p: any) => p.name === 'If-Match' && p.required))
  assert.ok(draft.put.responses['428'])
  assert.ok(draft.put.responses['412'])
  assert.ok(draft.get.responses['200'].headers.ETag)
  const events =
    third.paths['/api/v1/workspaces/{workspaceId}/apps/{appId}/runs/{runId}/events'].get
  assert.ok(events.responses['200'].content['text/event-stream'])
  assert.ok(events.parameters.some((p: any) => p.name === 'after'))
  assert.ok(third.components.schemas.RunInput.required.includes('revision'))
})
test('all OpenAPI references and path placeholders resolve', () => {
  for (const name of ['phase-01', 'phase-02', 'phase-03', 'phase-04', 'phase-05', 'all']) {
    const doc = load(name)
    const ids = new Set()
    function visit(value: any) {
      if (!value || typeof value !== 'object') return
      if (value.$ref) {
        let target = doc
        for (const part of value.$ref.replace(/^#\//, '').split('/')) target = target?.[part]
        assert.ok(target, 'Unresolved ' + value.$ref)
      }
      for (const child of Object.values(value)) visit(child)
    }
    visit(doc)
    for (const [path, operations] of Object.entries(doc.paths) as any) {
      for (const [method, op] of Object.entries(operations) as any) {
        if (!verbs.has(method)) continue
        assert.ok(!ids.has(op.operationId))
        ids.add(op.operationId)
        for (const [, parameter] of path.matchAll(/\{(\w+)\}/g))
          assert.ok(
            op.parameters.some((p: any) => p.in === 'path' && p.required && p.name === parameter),
          )
      }
    }
  }
})

test('phase five distinguishes app keys from JWT and documents release preconditions', () => {
  const doc = load('phase-05')
  assert.deepEqual(doc.paths['/api/v1/invoke/apps/{appId}/runs'].post.security, [
    { AppApiKeyAuth: [] },
  ])
  assert.equal(
    doc.paths['/api/v1/invoke/apps/{appId}/runs'].post.responses['202'].description.startsWith(
      '成功',
    ),
    true,
  )
  assert.ok(
    doc.paths['/api/v1/workspaces/{workspaceId}/apps/{appId}/releases'].post.responses['412'],
  )
  assert.ok(doc.components.schemas.PublishedRun.required.includes('releaseId'))
})
