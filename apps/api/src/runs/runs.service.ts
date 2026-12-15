import { IsNull } from 'typeorm'
import { localChatModels } from '@zhiliu/model-providers'
import { ModelsService } from '../models/models.service'
import { Inject, Injectable } from '@nestjs/common'
import {
  KnowledgeBase,
  App,
  WorkflowDraft,
  WorkflowRun,
  WorkflowNodeRun,
  WorkflowRunEvent,
  MoreThan,
  type EntityManager,
} from '@zhiliu/database'
import { assertExecutable, ExecutionError, validateInputs } from '@zhiliu/workflow-engine'
import type { Definition } from '@zhiliu/workflow-schema'
import {
  DATABASE,
  type Database,
  API_CONFIG,
  type ApiConfig,
} from '../infrastructure/infrastructure.module'
import { AppsService } from '../apps/apps.service'
import { fail } from '../common/http/api-error'
@Injectable()
export class RunsService {
  constructor(
    @Inject(DATABASE) private db: Database,
    @Inject(ModelsService) private connections: ModelsService,
    @Inject(AppsService) private apps: AppsService,
    @Inject(API_CONFIG) private settings: ApiConfig,
  ) {}
  async models(w?: string) {
    const connections = w ? await this.connections.catalog(w) : []
    const localModels = await localChatModels(this.settings)
    return {
      localModels,
      connections,
      legacyConfigured: !!this.settings.MODEL_API_KEY || localModels.length > 0,
      configured: !!this.settings.MODEL_API_KEY || connections.length > 0 || localModels.length > 0,
      models: [
        ...new Set([
          ...(this.settings.MODEL_API_KEY
            ? this.settings.MODEL_IDS.split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : []),
          ...localModels,
        ]),
      ],
    }
  }
  async create(
    userId: string,
    w: string,
    id: string,
    input: { revision: number; inputs: Record<string, unknown> },
  ) {
    await this.apps.findOne(userId, w, id, true)
    return this.db.transaction(async (tx) => {
      // Serialize creation per app; keep a bounded number of pending runs.
      const app = await tx
        .getRepository(App)
        .findOne({ where: { id, workspaceId: w }, lock: { mode: 'pessimistic_write' } })
      if (!app || app.archivedAt) fail(409, 'APP_ARCHIVED', '已归档应用不能运行')
      const draft = await tx
        .getRepository(WorkflowDraft)
        .findOneOrFail({ where: { appId: id }, lock: { mode: 'pessimistic_read' } })
      if (draft.revision !== input.revision)
        fail(412, 'REVISION_CONFLICT', '草稿已更新，请先保存或重新加载')
      return this.enqueue(
        tx,
        userId,
        w,
        id,
        draft.definition as Definition,
        draft.revision,
        input.inputs,
      )
    })
  }
  async checkDefinition(d: Definition, w: string) {
    try {
      assertExecutable(d)
    } catch (e) {
      fail(
        400,
        e instanceof ExecutionError ? e.code : 'INVALID_CONFIGURATION',
        '流程不满足执行要求，请先修正配置',
      )
    }
    const catalog = await this.models(w)
    for (const node of d.nodes) {
      if (
        node.kind === 'knowledge' &&
        !(await this.db
          .getRepository(KnowledgeBase)
          .findOneBy({ id: node.config.knowledgeBaseId, workspaceId: w }))
      )
        fail(409, 'KNOWLEDGE_BASE_UNAVAILABLE', '知识库不存在或不属于当前空间')
      if (node.kind !== 'llm') continue
      const available = node.config.connectionId
        ? catalog.connections.some(
            (c) => c.connectionId === node.config.connectionId && c.model === node.config.model,
          )
        : (catalog.localModels.includes(node.config.model) || !!this.settings.MODEL_API_KEY) &&
          catalog.models.includes(node.config.model)
      if (!available) fail(409, 'MODEL_NOT_CONFIGURED', '所选模型连接不可用，请检查模型服务设置')
    }
  }
  // Callers hold the app row lock; all invocation paths share validation and queue limits.
  async enqueue(
    tx: EntityManager,
    userId: string,
    w: string,
    appId: string,
    definition: Definition,
    revision: number,
    inputs: Record<string, unknown>,
    origin: {
      conversationId?: string
      releaseId?: string
      apiKeyId?: string
      source?: 'draft' | 'published' | 'api'
    } = {},
  ) {
    await this.checkDefinition(definition, w)
    try {
      validateInputs(
        definition.nodes.find((n) => n.kind === 'start') as Extract<
          Definition['nodes'][number],
          { kind: 'start' }
        >,
        inputs,
      )
    } catch (e) {
      fail(400, e instanceof ExecutionError ? e.code : 'INVALID_INPUTS', '输入不符合应用字段要求')
    }
    const active = await tx.query(
      `SELECT COUNT(*)::integer AS count FROM "WorkflowRun" WHERE "appId"=$1 AND status IN ('queued','running')`,
      [appId],
    )
    if (active[0].count >= 5) fail(429, 'RUN_LIMIT', '此应用最多允许 5 个排队或执行中的任务')
    return tx.save(
      WorkflowRun,
      tx.create(WorkflowRun, {
        workspaceId: w,
        appId,
        createdById: userId,
        revision,
        definition: structuredClone(definition),
        inputs: structuredClone(inputs),
        ...origin,
      }),
    )
  }
  async find(userId: string, w: string, appId: string, id: string) {
    await this.apps.findOne(userId, w, appId)
    const run = await this.db.getRepository(WorkflowRun).findOneBy({ id, workspaceId: w, appId })
    if (!run) fail(404, 'NOT_FOUND', '运行记录不存在')
    if (run.conversationId && run.createdById !== userId) fail(404, 'NOT_FOUND', '运行记录不存在')
    if (run.source !== 'draft' && run.createdById !== userId) {
      const space = await this.apps.access(userId, w)
      if (space.role === 'viewer') fail(404, 'NOT_FOUND', '运行记录不存在')
    }
    return run
  }
  async list(userId: string, w: string, appId: string) {
    await this.apps.findOne(userId, w, appId)
    const space = await this.apps.access(userId, w)
    return this.db.getRepository(WorkflowRun).find({
      where:
        space.role === 'viewer'
          ? [
              { workspaceId: w, appId, source: 'draft' },
              { workspaceId: w, appId, createdById: userId },
            ]
          : [
              { workspaceId: w, appId, conversationId: IsNull() },
              { workspaceId: w, appId, createdById: userId },
            ],
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 20,
      select: {
        id: true,
        status: true,
        errorCode: true,
        revision: true,
        releaseId: true,
        source: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
      },
    })
  }
  async detail(userId: string, w: string, appId: string, id: string) {
    const run = await this.find(userId, w, appId, id)
    const nodes = await this.db.getRepository(WorkflowNodeRun).findBy({ runId: id })
    return { ...run, nodes }
  }
  async cancel(userId: string, w: string, appId: string, id: string) {
    const own = await this.find(userId, w, appId, id)
    if (!own.conversationId) await this.apps.findOne(userId, w, appId, true)
    await this.db.query(
      `UPDATE "WorkflowRun" SET "cancelRequested"=TRUE,status=CASE WHEN status='queued' THEN 'cancelled' ELSE status END,"finishedAt"=CASE WHEN status='queued' THEN NOW() ELSE "finishedAt" END WHERE id=$1 AND status IN ('queued','running')`,
      [id],
    )
    return this.find(userId, w, appId, id)
  }
  async events(id: string, after: number) {
    return this.db.getRepository(WorkflowRunEvent).find({
      where: { runId: id, sequence: MoreThan(after) },
      order: { sequence: 'ASC' },
      take: 200,
    })
  }
}
