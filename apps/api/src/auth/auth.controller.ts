import { Body, Controller, Get, Post, Req, Inject, UseGuards, HttpCode } from '@nestjs/common'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { AuthService } from './auth.service'
import { TokenService } from './token.service'
import { JwtAuthGuard, type AuthenticatedRequest } from './guards/jwt-auth.guard'
import { AuthRateLimitGuard, type LoginRequest } from './guards/auth-rate-limit.guard'
import { LocalAuthGuard, type LocalAuthenticatedRequest } from './guards/local-auth.guard'
import { registerSchema, type RegisterDto } from './dto/auth.schema'
@Controller('api/v1')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TokenService) private readonly tokens: TokenService,
  ) {}
  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(AuthRateLimitGuard, LocalAuthGuard)
  async login(@Req() req: LocalAuthenticatedRequest) {
    const data = await this.auth.login(req.user, this.tokens.readToken(req), req.attemptKey)
    return envelope(req, data)
  }
  @Post('auth/register')
  @UseGuards(AuthRateLimitGuard)
  async register(
    @Req() req: LoginRequest,
    @Body(new ZodValidationPipe(registerSchema, '昵称需 2–40 字，邮箱需有效，密码需 12–128 个字符'))
    body: RegisterDto,
  ) {
    const data = await this.auth.register(body, this.tokens.readToken(req))
    return envelope(req, data)
  }
  @Get('auth/me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    const { row } = req.user
    return envelope(req, {
      user: { id: row.user.id, email: row.user.email, name: row.user.name },
    })
  }
  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: AuthenticatedRequest) {
    await this.auth.logout(req.user)
  }
}
