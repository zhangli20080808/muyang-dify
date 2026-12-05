import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { TokenService, type AuthIdentity } from '../token.service'
export type AuthenticatedRequest = Request & { auth: AuthIdentity }
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(TokenService) private readonly tokens: TokenService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>()
    req.auth = await this.tokens.authenticate(req)
    return true
  }
}
