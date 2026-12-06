import { Injectable } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import type { Request } from 'express'
import type { AuthIdentity } from '../token.service'
import { fail } from '../../common/http/api-error'
export type AuthenticatedRequest = Request & { user: AuthIdentity }
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(error: unknown, user: TUser | false | null): TUser {
    if (error) throw error
    if (!user) fail(401, 'UNAUTHENTICATED', '登录令牌无效或已过期，请重新登录')
    return user
  }
}
