import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { SessionService, type AuthSession } from '../session.service'
export type AuthenticatedRequest = Request & { auth: AuthSession }
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>()
    req.auth = await this.sessions.authenticate(req)
    return true
  }
}
