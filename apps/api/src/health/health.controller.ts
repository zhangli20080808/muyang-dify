import { Controller, Get, Inject, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { envelope } from '../common/http/envelope'
import { HealthService } from './health.service'
@Controller('api/v1')
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}
  @Get('health/live') live(@Req() req: Request) {
    return envelope(req, { status: 'alive' })
  }
  @Get('health/ready') async ready(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.health.ready()
    res.status(data.status === 'ready' ? 200 : 503)
    return envelope(req, data)
  }
}
