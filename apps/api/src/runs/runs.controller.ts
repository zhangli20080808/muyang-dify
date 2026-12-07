import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import type { Response } from 'express'
import { z } from 'zod'
import { Session } from '@zhiliu/database'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { AppsService } from '../apps/apps.service'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { envelope } from '../common/http/envelope'
import { RunsService } from './runs.service'
const input = z
  .object({
    revision: z.number().int().positive(),
    inputs: z.record(z.union([z.string().max(20000), z.number().finite(), z.boolean()])),
  })
  .strict()
const cursor = z.object({ after: z.coerce.number().int().min(0).default(0) }).strict()
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class RunsController {
  constructor(
    @Inject(RunsService) private runs: RunsService,
    @Inject(AppsService) private apps: AppsService,
    @Inject(DATABASE) private db: Database,
  ) {}
  @Get('workspaces/:workspaceId/models') async models(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
  ) {
    await this.apps.access(req.user.row.userId, w)
    return envelope(req, this.runs.models())
  }
  @Post('workspaces/:workspaceId/apps/:appId/runs') @HttpCode(202) async create(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Body(new ZodValidationPipe(input, '运行参数无效')) body: z.infer<typeof input>,
  ) {
    return envelope(req, await this.runs.create(req.user.row.userId, w, a, body))
  }
  @Get('workspaces/:workspaceId/apps/:appId/runs') async list(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
  ) {
    return envelope(req, await this.runs.list(req.user.row.userId, w, a))
  }
  @Get('workspaces/:workspaceId/apps/:appId/runs/:runId') async detail(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('runId') id: string,
  ) {
    return envelope(req, await this.runs.detail(req.user.row.userId, w, a, id))
  }
  @Post('workspaces/:workspaceId/apps/:appId/runs/:runId/cancel') @HttpCode(200) async cancel(
    @Req() req: AuthenticatedRequest,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('runId') id: string,
  ) {
    return envelope(req, await this.runs.cancel(req.user.row.userId, w, a, id))
  }
  @Get('workspaces/:workspaceId/apps/:appId/runs/:runId/events') async events(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Param('workspaceId') w: string,
    @Param('appId') a: string,
    @Param('runId') id: string,
    @Query(new ZodValidationPipe(cursor, '事件游标无效')) query: z.infer<typeof cursor>,
  ) {
    await this.runs.find(req.user.row.userId, w, a, id)
    res
      .status(200)
      .set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
    res.flushHeaders()
    let closed = false,
      sequence = query.after
    res.on('close', () => {
      closed = true
    })
    try {
      while (!closed) {
        const session = await this.db.getRepository(Session).findOneBy({ id: req.user.row.id })
        if (!session || session.expiresAt <= new Date()) {
          res.write('event: auth_error\ndata: {}\n\n')
          break
        }
        const run = await this.runs.find(req.user.row.userId, w, a, id),
          events = await this.runs.events(id, sequence)
        for (const event of events) {
          if (closed) break
          res.write(
            `id: ${event.sequence}\nevent: node\ndata: ${JSON.stringify(event.payload)}\n\n`,
          )
          sequence = event.sequence
        }
        if (!['queued', 'running'].includes(run.status) && sequence >= run.lastSequence) {
          res.write(
            `event: complete\ndata: ${JSON.stringify({ status: run.status, errorCode: run.errorCode })}\n\n`,
          )
          break
        }
        res.write(': heartbeat\n\n')
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    } catch {
      if (!closed) res.write('event: error\ndata: {"code":"STREAM_INTERRUPTED"}\n\n')
    } finally {
      if (!closed) res.end()
    }
  }
}
