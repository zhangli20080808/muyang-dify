import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import type { Response } from 'express'
import { definitionSchema, type Definition } from '@zhiliu/workflow-schema'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { envelope } from '../common/http/envelope'
import { draftSchema, type SaveDraftDto } from './workflows.dto'
import { WorkflowsService, draftEtag } from './workflows.service'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class WorkflowsController {
  constructor(@Inject(WorkflowsService) private readonly workflows: WorkflowsService) {}
  @Get('workspaces/:workspaceId/apps/:appId/workflow/draft') async get(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const draft = await this.workflows.get(req.user.row.userId, w, id)
    res.setHeader('ETag', draftEtag(draft.revision))
    res.setHeader('Cache-Control', 'no-store')
    return envelope(req, draft)
  }
  @Put('workspaces/:workspaceId/apps/:appId/workflow/draft') async save(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
    @Headers('if-match') match: string | undefined,
    @Body(new ZodValidationPipe(draftSchema, '流程协议或版本无效')) body: SaveDraftDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const draft = await this.workflows.save(req.user.row.userId, w, id, match, body)
    res.setHeader('ETag', draftEtag(draft.revision))
    return envelope(req, draft)
  }
  @Post('workspaces/:workspaceId/apps/:appId/workflow/validate') @HttpCode(200) async validate(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') id: string,
    @Body(new ZodValidationPipe(definitionSchema, '流程协议无效')) definition: Definition,
  ) {
    return envelope(req, await this.workflows.validate(req.user.row.userId, w, id, definition))
  }
}
