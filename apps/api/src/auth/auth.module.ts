import { JwtModule } from '@nestjs/jwt'
import { Module } from '@nestjs/common'
import {
  API_CONFIG,
  type ApiConfig,
  InfrastructureModule,
} from '../infrastructure/infrastructure.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { TokenService, JWT_ISSUER, JWT_AUDIENCE } from './token.service'
import { RateLimitService } from './rate-limit.service'
import { JwtAuthGuard } from './guards/jwt-auth.guard'
import { AuthRateLimitGuard } from './guards/auth-rate-limit.guard'
@Module({
  imports: [
    InfrastructureModule,
    JwtModule.registerAsync({
      imports: [InfrastructureModule],
      inject: [API_CONFIG],
      useFactory: (env: ApiConfig) => ({
        secret: env.JWT_SECRET,
        signOptions: { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
        verifyOptions: { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, RateLimitService, JwtAuthGuard, AuthRateLimitGuard],
  exports: [JwtAuthGuard, TokenService],
})
export class AuthModule {}
