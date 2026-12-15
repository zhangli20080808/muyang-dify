import {
  Query,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Header,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { z } from 'zod'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { PublicationsService } from './publications.service'
import { publishSchema, publishedRunSchema, createKeySchema } from './publications.dto'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class PublicationsController {
  constructor(@Inject(PublicationsService) private service: PublicationsService) {}
  @Get('workspaces/:workspaceId/apps/:appId/releases')
  @Header('Cache-Control', 'no-store')
  async releases(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    return envelope(r, await this.service.releases(r.user.row.userId, w, a))
  }
  @Post('workspaces/:workspaceId/apps/:appId/releases')
  @Header('Cache-Control', 'no-store')
  @HttpCode(201)
  async publish(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Body(new ZodValidationPipe(publishSchema, '发布参数无效')) b: z.infer<typeof publishSchema>,
  ) {
    return envelope(r, await this.service.publish(r.user.row.userId, w, a, b.revision))
  }
  @Delete('workspaces/:workspaceId/apps/:appId/published')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async unpublish(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    await this.service.unpublish(r.user.row.userId, w, a)
  }
  @Get('workspaces/:workspaceId/apps/:appId/published')
  @Header('Cache-Control', 'no-store')
  async published(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    return envelope(r, await this.service.published(r.user.row.userId, w, a))
  }
  @Post('workspaces/:workspaceId/apps/:appId/published/runs')
  @Header('Cache-Control', 'no-store')
  @HttpCode(202)
  async run(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Body(new ZodValidationPipe(publishedRunSchema, '应用输入无效'))
    b: z.infer<typeof publishedRunSchema>,
  ) {
    return envelope(
      r,
      await this.service.createPublishedRun(
        r.user.row.userId,
        w,
        a,
        b.releaseId,
        b.inputs,
        b.conversationId,
      ),
    )
  }
  @Get('workspaces/:workspaceId/apps/:appId/published/runs')
  @Header('Cache-Control', 'no-store')
  async history(
    @Query('conversationId', new ZodValidationPipe(z.string().uuid().optional(), '无效会话'))
    conversationId: string | undefined,
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    return envelope(r, await this.service.history(r.user.row.userId, w, a, conversationId))
  }
  @Get('workspaces/:workspaceId/apps/:appId/published/runs/:runId')
  @Header('Cache-Control', 'no-store')
  async detail(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('runId') id: string,
  ) {
    return envelope(r, await this.service.publishedRun(r.user.row.userId, w, a, id))
  }
  @Get('workspaces/:workspaceId/apps/:appId/api-keys')
  @Header('Cache-Control', 'no-store')
  async keys(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    return envelope(r, await this.service.keys(r.user.row.userId, w, a))
  }
  @Post('workspaces/:workspaceId/apps/:appId/api-keys')
  @Header('Cache-Control', 'no-store')
  @HttpCode(201)
  async key(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Body(new ZodValidationPipe(createKeySchema, '密钥配置无效'))
    b: z.infer<typeof createKeySchema>,
  ) {
    return envelope(r, await this.service.createKey(r.user.row.userId, w, a, b))
  }
  @Post('workspaces/:workspaceId/apps/:appId/api-keys/:keyId/reveal')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async reveal(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('keyId') id: string,
  ) {
    return envelope(r, await this.service.revealKey(r.user.row.userId, w, a, id))
  }
  @Delete('workspaces/:workspaceId/apps/:appId/api-keys/:keyId')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async revoke(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('keyId') id: string,
  ) {
    await this.service.revoke(r.user.row.userId, w, a, id)
  }
}
