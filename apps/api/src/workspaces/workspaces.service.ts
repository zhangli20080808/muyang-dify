import { InjectRepository } from '@nestjs/typeorm'
import { WorkspaceMember, type Repository } from '@zhiliu/database'
import { Injectable } from '@nestjs/common'
import { fail } from '../common/http/api-error'
@Injectable()
export class WorkspacesService {
  constructor(
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
  ) {}
  async list(userId: string) {
    const rows = await this.members.find({
      where: { userId },
      relations: { workspace: true },
      order: { workspaceId: 'asc' },
    })
    return rows.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role }))
  }
  async findOne(userId: string, id: string) {
    const member = await this.members.findOne({
      where: { workspaceId: id, userId },
      relations: { workspace: true },
    })
    if (!member) fail(404, 'NOT_FOUND', '空间不存在')
    return { id: member.workspaceId, name: member.workspace.name, role: member.role }
  }
}
