import { Injectable, type ExecutionContext } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import type { CurrentUser } from '@zhiliu/contracts'
import { fail } from '../../common/http/api-error'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { loginSchema } from '../dto/auth.schema'
import type { LoginRequest } from './auth-rate-limit.guard'
export type LocalAuthenticatedRequest = LoginRequest & { user: CurrentUser }
@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  private readonly validation = new ZodValidationPipe(loginSchema, '请填写有效邮箱和密码')
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<LoginRequest>()
    // Guards precede controller pipes. Validate and normalize before Passport extracts credentials.
    req.body = this.validation.transform(req.body)
    return super.canActivate(context)
  }
  handleRequest<TUser>(error: unknown, user: TUser | false | null): TUser {
    if (error) throw error
    if (!user) fail(401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
    return user
  }
}
