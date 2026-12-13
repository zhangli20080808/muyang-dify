import {
  Body,
  Controller,
  Get,
  Post,
  Delete,
  HttpCode,
  Header,
  Query,
  Inject,
  Param,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { KnowledgeService } from './knowledge.service'
import { chunkPageSchema, createKnowledgeSchema, searchKnowledgeSchema } from './knowledge.dto'
import type { z } from 'zod'
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class KnowledgeController {
  constructor(@Inject(KnowledgeService) private service: KnowledgeService) {}
  @Get('workspaces/:workspaceId/knowledge-bases') async list(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
  ) {
    return envelope(r, await this.service.list(r.user.row.userId, w))
  }
  @Post('workspaces/:workspaceId/knowledge-bases') @HttpCode(201) async create(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Body(new ZodValidationPipe(createKnowledgeSchema, '知识库配置无效'))
    body: z.infer<typeof createKnowledgeSchema>,
  ) {
    return envelope(r, await this.service.create(r.user.row.userId, w, body))
  }
  @Get('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents') async documents(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
  ) {
    return envelope(r, await this.service.documents(r.user.row.userId, w, id))
  }
  @Get('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId/source')
  @Header('Cache-Control', 'no-store')
  async source(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @Param('documentId') d: string,
  ) {
    return envelope(r, await this.service.source(r.user.row.userId, w, id, d))
  }
  @Get('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId/chunks')
  @Header('Cache-Control', 'no-store')
  async chunks(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @Param('documentId') d: string,
    @Query(new ZodValidationPipe(chunkPageSchema, '切片分页参数无效'))
    query: z.infer<typeof chunkPageSchema>,
  ) {
    return envelope(
      r,
      await this.service.chunks(r.user.row.userId, w, id, d, query.limit, query.cursor),
    )
  }
  @Post('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents')
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 256 * 1024, files: 1, fields: 0 } }),
  )
  async upload(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @UploadedFile() file: { originalname: string; buffer: Buffer },
  ) {
    return envelope(r, await this.service.upload(r.user.row.userId, w, id, file))
  }
  @Post('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId/retry')
  @HttpCode(202)
  async retry(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @Param('documentId') d: string,
  ) {
    return envelope(r, await this.service.action(r.user.row.userId, w, id, d))
  }
  @Delete('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId')
  async remove(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @Param('documentId') d: string,
  ) {
    return envelope(r, await this.service.action(r.user.row.userId, w, id, d, true))
  }
  @Post('workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/search')
  @HttpCode(200)
  async search(
    @Req() r: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('knowledgeBaseId') id: string,
    @Body(new ZodValidationPipe(searchKnowledgeSchema, '检索参数无效'))
    body: z.infer<typeof searchKnowledgeSchema>,
  ) {
    return envelope(r, await this.service.search(r.user.row.userId, w, id, body.query, body.topK))
  }
}
