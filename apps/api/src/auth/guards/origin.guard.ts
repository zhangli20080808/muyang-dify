import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { API_CONFIG, type ApiConfig } from '../../infrastructure/infrastructure.module'
import { fail } from '../../common/http/api-error'
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(API_CONFIG) private readonly env: ApiConfig) {}
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>()
    if (req.headers.origin !== this.env.APP_ORIGIN) fail(403, 'ORIGIN_REJECTED', '请求来源不受信任')
    return true
  }
}
