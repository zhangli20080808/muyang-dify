import { Inject, Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { ModelConnection } from '@zhiliu/database'
import { bailianEmbeddings, isBailian } from '@zhiliu/contracts'
import { embedTexts, encryptKey, assertEndpoint, connectionGateway } from '@zhiliu/model-providers'
import { ExecutionError } from '@zhiliu/workflow-engine'
import {
  DATABASE,
  API_CONFIG,
  type Database,
  type ApiConfig,
} from '../infrastructure/infrastructure.module'
import { AppsService } from '../apps/apps.service'
import { fail } from '../common/http/api-error'
import { createConnectionSchema, updateConnectionSchema } from './models.dto'
import type { z } from 'zod'
@Injectable()
export class ModelsService {
  constructor(
    @Inject(DATABASE) private db: Database,
    @Inject(API_CONFIG) private settings: ApiConfig,
    @Inject(AppsService) private apps: AppsService,
  ) {}
  async access(user: string, w: string, write = false) {
    const space = await this.apps.access(user, w)
    if (write && !['owner', 'admin'].includes(space.role))
      fail(403, 'FORBIDDEN', '只有空间管理员可以管理模型连接')
    return space
  }
  private public(row: ModelConnection) {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      baseUrl: row.baseUrl,
      apiProtocol: row.apiProtocol,
      models: row.models,
      enabled: row.enabled,
      tokenParameter: row.tokenParameter,
      disableThinking: row.disableThinking,
      keyConfigured: true,
      keyMask: '••••••••',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }
  }
  async list(user: string, w: string) {
    await this.access(user, w)
    return (
      await this.db
        .getRepository(ModelConnection)
        .find({ where: { workspaceId: w }, order: { createdAt: 'DESC' } })
    ).map((r) => this.public(r))
  }
  async catalog(w: string) {
    const rows = await this.db
      .getRepository(ModelConnection)
      .findBy({ workspaceId: w, enabled: true })
    return rows.flatMap((c) =>
      c.models
        .filter(
          (model) =>
            !isBailian(c.baseUrl) || !bailianEmbeddings.some((item) => item.model === model),
        )
        .map((model) => ({
          connectionId: c.id,
          connectionName: c.name,
          apiProtocol: c.apiProtocol,
          model,
        })),
    )
  }
  async find(user: string, w: string, id: string) {
    await this.access(user, w)
    const row = await this.db.getRepository(ModelConnection).findOneBy({ id, workspaceId: w })
    if (!row) fail(404, 'NOT_FOUND', '模型连接不存在')
    return row
  }
  private endpoint(url: string) {
    try {
      assertEndpoint(url, this.settings.MODEL_ALLOWED_HOSTS)
    } catch {
      fail(
        400,
        'MODEL_ENDPOINT_NOT_ALLOWED',
        '地址必须是服务端允许域名的 HTTPS 地址，不能包含凭据、查询或端口',
      )
    }
  }
  async create(user: string, w: string, input: z.infer<typeof createConnectionSchema>) {
    await this.access(user, w, true)
    this.endpoint(input.baseUrl)
    if (!this.settings.MODEL_ENCRYPTION_KEY)
      fail(503, 'MODEL_ENCRYPTION_NOT_CONFIGURED', '请先运行 setup:env 并重启 API 与 Worker')
    const id = randomUUID()
    const { apiKey, ...data } = input
    const encryptedKey = encryptKey(apiKey, this.settings.MODEL_ENCRYPTION_KEY, w + ':' + id)
    return this.public(
      await this.db
        .getRepository(ModelConnection)
        .save(
          this.db
            .getRepository(ModelConnection)
            .create({ ...data, id, workspaceId: w, encryptedKey }),
        ),
    )
  }
  async update(user: string, w: string, id: string, input: z.infer<typeof updateConnectionSchema>) {
    await this.access(user, w, true)
    await this.find(user, w, id)
    if (input.baseUrl) this.endpoint(input.baseUrl)
    const { apiKey, ...data } = input
    if (apiKey && !this.settings.MODEL_ENCRYPTION_KEY)
      fail(503, 'MODEL_ENCRYPTION_NOT_CONFIGURED', '模型加密配置未就绪')
    await this.db.getRepository(ModelConnection).update(
      { id, workspaceId: w },
      {
        ...data,
        ...(apiKey
          ? { encryptedKey: encryptKey(apiKey, this.settings.MODEL_ENCRYPTION_KEY, w + ':' + id) }
          : {}),
      },
    )
    return this.public(await this.find(user, w, id))
  }
  async test(user: string, w: string, id: string, model: string) {
    await this.access(user, w, true)
    const row = await this.find(user, w, id)
    if (!row.models.includes(model)) fail(400, 'MODEL_NOT_ALLOWED', '模型不在连接目录中')
    const started = Date.now()
    try {
      const preset =
        isBailian(row.baseUrl) && bailianEmbeddings.find((item) => item.model === model)
      if (preset) {
        await embedTexts(
          this.db,
          w,
          id,
          model,
          ['连接测试'],
          preset.dimensions,
          this.settings,
          AbortSignal.timeout(15000),
        )
        return { ok: true, model, durationMs: Date.now() - started }
      }
      const gateway = await connectionGateway(this.db, w, id, this.settings)
      await gateway.generate({
        model,
        systemPrompt: '',
        userPrompt: 'Reply OK.',
        temperature: 0,
        signal: AbortSignal.timeout(15000),
      })
      return { ok: true, model, durationMs: Date.now() - started }
    } catch (e) {
      return {
        ok: false,
        model,
        durationMs: Date.now() - started,
        errorCode: e instanceof ExecutionError ? e.code : 'MODEL_UNAVAILABLE',
      }
    }
  }
}
