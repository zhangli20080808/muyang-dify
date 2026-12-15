import { Inject, Injectable } from '@nestjs/common'
import { encryptKey, decryptKey } from '@zhiliu/model-providers'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import {
  App,
  AppApiKey,
  WorkflowDraft,
  WorkflowRelease,
  WorkflowRun,
  WorkspaceMember,
  type EntityManager,
} from '@zhiliu/database'
import type { Definition } from '@zhiliu/workflow-schema'
import type { z } from 'zod'
import {
  API_CONFIG,
  type ApiConfig,
  DATABASE,
  type Database,
} from '../infrastructure/infrastructure.module'
import { AppsService } from '../apps/apps.service'
import { RunsService } from '../runs/runs.service'
import { fail } from '../common/http/api-error'
import { createKeySchema } from './publications.dto'
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
@Injectable()
export class PublicationsService {
  constructor(
    @Inject(DATABASE) private db: Database,
    @Inject(API_CONFIG) private settings: ApiConfig,
    @Inject(AppsService) private apps: AppsService,
    @Inject(RunsService) private runs: RunsService,
  ) {}
  private async admin(user: string, w: string, appId: string) {
    const app = await this.apps.findOne(user, w, appId)
    const space = await this.apps.access(user, w)
    if (!['owner', 'admin'].includes(space.role))
      fail(403, 'FORBIDDEN', '发布和密钥管理需要空间管理员权限')
    return app
  }
  private async lock(tx: EntityManager, w: string, id: string) {
    const app = await tx.findOne(App, {
      where: { id, workspaceId: w },
      lock: { mode: 'pessimistic_write' },
    })
    if (!app) fail(404, 'NOT_FOUND', '应用不存在')
    if (app.archivedAt) fail(409, 'APP_ARCHIVED', '已归档应用不可发布或调用')
    return app
  }
  private releaseInfo(r: WorkflowRelease) {
    return {
      id: r.id,
      version: r.version,
      sourceRevision: r.sourceRevision,
      schemaVersion: r.schemaVersion,
      createdAt: r.createdAt,
    }
  }
  async releases(user: string, w: string, a: string) {
    const app = await this.apps.findOne(user, w, a)
    const releases = await this.db
      .getRepository(WorkflowRelease)
      .find({ where: { workspaceId: w, appId: a }, order: { version: 'DESC' }, take: 50 })
    return {
      publishedReleaseId: app.publishedReleaseId,
      releases: releases.map((r) => this.releaseInfo(r)),
    }
  }
  async publish(user: string, w: string, a: string, revision: number) {
    await this.admin(user, w, a)
    return this.db.transaction(async (tx) => {
      const app = await this.lock(tx, w, a)
      const draft = await tx.findOneOrFail(WorkflowDraft, {
        where: { appId: a },
        lock: { mode: 'pessimistic_read' },
      })
      if (draft.revision !== revision)
        fail(412, 'REVISION_CONFLICT', '草稿已改变，请刷新并确认最新版本后发布')
      await this.runs.checkDefinition(draft.definition as Definition, w)
      const current = app.publishedReleaseId
        ? await tx.findOneBy(WorkflowRelease, { id: app.publishedReleaseId })
        : null
      if (current?.sourceRevision === revision) return this.releaseInfo(current)
      const last = await tx.findOne(WorkflowRelease, {
        where: { appId: a },
        order: { version: 'DESC' },
      })
      const release = await tx.save(
        WorkflowRelease,
        tx.create(WorkflowRelease, {
          workspaceId: w,
          appId: a,
          version: (last?.version ?? 0) + 1,
          sourceRevision: revision,
          schemaVersion: draft.schemaVersion,
          definition: structuredClone(draft.definition),
          createdById: user,
        }),
      )
      await tx.update(App, { id: a }, { publishedReleaseId: release.id })
      return this.releaseInfo(release)
    })
  }
  async unpublish(user: string, w: string, a: string) {
    await this.admin(user, w, a)
    await this.db.transaction(async (tx) => {
      await this.lock(tx, w, a)
      await tx.update(App, { id: a }, { publishedReleaseId: null })
    })
  }
  async published(user: string, w: string, a: string) {
    const app = await this.apps.findOne(user, w, a)
    if (app.archivedAt || !app.publishedReleaseId)
      fail(404, 'NOT_PUBLISHED', '应用未发布或已停止使用')
    const r = await this.db
      .getRepository(WorkflowRelease)
      .findOneByOrFail({ id: app.publishedReleaseId, appId: a, workspaceId: w })
    const definition = r.definition as Definition
    const start = definition.nodes.find((n) => n.kind === 'start')!
    const end = definition.nodes.find((n) => n.kind === 'end')!
    return {
      appId: a,
      name: app.name,
      description: app.description,
      releaseId: r.id,
      version: r.version,
      inputs: start.kind === 'start' ? start.config.inputs : [],
      outputs:
        end.kind === 'end' ? end.config.outputs.map((o) => ({ name: o.name, type: o.type })) : [],
    }
  }
  async createPublishedRun(
    user: string,
    w: string,
    a: string,
    releaseId: string,
    inputs: Record<string, unknown>,
    conversationId?: string,
  ) {
    await this.apps.findOne(user, w, a)
    return this.db.transaction(async (tx) => {
      const app = await this.lock(tx, w, a)
      if (!app.publishedReleaseId) fail(409, 'NOT_PUBLISHED', '应用尚未发布')
      if (app.publishedReleaseId !== releaseId)
        fail(412, 'RELEASE_CHANGED', '应用版本已更新，请刷新页面后重新提交')
      const r = await tx.findOneByOrFail(WorkflowRelease, {
        id: releaseId,
        appId: a,
        workspaceId: w,
      })
      // 同一应用的创建请求在上面的事务锁内串行执行，避免连续追问抢跑。
      if (conversationId) {
        if (typeof inputs.query !== 'string' || !inputs.query.trim())
          fail(400, 'INVALID_MESSAGE', '请填写问题')
        const last = await tx
          .getRepository(WorkflowRun)
          .findOne({
            where: {
              conversationId,
              workspaceId: w,
              appId: a,
              createdById: user,
              source: 'published',
            },
            order: { createdAt: 'DESC' },
          })
        if (last && last.releaseId !== releaseId)
          fail(409, 'NEW_CONVERSATION', '版本已变更，请新建对话')
        if (last && ['running', 'queued'].includes(last.status))
          fail(409, 'CHAT_BUSY', '上一轮还在生成')
      }
      return this.runInfo(
        await this.runs.enqueue(
          tx,
          user,
          w,
          a,
          r.definition as Definition,
          r.sourceRevision,
          inputs,
          { source: 'published', releaseId, conversationId },
        ),
      )
    })
  }
  runInfo(run: WorkflowRun) {
    // Consumer routes never expose the workflow definition, credentials, or other users' inputs.
    return {
      id: run.id,
      releaseId: run.releaseId ?? null,
      source: run.source,
      conversationId: run.conversationId ?? null,
      status: run.status,
      inputs: run.inputs,
      output: run.output ?? null,
      errorCode: run.errorCode ?? null,
      createdAt: run.createdAt,
      startedAt: run.startedAt ?? null,
      finishedAt: run.finishedAt ?? null,
    }
  }
  async history(user: string, w: string, a: string, conversationId?: string) {
    await this.apps.findOne(user, w, a)
    return (
      await this.db.getRepository(WorkflowRun).find({
        where: {
          workspaceId: w,
          appId: a,
          createdById: user,
          source: 'published',
          ...(conversationId ? { conversationId } : {}),
        },
        order: { createdAt: 'DESC', id: 'DESC' },
        take: conversationId ? 100 : 20,
      })
    ).map((r) => this.runInfo(r))
  }
  async publishedRun(user: string, w: string, a: string, id: string) {
    await this.apps.findOne(user, w, a)
    const r = await this.db
      .getRepository(WorkflowRun)
      .findOneBy({ id, workspaceId: w, appId: a, createdById: user, source: 'published' })
    if (!r) fail(404, 'NOT_FOUND', '运行记录不存在')
    return this.runInfo(r)
  }
  private keyInfo(k: AppApiKey) {
    return {
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      releaseId: k.releaseId,
      expiresAt: k.expiresAt,
      revokedAt: k.revokedAt ?? null,
      rateLimitPerMinute: k.rateLimitPerMinute,
      lastUsedAt: k.lastUsedAt ?? null,
      createdAt: k.createdAt,
    }
  }
  async keys(user: string, w: string, a: string) {
    await this.admin(user, w, a)
    return (
      await this.db.getRepository(AppApiKey).find({
        where: { workspaceId: w, appId: a },
        order: { createdAt: 'DESC', id: 'DESC' },
        take: 100,
      })
    ).map((k) => this.keyInfo(k))
  }
  async createKey(user: string, w: string, a: string, input: z.infer<typeof createKeySchema>) {
    await this.admin(user, w, a)
    return this.db.transaction(async (tx) => {
      const app = await this.lock(tx, w, a)
      if (!app.publishedReleaseId) fail(409, 'NOT_PUBLISHED', '请先发布应用')
      const release = await tx.findOneBy(WorkflowRelease, {
        id: input.releaseId,
        appId: a,
        workspaceId: w,
      })
      if (!release) fail(404, 'NOT_FOUND', '发布版本不存在')
      const id = randomUUID()
      if (!this.settings.MODEL_ENCRYPTION_KEY)
        fail(503, 'KEY_ENCRYPTION_UNAVAILABLE', '请先配置服务端加密主密钥')
      const token = 'zlk_' + randomBytes(32).toString('base64url')
      const k = await tx.save(
        AppApiKey,
        tx.create(AppApiKey, {
          name: input.name,
          releaseId: release.id,
          rateLimitPerMinute: input.rateLimitPerMinute,
          workspaceId: w,
          appId: a,
          createdById: user,
          id,
          encryptedToken: encryptKey(
            token,
            this.settings.MODEL_ENCRYPTION_KEY,
            `app-key:${w}:${a}:${id}`,
          ),
          tokenHash: digest(token),
          prefix: token.slice(0, 12),
          expiresAt: new Date(Date.now() + input.expiresInDays * 86400000),
        }),
      )
      return { ...this.keyInfo(k), apiKey: token }
    })
  }
  async revealKey(user: string, w: string, a: string, id: string) {
    await this.admin(user, w, a)
    const k = await this.db
      .getRepository(AppApiKey)
      .createQueryBuilder('key')
      .addSelect('key.encryptedToken')
      .where('key.id = :id AND key.workspaceId = :w AND key.appId = :a', { id, w, a })
      .getOne()
    if (!k) fail(404, 'NOT_FOUND', '密钥不存在')
    if (k.revokedAt || k.expiresAt <= new Date())
      fail(409, 'KEY_INACTIVE', '已撤销或过期的密钥不可查看')
    if (!k.encryptedToken)
      fail(409, 'KEY_NOT_RECOVERABLE', '旧密钥仅保存哈希，无法找回；请签发新密钥并更新业务系统')
    try {
      return {
        apiKey: decryptKey(
          k.encryptedToken,
          this.settings.MODEL_ENCRYPTION_KEY,
          `app-key:${w}:${a}:${id}`,
        ),
      }
    } catch {
      fail(503, 'KEY_DECRYPTION_UNAVAILABLE', '密钥暂时无法解密，请检查服务端加密主密钥')
    }
  }
  async revoke(user: string, w: string, a: string, id: string) {
    await this.admin(user, w, a)
    const changed = await this.db
      .getRepository(AppApiKey)
      .update({ id, workspaceId: w, appId: a }, { revokedAt: new Date() })
    if (!changed.affected) fail(404, 'NOT_FOUND', '密钥不存在')
  }
  private async validKey(tx: EntityManager, id: string, appId: string, lock = false) {
    const k = await tx.findOne(AppApiKey, {
      where: { id, appId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    })
    if (!k || k.revokedAt || k.expiresAt <= new Date())
      fail(401, 'INVALID_API_KEY', '应用密钥无效、已撤销或已过期')
    const member = await tx.findOneBy(WorkspaceMember, {
      workspaceId: k.workspaceId,
      userId: k.createdById,
    })
    if (!member || !['owner', 'admin'].includes(member.role))
      fail(401, 'INVALID_API_KEY', '密钥签发者已失去管理权限')
    return k
  }
  async authenticate(token: string, appId: string) {
    if (!/^zlk_[A-Za-z0-9_-]{43}$/.test(token))
      fail(401, 'INVALID_API_KEY', '需要有效的应用 API Key')
    const k = await this.db.getRepository(AppApiKey).findOneBy({ tokenHash: digest(token), appId })
    if (!k) fail(401, 'INVALID_API_KEY', '应用密钥无效')
    return this.validKey(this.db.manager, k.id, appId)
  }
  async invoke(keyId: string, a: string, inputs: Record<string, unknown>) {
    return this.db.transaction(async (tx) => {
      // Same lock order as key issuance: app first, key second. Prevents revoke/limit races.
      const candidate = await tx.findOneBy(AppApiKey, { id: keyId, appId: a })
      if (!candidate) fail(401, 'INVALID_API_KEY', '应用密钥无效')
      const app = await this.lock(tx, candidate.workspaceId, a)
      if (!app.publishedReleaseId) fail(409, 'NOT_PUBLISHED', '应用已停止使用')
      const key = await this.validKey(tx, keyId, a, true)
      const now = await tx.query('SELECT NOW() AS now')
      const start = new Date(Math.floor(new Date(now[0].now).getTime() / 60000) * 60000)
      const used = key.windowStart?.getTime() === start.getTime() ? key.windowCount : 0
      if (used >= key.rateLimitPerMinute)
        fail(429, 'API_RATE_LIMIT', '应用密钥本分钟调用次数已达上限')
      const release = await tx.findOneByOrFail(WorkflowRelease, {
        id: key.releaseId,
        appId: a,
        workspaceId: key.workspaceId,
      })
      const run = await this.runs.enqueue(
        tx,
        key.createdById,
        key.workspaceId,
        a,
        release.definition as Definition,
        release.sourceRevision,
        inputs,
        { source: 'api', releaseId: release.id, apiKeyId: key.id },
      )
      await tx.update(
        AppApiKey,
        { id: key.id },
        { windowStart: start, windowCount: used + 1, lastUsedAt: new Date() },
      )
      return this.runInfo(run)
    })
  }
  async invocation(keyId: string, a: string, id: string) {
    const key = await this.validKey(this.db.manager, keyId, a)
    const app = await this.db.getRepository(App).findOneBy({ id: a, workspaceId: key.workspaceId })
    if (!app || app.archivedAt || !app.publishedReleaseId)
      fail(404, 'NOT_PUBLISHED', '应用已停止使用')
    const run = await this.db
      .getRepository(WorkflowRun)
      .findOneBy({ id, apiKeyId: keyId, appId: a, workspaceId: key.workspaceId, source: 'api' })
    if (!run) fail(404, 'NOT_FOUND', '运行记录不存在')
    return this.runInfo(run)
  }
}
