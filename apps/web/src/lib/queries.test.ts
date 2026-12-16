import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createQueryClient, documentPollingInterval, queries } from './queries'

test('知识库页面和节点共享同一空间的请求，刷新时只使目标空间失效', async () => {
  const client = createQueryClient()
  let requestCount = 0
  function loadKnowledge(workspaceId: string) {
    return client.fetchQuery({
      ...queries.knowledge(workspaceId),
      queryFn: async () => {
        requestCount++
        return []
      },
    })
  }
  try {
    await Promise.all([loadKnowledge('one'), loadKnowledge('one')])
    await loadKnowledge('one')
    assert.equal(requestCount, 1)
    await loadKnowledge('two')
    assert.equal(requestCount, 2)
    await client.invalidateQueries({ queryKey: queries.knowledge('one').queryKey })
    await Promise.all([loadKnowledge('two'), loadKnowledge('one')])
    assert.equal(requestCount, 3)
    client.clear()
    assert.equal(client.getQueryData(queries.knowledge('one').queryKey), undefined)
  } finally {
    client.clear()
  }
})

test('应用列表失效包含搜索、归档筛选，不影响其他空间与发布页', async () => {
  const client = createQueryClient()
  const filters = [
    [...queries.appsKey('one'), { archived: false, search: 'demo' }],
    [...queries.appsKey('one'), { archived: true, search: '' }],
  ]
  const otherKeys = [queries.appsKey('two'), queries.publicationKey('/workspaces/one/apps/app')]
  try {
    for (const key of [...filters, ...otherKeys]) client.setQueryData(key, [])
    await client.invalidateQueries({ queryKey: queries.appsKey('one') })
    for (const key of filters) assert.equal(client.getQueryState(key)?.isInvalidated, true)
    for (const key of otherKeys) assert.equal(client.getQueryState(key)?.isInvalidated, false)
  } finally {
    client.clear()
  }
})

test('文档仅在队列或处理中轮询，失败、完成或请求出错后停止', () => {
  assert.equal(documentPollingInterval(undefined, false), false)
  assert.equal(documentPollingInterval([], false), false)
  assert.equal(documentPollingInterval([{ status: 'queued' }], false), 3000)
  assert.equal(
    documentPollingInterval([{ status: 'ready' }, { status: 'processing' }], false),
    3000,
  )
  assert.equal(documentPollingInterval([{ status: 'ready' }, { status: 'failed' }], false), false)
  assert.equal(documentPollingInterval([{ status: 'processing' }], true), false)
})

test('运行详情按应用和运行 ID 隔离，更新节点不会覆盖其他记录', () => {
  const client = createQueryClient()
  const first = queries.run('/workspaces/one/apps/a/runs', '1')
  const second = queries.run('/workspaces/one/apps/a/runs', '2')
  const otherApp = queries.run('/workspaces/one/apps/b/runs', '1')
  try {
    const run = { id: '1', revision: 1, status: 'running', output: null, errorCode: null }
    client.setQueryData(first.queryKey, run)
    client.setQueryData(
      first.queryKey,
      (previous) => previous && { ...previous, status: 'succeeded' },
    )
    assert.equal(client.getQueryData(first.queryKey)?.status, 'succeeded')
    assert.equal(client.getQueryData(second.queryKey), undefined)
    assert.equal(client.getQueryData(otherApp.queryKey), undefined)
  } finally {
    client.clear()
  }
})

test('取消旧目录读取时向请求传递取消信号，旧结果不会写回', async () => {
  const client = createQueryClient()
  const catalog = queries.models('one')
  let wasAborted = false
  try {
    const pending = client.fetchQuery({
      ...catalog,
      queryFn: ({ signal }) =>
        new Promise<never>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            wasAborted = true
            reject(new Error('cancelled'))
          })
        }),
    })
    const rejected = assert.rejects(pending)
    await client.cancelQueries({ queryKey: catalog.queryKey })
    await rejected
    assert.equal(wasAborted, true)
    assert.equal(client.getQueryData(catalog.queryKey), undefined)
  } finally {
    client.clear()
  }
})
