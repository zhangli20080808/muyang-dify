import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { AppsService } from './apps.service'
import {
  createAppSchema,
  updateAppSchema,
  listAppsSchema,
  type CreateAppDto,
  type UpdateAppDto,
  type ListAppsDto,
} from './apps.dto'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class AppsController {
  constructor(@Inject(AppsService) private readonly apps: AppsService) {}
  @Get('workspaces/:workspaceId/apps') async list(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Query(new ZodValidationPipe(listAppsSchema, '列表参数无效')) q: ListAppsDto,
  ) {
    return {
      ...(await this.apps.list(req.user.row.userId, w, q)),
      requestId: envelope(req, null).requestId,
    }
  }
  @Post('workspaces/:workspaceId/apps') async create(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Body(new ZodValidationPipe(createAppSchema, '名称为 1–60 字，描述最多 500 字'))
    body: CreateAppDto,
  ) {
    return envelope(req, await this.apps.create(req.user.row.userId, w, body))
  }
  @Get('workspaces/:workspaceId/apps/:appId') async detail(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    return envelope(req, await this.apps.findOne(req.user.row.userId, w, id))
  }
  @Patch('workspaces/:workspaceId/apps/:appId') async update(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
    @Body(new ZodValidationPipe(updateAppSchema, '应用资料无效')) body: UpdateAppDto,
  ) {
    return envelope(req, await this.apps.update(req.user.row.userId, w, id, body))
  }
  @Delete('workspaces/:workspaceId/apps/:appId') @HttpCode(204) async archive(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    await this.apps.archive(req.user.row.userId, w, id)
  }
  @Post('workspaces/:workspaceId/apps/:appId/restore') @HttpCode(200) async restore(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    return envelope(req, await this.apps.archive(req.user.row.userId, w, id, true))
  }
}
