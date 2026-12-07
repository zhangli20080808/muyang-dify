import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  HttpCode,
  Inject,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common'
import type { z } from 'zod'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { envelope } from '../common/http/envelope'
import { ModelsService } from './models.service'
import { createConnectionSchema, updateConnectionSchema, testConnectionSchema } from './models.dto'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class ModelsController {
  constructor(@Inject(ModelsService) private models: ModelsService) {}
  @Get('workspaces/:workspaceId/model-connections') async list(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
  ) {
    return envelope(r, await this.models.list(r.user.row.userId, w))
  }
  @Post('workspaces/:workspaceId/model-connections') @HttpCode(201) async create(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Body(new ZodValidationPipe(createConnectionSchema, '连接配置无效'))
    body: z.infer<typeof createConnectionSchema>,
  ) {
    return envelope(r, await this.models.create(r.user.row.userId, w, body))
  }
  @Patch('workspaces/:workspaceId/model-connections/:connectionId') async update(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('connectionId') id: string,
    @Body(new ZodValidationPipe(updateConnectionSchema, '连接配置无效'))
    body: z.infer<typeof updateConnectionSchema>,
  ) {
    return envelope(r, await this.models.update(r.user.row.userId, w, id, body))
  }
  @Post('workspaces/:workspaceId/model-connections/:connectionId/test') @HttpCode(200) async test(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('connectionId') id: string,
    @Body(new ZodValidationPipe(testConnectionSchema, '测试参数无效'))
    body: z.infer<typeof testConnectionSchema>,
  ) {
    return envelope(r, await this.models.test(r.user.row.userId, w, id, body.model))
  }
}
