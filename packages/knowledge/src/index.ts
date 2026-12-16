import { randomUUID } from 'node:crypto'
import {
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeChunk,
  IsNull,
  type DataSource,
} from '@zhiliu/database'
import { embedOllama, embedTexts } from '@zhiliu/model-providers'
import type { config } from '@zhiliu/config'
type Settings = ReturnType<typeof config>
export type Hit = {
  id: string
  documentId: string
  documentName: string
  content: string
  startLine: number
  endLine: number
  score: number
}
export function splitText(source: string) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n'),
    result: { content: string; startLine: number; endLine: number }[] = []
  let content = '',
    startLine = 1
  for (let i = 0; i < lines.length; i++) {
    // Long lines are split too, keeping original line citations.
    for (let offset = 0; offset < Math.max(1, lines[i].length); offset += 800) {
      const part = lines[i].slice(offset, offset + 800)
      if (content && content.length + part.length + 1 > 1000) {
        result.push({ content, startLine, endLine: i + 1 })
        content = ''
        startLine = i + 1
      }
      if (!content) startLine = i + 1
      content += (content ? '\n' : '') + part
    }
  }
  if (content.trim()) result.push({ content, startLine, endLine: lines.length })
  return result.filter((x) => x.content.trim())
}
export class KnowledgeStore {
  constructor(
    private db: DataSource,
    private settings: Settings,
    private embed = (kb: KnowledgeBase, texts: string[], signal?: AbortSignal) =>
      kb.provider === 'ollama'
        ? embedOllama(settings.OLLAMA_BASE_URL, kb.model, texts, kb.dimensions, signal)
        : embedTexts(
            db,
            kb.workspaceId,
            kb.connectionId!,
            kb.model,
            texts,
            kb.dimensions,
            settings,
            signal,
          ),
  ) {}
  collection(kb: KnowledgeBase) {
    return 'knowledge_' + kb.id.replaceAll('-', '')
  }
  async vector(path: string, method: string, body?: unknown, allowMissing = false) {
    const r = await fetch(this.settings.QDRANT_URL.replace(/\/$/, '') + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', 'api-key': this.settings.QDRANT_API_KEY },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (allowMissing && r.status === 404) return null
    if (!r.ok) throw new Error('VECTOR_STORE_' + r.status)
    return (await r.json()).result
  }
  async ensure(kb: KnowledgeBase) {
    const path = '/collections/' + this.collection(kb)
    const existing = await this.vector(path, 'GET', undefined, true)
    if (!existing) {
      try {
        await this.vector(path, 'PUT', { vectors: { size: kb.dimensions, distance: 'Cosine' } })
      } catch (e) {
        if (!(await this.vector(path, 'GET', undefined, true))) throw e
      }
    }
  }
  async runOnce() {
    // Expired tasks are requeued. Generation fencing prevents late workers activating stale data.
    await this.db.query(
      `UPDATE "KnowledgeDocument" SET status='queued',"processingGeneration"=NULL WHERE status='processing' AND "leaseExpiresAt" < NOW()`,
    )
    const generation = randomUUID()
    const raw = await this.db.query(
      `UPDATE "KnowledgeDocument" SET status='processing',"processingGeneration"=$1,"leaseExpiresAt"=NOW()+INTERVAL '10 minutes',"errorCode"=NULL WHERE id=(SELECT id FROM "KnowledgeDocument" WHERE status='queued' AND "deletedAt" IS NULL ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id`,
      [generation],
    )
    const id = raw[0]?.[0]?.id ?? raw[0]?.id
    if (!id) {
      await this.cleanup()
      return false
    }
    try {
      const doc = await this.db
        .getRepository(KnowledgeDocument)
        .createQueryBuilder('d')
        .addSelect('d.source')
        .where('d.id=:id', { id })
        .getOneOrFail()
      const kb = await this.db
        .getRepository(KnowledgeBase)
        .findOneByOrFail({ id: doc.knowledgeBaseId })
      const chunks = splitText(doc.source).map((c, ordinal) => ({
        ...c,
        id: randomUUID(),
        documentId: id,
        generation,
        ordinal,
      }))
      if (!chunks.length || chunks.length > 300) throw new Error('DOCUMENT_CHUNK_LIMIT')
      await this.ensure(kb)
      // 百炼 v3/v4 每次最多接受 10 条文本，超出会导致整批索引失败。
      const batchSize =
        kb.provider === 'openai' && /^text-embedding-v[34]$/.test(kb.model) ? 10 : 16
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize),
          vectors = await this.embed(
            kb,
            batch.map((c) => c.content),
          )
        const lease = await this.db
          .getRepository(KnowledgeDocument)
          .update(
            { id, status: 'processing', processingGeneration: generation, deletedAt: IsNull() },
            { leaseExpiresAt: new Date(Date.now() + 600000) },
          )
        if (!lease.affected) throw new Error('STALE_INGESTION')
        await this.db.getRepository(KnowledgeChunk).save(batch)
        await this.vector('/collections/' + this.collection(kb) + '/points?wait=true', 'PUT', {
          points: batch.map((c, j) => ({
            id: c.id,
            vector: vectors[j],
            payload: {
              workspaceId: kb.workspaceId,
              knowledgeBaseId: kb.id,
              documentId: id,
              generation,
            },
          })),
        })
      }
      await this.db.getRepository(KnowledgeDocument).update(
        { id, status: 'processing', processingGeneration: generation, deletedAt: IsNull() },
        {
          status: 'ready',
          activeGeneration: generation,
          processingGeneration: null,
          leaseExpiresAt: null,
          errorCode: null,
        },
      )
    } catch (e) {
      await this.db.getRepository(KnowledgeDocument).update(
        { id, status: 'processing', processingGeneration: generation, deletedAt: IsNull() },
        {
          status: 'failed',
          processingGeneration: null,
          leaseExpiresAt: null,
          errorCode:
            e instanceof Error && /^[A-Z_0-9]+$/.test(e.message) ? e.message : 'INGESTION_FAILED',
        },
      )
    }
    await this.cleanup()
    return true
  }
  async cleanup() {
    // Delete orphan generations and tombstones in bounded batches; retry naturally on the next poll.
    const stale = await this.db.query(
      `SELECT c.id,c."documentId",d."knowledgeBaseId" FROM "KnowledgeChunk" c JOIN "KnowledgeDocument" d ON d.id=c."documentId" WHERE d."deletedAt" IS NOT NULL OR (c.generation IS DISTINCT FROM d."activeGeneration" AND c.generation IS DISTINCT FROM d."processingGeneration") LIMIT 128`,
    )
    for (const c of stale) {
      const kb = await this.db
        .getRepository(KnowledgeBase)
        .findOneByOrFail({ id: c.knowledgeBaseId })
      await this.vector(
        '/collections/' + this.collection(kb) + '/points/delete?wait=true',
        'POST',
        { points: [c.id] },
        true,
      )
      await this.db.getRepository(KnowledgeChunk).delete({ id: c.id })
    }
  }
  async search(
    workspaceId: string,
    id: string,
    query: string,
    topK = 5,
    signal?: AbortSignal,
  ): Promise<Hit[]> {
    const kb = await this.db.getRepository(KnowledgeBase).findOneBy({ id, workspaceId })
    if (!kb) throw new Error('KNOWLEDGE_BASE_UNAVAILABLE')
    const [vector] = await this.embed(kb, [query], signal)
    const path = '/collections/' + this.collection(kb) + '/points/query'
    const hits: Hit[] = []
    const found = await this.vector(
      path,
      'POST',
      {
        query: vector,
        limit: Math.min(100, topK * 10),
        with_payload: true,
        filter: {
          must: [
            { key: 'workspaceId', match: { value: workspaceId } },
            { key: 'knowledgeBaseId', match: { value: id } },
          ],
        },
      },
      true,
    )
    for (const p of found?.points ?? []) {
      const rows = await this.db.query(
        `SELECT c.*,d.name AS "documentName" FROM "KnowledgeChunk" c JOIN "KnowledgeDocument" d ON d.id=c."documentId" WHERE c.id=$1 AND d."knowledgeBaseId"=$2 AND d."deletedAt" IS NULL AND c.generation=d."activeGeneration"`,
        [p.id, id],
      )
      if (rows[0]) {
        const c = rows[0]
        hits.push({
          id: c.id,
          documentId: c.documentId,
          documentName: c.documentName,
          content: c.content,
          startLine: c.startLine,
          endLine: c.endLine,
          score: p.score,
        })
      }
      if (hits.length >= topK) break
    }
    return hits
  }
  async context(w: string, id: string, query: string, topK: number, signal?: AbortSignal) {
    const hits = await this.search(w, id, query, topK, signal)
    return {
      content: hits
        .map(
          (h, i) =>
            `[${i + 1}] ${h.documentName}（第 ${h.startLine}-${h.endLine} 行）\n${h.content}`,
        )
        .join('\n\n'),
      sources: JSON.stringify(hits.map(({ content, ...h }) => h)),
      count: hits.length,
    }
  }
}
