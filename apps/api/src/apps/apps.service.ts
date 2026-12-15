import { App, WorkflowDraft, IsNull } from '@zhiliu/database'
import { Inject, Injectable } from '@nestjs/common'
import { initialDefinition, appTemplate } from '@zhiliu/workflow-schema'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { WorkspacesService } from '../workspaces/workspaces.service'
import { fail } from '../common/http/api-error'
import type { CreateAppDto, UpdateAppDto, ListAppsDto } from './apps.dto'
@Injectable()
export class AppsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(WorkspacesService) private readonly spaces: WorkspacesService,
  ) {}
  async access(userId: string, workspaceId: string, write = false) {
    const space = await this.spaces.findOne(userId, workspaceId)
    if (write && !['owner', 'admin', 'editor'].includes(space.role))
      fail(403, 'FORBIDDEN', '当前角色只有查看权限')
    return space
  }
  async findOne(userId: string, workspaceId: string, id: string, write = false) {
    await this.access(userId, workspaceId, write)
    const app = await this.db.getRepository(App).findOne({ where: { id, workspaceId } })
    if (!app) fail(404, 'NOT_FOUND', '应用不存在')
    return app
  }
  async create(userId: string, workspaceId: string, data: CreateAppDto) {
    await this.access(userId, workspaceId, true)
    return this.db.transaction(async (tx) => {
      const { template, ...fields } = data
      const app = await tx.save(
        App,
        tx.create(App, { ...fields, workspaceId, createdById: userId }),
      )
      await tx.save(
        WorkflowDraft,
        tx.create(WorkflowDraft, {
          appId: app.id,
          definition: template ? appTemplate(template) : initialDefinition(),
          updatedById: userId,
        }),
      )
      return app
    })
  }

  async list(userId: string, workspaceId: string, query: ListAppsDto) {
    await this.access(userId, workspaceId)
    let cursor: { id: string; updatedAt: Date } | undefined
    if (query.cursor) {
      try {
        const parsed = JSON.parse(Buffer.from(query.cursor, 'base64url').toString())
        if (typeof parsed.id !== 'string' || typeof parsed.updatedAt !== 'string') throw Error()
        cursor = { id: parsed.id, updatedAt: new Date(parsed.updatedAt) }
        if (!Number.isFinite(cursor.updatedAt.getTime())) throw Error()
      } catch {
        fail(400, 'INVALID_CURSOR', '分页游标无效')
      }
    }
    const builder = this.db
      .getRepository(App)
      .createQueryBuilder('app')
      .where('app.workspaceId = :workspaceId', { workspaceId })
      .andWhere(query.archived === 'true' ? 'app.archivedAt IS NOT NULL' : 'app.archivedAt IS NULL')
    if (query.search) builder.andWhere('app.name ILIKE :search', { search: `%${query.search}%` })
    if (cursor)
      builder.andWhere('(app.updatedAt < :date OR (app.updatedAt = :date AND app.id < :id))', {
        date: cursor.updatedAt,
        id: cursor.id,
      })
    const rows = await builder
      .orderBy('app.updatedAt', 'DESC')
      .addOrderBy('app.id', 'DESC')
      .take(query.limit + 1)
      .getMany()
    const hasMore = rows.length > query.limit,
      data = rows.slice(0, query.limit),
      last = data.at(-1)
    return {
      data,
      page: {
        hasMore,
        nextCursor:
          hasMore && last
            ? Buffer.from(JSON.stringify({ id: last.id, updatedAt: last.updatedAt })).toString(
                'base64url',
              )
            : null,
      },
    }
  }
  async update(userId: string, workspaceId: string, id: string, data: UpdateAppDto) {
    await this.findOne(userId, workspaceId, id, true)
    return this.db.transaction(async (tx) => {
      const changed = await tx
        .getRepository(App)
        .update({ id, workspaceId, archivedAt: IsNull() }, data)
      if (!changed.affected) fail(409, 'APP_ARCHIVED', '请先恢复应用')
      return tx.getRepository(App).findOneOrFail({ where: { id } })
    })
  }
  async archive(userId: string, workspaceId: string, id: string, restore = false) {
    await this.findOne(userId, workspaceId, id, true)
    await this.db
      .getRepository(App)
      .update({ id, workspaceId }, { archivedAt: restore ? null : new Date() })
    return this.db.getRepository(App).findOneByOrFail({ id, workspaceId })
  }
}
