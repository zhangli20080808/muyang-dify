import { Controller, Get, Inject, Param, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { envelope } from '../common/http/envelope'
import { WorkspacesService } from './workspaces.service'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class WorkspacesController {
  constructor(@Inject(WorkspacesService) private readonly workspaces: WorkspacesService) {}
  @Get('workspaces') async list(@Req() req: AuthenticatedRequest) {
    return envelope(req, await this.workspaces.list(req.auth.row.userId))
  }
  @Get('workspaces/:id') async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return envelope(req, await this.workspaces.findOne(req.auth.row.userId, id))
  }
}
