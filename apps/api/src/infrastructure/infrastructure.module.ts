import { Module } from '@nestjs/common'
import { db } from '@zhiliu/database'
import { config } from '@zhiliu/config'
export const DATABASE = Symbol('DATABASE')
export const API_CONFIG = Symbol('API_CONFIG')
export type Database = typeof db
export type ApiConfig = ReturnType<typeof config>
@Module({
  providers: [
    { provide: DATABASE, useValue: db },
    { provide: API_CONFIG, useFactory: config },
  ],
  exports: [DATABASE, API_CONFIG],
})
export class InfrastructureModule {}
