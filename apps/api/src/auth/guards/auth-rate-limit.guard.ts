import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { RateLimitService } from '../rate-limit.service'
export type LoginRequest = Request & { attemptKey: string }
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(@Inject(RateLimitService) private readonly limits: RateLimitService) {}
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<LoginRequest>()
    req.attemptKey = this.limits.check(req.ip, context.getHandler().name, 10)
    return true
  }
}
