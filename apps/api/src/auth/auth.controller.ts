import { Body, Controller, Get, Post, Req, Res, Inject, UseGuards, HttpCode } from '@nestjs/common'
import type { Response } from 'express'
import { envelope } from '../common/http/envelope'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { AuthService } from './auth.service'
import { SessionService } from './session.service'
import { SessionGuard, type AuthenticatedRequest } from './guards/session.guard'
import { OriginGuard } from './guards/origin.guard'
import { AuthRateLimitGuard, type LoginRequest } from './guards/auth-rate-limit.guard'
import { loginSchema, registerSchema, type LoginDto, type RegisterDto } from './dto/auth.schema'
@Controller('api/v1')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(OriginGuard, AuthRateLimitGuard)
  async login(
    @Req() req: LoginRequest,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(loginSchema, '请填写有效邮箱和密码')) body: LoginDto,
  ) {
    const { token, ...data } = await this.auth.login(
      body,
      this.sessions.readToken(req),
      req.attemptKey,
    )
    this.sessions.setCookie(res, token)
    return envelope(req, data)
  }
  @Post('auth/register')
  @UseGuards(OriginGuard, AuthRateLimitGuard)
  async register(
    @Req() req: LoginRequest,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(registerSchema, '昵称需 2–40 字，邮箱需有效，密码需 12–128 个字符'))
    body: RegisterDto,
  ) {
    const { token, ...data } = await this.auth.register(body, this.sessions.readToken(req))
    this.sessions.setCookie(res, token)
    return envelope(req, data)
  }
  @Get('auth/me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthenticatedRequest) {
    const { row, token } = req.auth
    return envelope(req, {
      user: { id: row.user.id, email: row.user.email, name: row.user.name },
      csrfToken: this.sessions.csrfToken(token),
    })
  }
  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(OriginGuard, SessionGuard)
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.auth, String(req.headers['x-csrf-token'] ?? ''))
    this.sessions.setCookie(res, '', true)
  }
}
