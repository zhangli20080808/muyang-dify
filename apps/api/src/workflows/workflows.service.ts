import { App, WorkflowDraft, IsNull } from '@zhiliu/database'
import { Inject, Injectable } from '@nestjs/common'
import { validateDefinition, type Definition } from '@zhiliu/workflow-schema'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { AppsService } from '../apps/apps.service'
import { fail } from '../common/http/api-error'
import type { SaveDraftDto } from './workflows.dto'
export const draftEtag = (revision: number) => `"${revision}"`
@Injectable()
export class WorkflowsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AppsService) private readonly apps: AppsService,
  ) {}
  async get(userId: string, w: string, id: string) {
    await this.apps.findOne(userId, w, id)
    return this.db.getRepository(WorkflowDraft).findOneOrFail({
      where: { appId: id },
      select: { definition: true, schemaVersion: true, revision: true, updatedAt: true },
    })
  }
  async save(userId: string, w: string, id: string, match: string | undefined, body: SaveDraftDto) {
    await this.apps.findOne(userId, w, id, true)
    if (!match) fail(428, 'PRECONDITION_REQUIRED', '保存需要 If-Match 修订号')
    if (!/^"[1-9][0-9]*"$/.test(match)) fail(412, 'REVISION_CONFLICT', '草稿版本冲突，请重新加载')
    const revision = Number(match.slice(1, -1))
    if (!Number.isSafeInteger(revision)) fail(412, 'REVISION_CONFLICT', '草稿版本冲突')
    return this.db.transaction(async (tx) => {
      // Lock the owning app before updating its draft; archive and save serialize on this row.
      const active = await tx
        .getRepository(App)
        .update({ id, workspaceId: w, archivedAt: IsNull() }, { updatedAt: new Date() })
      if (!active.affected) fail(409, 'APP_ARCHIVED', '已归档应用不能保存')
      const result = await tx
        .getRepository(WorkflowDraft)
        .update(
          { appId: id, revision },
          { ...body, revision: () => '"revision" + 1', updatedById: userId },
        )
      if (!result.affected)
        fail(412, 'REVISION_CONFLICT', '草稿已被其他编辑器修改，请保全本地流程并加载远端版本')
      return tx.getRepository(WorkflowDraft).findOneOrFail({
        where: { appId: id },
        select: { definition: true, schemaVersion: true, revision: true, updatedAt: true },
      })
    })
  }
  async validate(userId: string, w: string, id: string, definition: Definition) {
    await this.apps.findOne(userId, w, id)
    return validateDefinition(definition)
  }
}
