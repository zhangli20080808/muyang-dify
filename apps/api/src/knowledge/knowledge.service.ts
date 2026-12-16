import { bailianEmbeddings, isBailian } from '@zhiliu/contracts'
import { Inject, Injectable } from '@nestjs/common'
import { randomUUID, createHash } from 'node:crypto'
import {
  KnowledgeBase,
  KnowledgeChunk,
  KnowledgeDocument,
  ModelConnection,
  IsNull,
  MoreThan,
} from '@zhiliu/database'
import { KnowledgeStore } from '@zhiliu/knowledge'
import { AppsService } from '../apps/apps.service'
import {
  DATABASE,
  API_CONFIG,
  type Database,
  type ApiConfig,
} from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
@Injectable()
export class KnowledgeService {
  readonly store: KnowledgeStore
  constructor(
    @Inject(DATABASE) private db: Database,
    @Inject(API_CONFIG) settings: ApiConfig,
    @Inject(AppsService) private apps: AppsService,
  ) {
    this.store = new KnowledgeStore(db, settings)
  }
  async access(user: string, w: string, write = false) {
    const space = await this.apps.access(user, w)
    if (write && !['owner', 'admin', 'editor'].includes(space.role))
      fail(403, 'FORBIDDEN', '当前角色不能管理知识库')
  }
  async find(user: string, w: string, id: string, write = false) {
    await this.access(user, w, write)
    const kb = await this.db.getRepository(KnowledgeBase).findOneBy({ id, workspaceId: w })
    if (!kb) fail(404, 'NOT_FOUND', '知识库不存在')
    return kb
  }
  async list(user: string, w: string) {
    await this.access(user, w)
    return this.db.getRepository(KnowledgeBase).findBy({ workspaceId: w })
  }
  async create(
    user: string,
    w: string,
    input: {
      name: string
      provider: 'openai' | 'ollama'
      connectionId?: string | null
      model: string
      dimensions: number
    },
  ) {
    await this.access(user, w, true)
    if (input.provider === 'openai') {
      const connection =
        input.connectionId &&
        (await this.db
          .getRepository(ModelConnection)
          .findOneBy({ id: input.connectionId, workspaceId: w, enabled: true }))
      if (!connection) fail(400, 'INVALID_CONNECTION', '请选择当前空间已启用的嵌入模型连接')
      if (isBailian(connection.baseUrl)) {
        const preset = bailianEmbeddings.find((item) => item.model === input.model)
        if (
          !preset ||
          preset.dimensions !== input.dimensions ||
          !connection.models.includes(input.model)
        )
          fail(400, 'INVALID_EMBEDDING_MODEL', '请选择连接中已配置的百炼向量模型及对应维度')
      }
    }
    return this.db.getRepository(KnowledgeBase).save({
      id: randomUUID(),
      workspaceId: w,
      ...input,
      connectionId: input.provider === 'ollama' ? null : input.connectionId!,
    })
  }
  async documents(user: string, w: string, id: string) {
    await this.find(user, w, id)
    return this.db.query(
      `SELECT d.id, d."knowledgeBaseId", d.name, d.checksum, d.status, d."activeGeneration",
        d."processingGeneration", d."leaseExpiresAt", d."errorCode", d."deletedAt", d."createdAt",
        (SELECT count(*)::int FROM "KnowledgeChunk" c
         WHERE c."documentId" = d.id AND c.generation = d."activeGeneration") AS "chunkCount"
       FROM "KnowledgeDocument" d
       WHERE d."knowledgeBaseId" = $1 AND d."deletedAt" IS NULL
       ORDER BY d."createdAt" DESC, d.id DESC`,
      [id],
    )
  }
  async source(user: string, w: string, id: string, documentId: string) {
    await this.find(user, w, id)
    const doc = await this.db
      .getRepository(KnowledgeDocument)
      .createQueryBuilder('d')
      .addSelect('d.source')
      .where({ id: documentId, knowledgeBaseId: id, deletedAt: IsNull() })
      .getOne()
    if (!doc) fail(404, 'NOT_FOUND', '文档不存在')
    return { id: doc.id, name: doc.name, source: doc.source }
  }
  async chunks(
    user: string,
    w: string,
    id: string,
    documentId: string,
    limit: number,
    cursor?: string,
  ) {
    await this.find(user, w, id)
    return this.db.transaction('REPEATABLE READ', async (tx) => {
      const doc = await tx.findOneBy(KnowledgeDocument, {
        id: documentId,
        knowledgeBaseId: id,
        deletedAt: IsNull(),
      })
      if (!doc) fail(404, 'NOT_FOUND', '文档不存在')
      const [generation, after] = cursor?.split(':') ?? []
      if (cursor && generation !== doc.activeGeneration)
        fail(409, 'CHUNK_CURSOR_STALE', '切片索引已变化，请从第一页重新查看')
      if (!doc.activeGeneration) return { items: [], nextCursor: null }
      const rows = await tx.find(KnowledgeChunk, {
        where: {
          documentId,
          generation: doc.activeGeneration,
          ...(after ? { ordinal: MoreThan(Number(after)) } : {}),
        },
        order: { ordinal: 'ASC' },
        take: limit + 1,
      })
      const items = rows.slice(0, limit)
      return {
        items,
        nextCursor:
          rows.length > limit ? doc.activeGeneration + ':' + items[items.length - 1].ordinal : null,
      }
    })
  }
  async upload(
    user: string,
    w: string,
    id: string,
    file?: { originalname: string; buffer: Buffer },
  ) {
    await this.find(user, w, id, true)
    if (!file || !/\.(txt|md|markdown)$/i.test(file.originalname))
      fail(400, 'INVALID_FILE', '只支持 UTF-8 TXT、Markdown 文件')
    if ([...file.originalname].every((c) => c.charCodeAt(0) <= 255)) {
      try {
        file.originalname = new TextDecoder('utf-8', { fatal: true }).decode(
          Buffer.from(file.originalname, 'latin1'),
        )
      } catch {}
    }
    let source: string
    try {
      source = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer)
    } catch {
      fail(400, 'INVALID_FILE', '文件必须使用 UTF-8 编码')
    }
    if (!source!.trim() || source!.includes('\0'))
      fail(400, 'INVALID_FILE', '文档为空或包含二进制内容')
    return this.db
      .getRepository(KnowledgeDocument)
      .save({
        id: randomUUID(),
        knowledgeBaseId: id,
        name: file.originalname.slice(0, 200),
        source: source!,
        checksum: createHash('sha256').update(file.buffer).digest('hex'),
        status: 'queued',
        activeGeneration: null,
        processingGeneration: null,
        errorCode: null,
        deletedAt: null,
        leaseExpiresAt: null,
      })
      .then(({ source, ...doc }) => doc)
  }
  async action(user: string, w: string, id: string, documentId: string, remove = false) {
    await this.find(user, w, id, true)
    const repo = this.db.getRepository(KnowledgeDocument)
    const doc = await repo.findOneBy({ id: documentId, knowledgeBaseId: id, deletedAt: IsNull() })
    if (!doc) fail(404, 'NOT_FOUND', '文档不存在')
    if (remove)
      await repo.update(
        { id: documentId },
        {
          status: 'deleted',
          deletedAt: new Date(),
          activeGeneration: null,
          processingGeneration: null,
        },
      )
    else {
      const result = await repo
        .createQueryBuilder()
        .update()
        .set({ status: 'queued', errorCode: null })
        .where('id=:id AND status IN (:...states)', { id: documentId, states: ['ready', 'failed'] })
        .execute()
      if (!result.affected) fail(409, 'DOCUMENT_BUSY', '文档正在排队或处理中')
    }
    return { accepted: true }
  }
  async search(user: string, w: string, id: string, query: string, topK: number) {
    await this.find(user, w, id)
    try {
      return await this.store.search(w, id, query, topK)
    } catch {
      fail(503, 'RETRIEVAL_FAILED', '检索失败，请检查嵌入模型连接、维度和向量服务')
    }
  }
}
