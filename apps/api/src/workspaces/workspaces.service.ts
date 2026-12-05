import { Inject, Injectable } from '@nestjs/common'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
@Injectable()
export class WorkspacesService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}
  async list(userId: string) {
    const rows = await this.db.workspaceMember.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { workspaceId: 'asc' },
    })
    return rows.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role }))
  }
  async findOne(userId: string, id: string) {
    const member = await this.db.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: id, userId } },
      include: { workspace: true },
    })
    if (!member) fail(404, 'NOT_FOUND', '空间不存在')
    return { id: member.workspaceId, name: member.workspace.name, role: member.role }
  }
}
