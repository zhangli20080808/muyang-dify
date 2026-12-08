import {
  Body,
  Controller,
  Get,
  HttpCode,
  Header,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import type { z } from 'zod'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { PublicationsService } from './publications.service'
import { AppKeyGuard, type AppKeyRequest } from './app-key.guard'
import { invokeSchema } from './publications.dto'
@Controller('api/v1')
@UseGuards(AppKeyGuard)
export class InvocationsController {
  constructor(@Inject(PublicationsService) private service: PublicationsService) {}
  @Post('invoke/apps/:appId/runs')
  @Header('Cache-Control', 'no-store')
  @HttpCode(202)
  async create(
    @Req() r: AppKeyRequest,
    @Param('appId') a: string,
    @Body(new ZodValidationPipe(invokeSchema, '应用输入无效')) b: z.infer<typeof invokeSchema>,
  ) {
    return envelope(r, await this.service.invoke(r.appKeyId, a, b.inputs))
  }
  @Get('invoke/apps/:appId/runs/:runId')
  @Header('Cache-Control', 'no-store')
  async detail(@Req() r: AppKeyRequest, @Param('appId') a: string, @Param('runId') id: string) {
    return envelope(r, await this.service.invocation(r.appKeyId, a, id))
  }
}
