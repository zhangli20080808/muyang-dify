import { Injectable, Inject, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { PublicationsService } from './publications.service'
export type AppKeyRequest = Request & { appKeyId: string }
@Injectable()
export class AppKeyGuard implements CanActivate {
  constructor(@Inject(PublicationsService) private service: PublicationsService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AppKeyRequest>()
    const token = /^Bearer ([^ ]+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''
    const key = await this.service.authenticate(token, String(req.params.appId))
    req.appKeyId = key.id
    return true
  }
}
