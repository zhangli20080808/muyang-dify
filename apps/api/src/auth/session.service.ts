import { Inject, Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import { csrfToken, tokenHash } from '@zhiliu/security'
import {
  API_CONFIG,
  DATABASE,
  type ApiConfig,
  type Database,
} from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
export const SESSION_COOKIE = 'zhiliu_session'
export const SESSION_TTL_SECONDS = 28800
@Injectable()
export class SessionService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(API_CONFIG) private readonly env: ApiConfig,
  ) {}
  readToken(req: Request) {
    const cookie = req.headers.cookie
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(SESSION_COOKIE + '='))
    return cookie?.slice(SESSION_COOKIE.length + 1) ?? ''
  }
  async authenticate(req: Request) {
    const token = this.readToken(req)
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) fail(401, 'UNAUTHENTICATED', '请先登录')
    const row = await this.db.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: true },
    })
    if (!row || row.expiresAt <= new Date()) fail(401, 'UNAUTHENTICATED', '会话已失效')
    return { row, token }
  }
  csrfToken(token: string) {
    return csrfToken(token, this.env.SESSION_SECRET)
  }
  setCookie(res: Response, token: string, clear = false) {
    const secure = process.env.NODE_ENV === 'production'
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : SESSION_TTL_SECONDS}${secure ? '; Secure' : ''}`,
    )
  }
}
export type AuthSession = Awaited<ReturnType<SessionService['authenticate']>>
