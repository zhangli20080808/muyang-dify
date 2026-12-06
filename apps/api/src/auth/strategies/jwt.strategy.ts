import { Inject, Injectable } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { Strategy, ExtractJwt } from 'passport-jwt'
import type { Request } from 'express'
import { API_CONFIG, type ApiConfig } from '../../infrastructure/infrastructure.module'
import { TokenService, JWT_ISSUER, JWT_AUDIENCE } from '../token.service'
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(API_CONFIG) env: ApiConfig,
    @Inject(TokenService) private readonly tokens: TokenService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: env.JWT_SECRET,
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      ignoreExpiration: false,
      passReqToCallback: true,
    })
  }
  validate(req: Request, payload: unknown) {
    // Passport has already checked the signature and expiry; retain immediate revocation checks.
    return this.tokens.validateIdentity(this.tokens.readToken(req), payload)
  }
}
