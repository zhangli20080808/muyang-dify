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

/**
 * 应用管理控制器
 * 所有接口前缀为 /api/v1，统一需要 JWT 鉴权
 */
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class AppsController {
  constructor(@Inject(AppsService) private readonly apps: AppsService) {}

  /**
   * GET /api/v1/workspaces/:workspaceId/apps
   * 分页查询指定工作空间下的应用列表
   */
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

  /**
   * POST /api/v1/workspaces/:workspaceId/apps
   * 在指定工作空间下创建一个新应用（type 固定为 workflow）
   */
  @Post('workspaces/:workspaceId/apps') async create(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Body(
      new ZodValidationPipe(
        createAppSchema,
        '名称为 1–60 字，描述最多 500 字；type 必填且只能是 workflow，不允许额外字段',
      ),
    )
    body: CreateAppDto,
  ) {
    return envelope(req, await this.apps.create(req.user.row.userId, w, body))
  }

  /**
   * GET /api/v1/workspaces/:workspaceId/apps/:appId
   * 获取指定应用的详细信息
   */
  @Get('workspaces/:workspaceId/apps/:appId') async detail(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    return envelope(req, await this.apps.findOne(req.user.row.userId, w, id))
  }

  /**
   * PATCH /api/v1/workspaces/:workspaceId/apps/:appId
   * 更新指定应用的资料（部分字段可更新）
   */
  @Patch('workspaces/:workspaceId/apps/:appId') async update(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
    @Body(new ZodValidationPipe(updateAppSchema, '应用资料无效')) body: UpdateAppDto,
  ) {
    return envelope(req, await this.apps.update(req.user.row.userId, w, id, body))
  }

  /**
   * DELETE /api/v1/workspaces/:workspaceId/apps/:appId
   * 归档（软删除）指定应用，HTTP 204 无响应体
   */
  @Delete('workspaces/:workspaceId/apps/:appId') @HttpCode(204) async archive(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    await this.apps.archive(req.user.row.userId, w, id)
  }

  /**
   * POST /api/v1/workspaces/:workspaceId/apps/:appId/restore
   * 恢复已归档的应用，HTTP 200
   */
  @Post('workspaces/:workspaceId/apps/:appId/restore') @HttpCode(200) async restore(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
  ) {
    return envelope(req, await this.apps.archive(req.user.row.userId, w, id, true))
  }
}
