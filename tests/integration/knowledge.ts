import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  createDatabase,
  KnowledgeBase,
  KnowledgeDocument,
  ModelConnection,
  WorkspaceMember,
} from '../../packages/database/src'
import { createApp } from '../../apps/api/src/bootstrap'
import { embedOllama } from '../../packages/model-providers/src'
import { OpenAICompatibleGateway } from '../../packages/workflow-engine/src'
import { KnowledgeStore, splitText } from '../../packages/knowledge/src'
import { config } from '../../packages/config/src'
import { WorkflowRunner } from '../../apps/worker/src/workflow-runner'
async function main() {
  const live = process.env.LIVE_KNOWLEDGE_TEST === 'true'
  if (!live) {
    process.env.MODEL_IDS = 'fixture'
    process.env.MODEL_API_KEY = 'fixture'
  }
  const admin = createDatabase()
  await admin.initialize()
  const schema = 'knowledge_' + randomUUID().replaceAll('-', '')
  await admin.query(`CREATE SCHEMA "${schema}"`)
  const url = new URL(process.env.DATABASE_URL!)
  url.searchParams.set('options', '-csearch_path=' + schema)
  process.env.DATABASE_URL = url.toString()
  const db = createDatabase()
  await db.initialize()
  await db.runMigrations()
  const app = await createApp()
  await app.listen(0, '127.0.0.1')
  const base = (await app.getUrl()) + '/api/v1'
  let broken = false
  const store = new KnowledgeStore(db, config(), async (_kb, texts) => {
    if (broken) throw new Error('EMBEDDING_PROVIDER_429')
    if (live) return embedOllama(config().OLLAMA_BASE_URL, 'embeddinggemma', texts, 768)
    return texts.map(() => [1, 0, 0])
  })
  const collections: string[] = []
  async function call(path: string, token: string, method = 'GET', body?: unknown) {
    const r = await fetch(base + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    })
    return { status: r.status, body: await r.json(), headers: r.headers }
  }
  async function register() {
    const r = await call('/auth/register', '', 'POST', {
      name: '知识验收',
      email: randomUUID() + '@test.local',
      password: 'Knowledge-Test-1208!',
    })
    assert.equal(r.status, 201)
    const token = r.body.data.accessToken
    const w = (await call('/workspaces', token)).body.data[0].id
    return { token, w, user: r.body.data.user.id }
  }
  try {
    const owner = await register(),
      other = await register(),
      viewer = await register()
    await db
      .getRepository(WorkspaceMember)
      .save({ workspaceId: owner.w, userId: viewer.user, role: 'viewer' })
    const c = await db.getRepository(ModelConnection).save({
      id: randomUUID(),
      workspaceId: owner.w,
      name: 'fixture',
      baseUrl: 'https://api.openai.com/v1',
      models: ['fixture'],
      encryptedKey: 'fixture-no-real-secret',
    })
    const root = `/workspaces/${owner.w}/knowledge-bases`
    const b = await call(root, owner.token, 'POST', {
      name: '知识验收',
      connectionId: c.id,
      model: 'fixture',
      dimensions: live ? 768 : 3,
      ...(live ? { provider: 'ollama', connectionId: null, model: 'embeddinggemma' } : {}),
    })
    assert.equal(b.status, 201)
    const kb = b.body.data
    collections.push(store.collection(kb))
    assert.equal(
      (
        await call(root, viewer.token, 'POST', {
          name: '禁止',
          connectionId: c.id,
          model: 'fixture',
          dimensions: 3,
        })
      ).status,
      403,
    )
    assert.equal((await call(root + '/' + kb.id + '/documents', other.token)).status, 404)
    const local = await call(root, owner.token, 'POST', {
      name: '本地无密钥配置验收',
      provider: 'ollama',
      connectionId: null,
      model: 'embeddinggemma',
      dimensions: 768,
    })
    assert.equal(local.status, 201)
    assert.equal(local.body.data.connectionId, null)
    assert.equal(local.body.data.provider, 'ollama')
    assert.equal(
      (
        await call(root, owner.token, 'POST', {
          name: '冲突配置',
          provider: 'ollama',
          connectionId: c.id,
          model: 'embeddinggemma',
          dimensions: 768,
        })
      ).status,
      400,
    )
    const upload = async (name: string, content: string) => {
      const form = new FormData()
      form.append('file', new Blob([content]), name)
      return call(root + '/' + kb.id + '/documents', owner.token, 'POST', form)
    }
    assert.equal((await upload('x.pdf', 'bad')).status, 400)
    assert.equal((await upload('empty.txt', ' ')).status, 400)
    const invalid = new FormData()
    invalid.append('file', new Blob([new Uint8Array([255, 254])]), 'invalid.txt')
    assert.equal(
      (await call(root + '/' + kb.id + '/documents', owner.token, 'POST', invalid)).status,
      400,
    )
    assert.equal((await upload('binary.txt', 'hello\0world')).status, 400)

    assert.equal((await upload('big.txt', 'a'.repeat(256 * 1024 + 1))).status, 413)
    const uploaded = await upload(
      '产品说明.md',
      '# 星河产品\n星河产品保修期为三年。\n维修热线为 400-123-4567。',
    )
    assert.equal(uploaded.status, 202)
    assert.equal(uploaded.body.data.source, undefined)
    const id = uploaded.body.data.id
    await store.runOnce()
    let doc = await db.getRepository(KnowledgeDocument).findOneByOrFail({ id })
    assert.equal(doc.status, 'ready')
    const documentPath = root + '/' + kb.id + '/documents'
    const source = await call(documentPath + '/' + id + '/source', viewer.token)
    assert.equal(source.status, 200)
    assert.match(source.body.data.source, /三年/)
    const list = await call(documentPath, owner.token)
    assert.equal(list.body.data.find((d: { id: string }) => d.id === id).chunkCount, 1)
    assert.equal(list.body.data[0].source, undefined)
    const chunks = await call(documentPath + '/' + id + '/chunks?limit=1', viewer.token)
    assert.equal(chunks.status, 200)
    assert.equal(chunks.body.data.items[0].generation, doc.activeGeneration)
    assert.equal(chunks.body.data.nextCursor, null)
    assert.equal(
      (await call(documentPath + '/' + id + '/chunks?limit=51', owner.token)).status,
      400,
    )
    assert.equal(
      (await call(documentPath + '/' + id + '/chunks?cursor=' + randomUUID() + ':0', owner.token))
        .status,
      409,
    )
    assert.equal((await call(documentPath + '/wrong/source', owner.token)).status, 404)
    const old = doc.activeGeneration
    let hits = await store.search(owner.w, kb.id, '保修多久', 5)
    assert.equal(hits.length, 1)
    assert.match(hits[0].content, /三年/)
    assert.equal(hits[0].documentName, '产品说明.md')
    if (live) {
      const decoy = await upload(
        '食谱.md',
        '早餐食谱：燕麦粥加牛奶，苹果切块。午餐可以搭配蔬菜与米饭。',
      )
      assert.equal(decoy.status, 202)
      await store.runOnce()
      const ranked = await store.search(owner.w, kb.id, '产品的保修期限有几年？', 1)
      assert.equal(ranked[0].documentName, '产品说明.md')
      assert.match(ranked[0].content, /三年/)
      await call(root + '/' + kb.id + '/documents/' + decoy.body.data.id, owner.token, 'DELETE')
      await store.cleanup()
      console.log('LIVE semantic search: warranty document ranks above unrelated recipe.')
    }

    await call(root + '/' + kb.id + '/documents/' + id + '/retry', owner.token, 'POST')
    broken = true
    await store.runOnce()
    doc = await db.getRepository(KnowledgeDocument).findOneByOrFail({ id })
    assert.equal(doc.status, 'failed')
    assert.equal(doc.activeGeneration, old)
    broken = false
    assert.equal((await store.search(owner.w, kb.id, '保修多久')).length, 1)
    await call(root + '/' + kb.id + '/documents/' + id + '/retry', owner.token, 'POST')
    await store.runOnce()
    doc = await db.getRepository(KnowledgeDocument).findOneByOrFail({ id })
    assert.notEqual(doc.activeGeneration, old)
    const created = await call(`/workspaces/${owner.w}/apps`, owner.token, 'POST', {
      name: '知识问答',
      type: 'workflow',
    })
    const appId = created.body.data.id,
      ar = `/workspaces/${owner.w}/apps/${appId}`
    const draft = await call(ar + '/workflow/draft', owner.token),
      d = draft.body.data.definition,
      llm = d.nodes.find((n: any) => n.kind === 'llm'),
      end = d.nodes.find((n: any) => n.kind === 'end')
    d.nodes.push({
      id: 'knowledge',
      kind: 'knowledge',
      label: '知识检索',
      position: { x: 200, y: 100 },
      config: { knowledgeBaseId: kb.id, query: '{{start.query}}', topK: 5 },
    })
    d.edges = d.edges.filter((e: any) => e.source !== 'start')
    d.edges.push(
      { id: 's-k', source: 'start', target: 'knowledge', sourceHandle: 'out', targetHandle: 'in' },
      { id: 'k-l', source: 'knowledge', target: llm.id, sourceHandle: 'out', targetHandle: 'in' },
    )
    llm.config.model = live
      ? process.env.LIVE_GENERATION_MODEL || config().MODEL_IDS.split(',')[0].trim()
      : 'fixture'
    llm.config.systemPrompt = '仅根据资料回答保修期，保留引用编号，不要编造。'
    llm.config.userPrompt = '问题：{{start.query}}\n资料：{{knowledge.content}}'
    end.config.outputs.push({
      name: 'sources',
      type: 'text',
      ref: { nodeId: 'knowledge', field: 'sources' },
    })
    // Save with real conditional request header.
    const sr = await fetch(base + ar + '/workflow/draft', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + owner.token,
        'Content-Type': 'application/json',
        'If-Match': draft.headers.get('etag')!,
      },
      body: JSON.stringify({ schemaVersion: 1, definition: d }),
    })
    assert.equal(sr.status, 200)
    const revision = (await sr.json()).data.revision
    assert.equal((await call(ar + '/releases', owner.token, 'POST', { revision })).status, 201)
    const releases = (await call(ar + '/releases', owner.token)).body.data
    const key = await call(ar + '/api-keys', owner.token, 'POST', {
      name: '知识测试',
      releaseId: releases.releases[0].id,
    })
    assert.equal(key.status, 201)
    const secret = key.body.data.key ?? key.body.data.apiKey
    const invoke = '/invoke/apps/' + appId + '/runs'
    const run = await call(invoke, secret, 'POST', { inputs: { query: '保修多久' } })
    assert.equal(run.status, 202)
    const runner = new WorkflowRunner(
      db,
      live
        ? new OpenAICompatibleGateway({
            baseUrl: config().MODEL_BASE_URL,
            apiKey: config().MODEL_API_KEY!,
            models: config().MODEL_IDS.split(','),
            disableThinking: true,
            maxTokens: 256,
            timeoutMs: 60000,
          })
        : {
            generate: async (req) => {
              assert.match(req.userPrompt, /三年/)
              return { content: '保修三年。[1]' }
            },
          },
      store,
    )
    await runner.runOnce()
    const result = await call(invoke + '/' + run.body.data.id, secret)
    assert.equal(result.body.data.status, 'succeeded', 'Run error: ' + result.body.data.errorCode)
    assert.match(JSON.stringify(result.body.data.output), /三年|3\s*年/)
    assert.match(JSON.stringify(result.body.data.output), /产品说明/)
    assert.equal(
      (await call(root + '/' + kb.id + '/documents/' + id, owner.token, 'DELETE')).status,
      200,
    )
    assert.equal((await store.search(owner.w, kb.id, '保修多久')).length, 0)
    await store.cleanup()

    if (!live) {
      const pending = await upload('删除并发验收.txt', '此文档删除后不应重新出现。')
      let entered!: () => void, release!: () => void
      const started = new Promise<void>((resolve) => {
          entered = resolve
        }),
        blocked = new Promise<void>((resolve) => {
          release = resolve
        })
      const fenced = new KnowledgeStore(db, config(), async (_kb, texts) => {
        entered()
        await blocked
        return texts.map(() => [1, 0, 0])
      })
      const ingestion = fenced.runOnce()
      await started
      await call(root + '/' + kb.id + '/documents/' + pending.body.data.id, owner.token, 'DELETE')
      release()
      await ingestion
      const removed = await db
        .getRepository(KnowledgeDocument)
        .findOneByOrFail({ id: pending.body.data.id })
      assert.equal(removed.status, 'deleted')
      assert.equal(removed.activeGeneration, null)
      assert.equal((await store.search(owner.w, kb.id, '文档')).length, 0)
    }
    const paginatedText = ['第一段 ' + '甲'.repeat(750), '第二段 ' + '乙'.repeat(750)].join('\n')
    const longDocument = await upload('分页验收.txt', paginatedText)
    assert.equal(longDocument.status, 202)
    assert.equal(longDocument.body.data.status, 'queued')
    const paginatedRoot = documentPath + '/' + longDocument.body.data.id
    assert.equal((await call(paginatedRoot + '/chunks', owner.token)).body.data.items.length, 0)
    assert.equal((await call(paginatedRoot + '/source', other.token)).status, 404)
    await store.runOnce()
    const first = (await call(paginatedRoot + '/chunks?limit=1', owner.token)).body.data
    assert.equal(first.items[0].ordinal, 0)
    assert.ok(first.nextCursor)
    const second = (
      await call(
        paginatedRoot + '/chunks?limit=1&cursor=' + encodeURIComponent(first.nextCursor),
        owner.token,
      )
    ).body.data
    assert.equal(second.items[0].ordinal, 1)
    assert.equal(second.nextCursor, null)
    assert.notEqual(first.items[0].id, second.items[0].id)
    assert.equal((await call(paginatedRoot + '/retry', owner.token, 'POST')).status, 202)
    const whileRebuilding = await call(
      paginatedRoot + '/chunks?limit=1&cursor=' + encodeURIComponent(first.nextCursor),
      owner.token,
    )
    assert.equal(whileRebuilding.body.data.items[0].id, second.items[0].id)
    await store.runOnce()
    assert.equal(
      (
        await call(
          paginatedRoot + '/chunks?cursor=' + encodeURIComponent(first.nextCursor),
          owner.token,
        )
      ).status,
      409,
    )
    assert.equal((await call(paginatedRoot, owner.token, 'DELETE')).status, 200)
    assert.equal((await call(paginatedRoot + '/source', owner.token)).status, 404)
    assert.ok(splitText('长'.repeat(4000)).every((c) => c.content.length <= 1000))
    if (live) console.log('LIVE OUTPUT:', JSON.stringify(result.body.data.output))
    console.log(
      'PASS: upload, UTF-8/text limits, real Qdrant index/query, source citations, rebuild failure preservation, successful rebuild, deletion, role/workspace isolation, published API key → worker → knowledge → model → result.' +
        (live
          ? ' REAL Ollama + Qdrant + ' +
            (process.env.LIVE_GENERATION_MODEL || config().MODEL_IDS.split(',')[0].trim()) +
            '.'
          : ' Embedding/model fixtures.'),
    )
  } finally {
    for (const c of collections)
      await store.vector('/collections/' + c, 'DELETE', undefined, true).catch(() => {})
    await app.close()
    await db.destroy()
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`)
    await admin.destroy()
  }
}
void main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
