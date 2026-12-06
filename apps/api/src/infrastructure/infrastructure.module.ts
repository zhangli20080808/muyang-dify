import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DataSource, databaseOptions, entities } from '@zhiliu/database'
import { config } from '@zhiliu/config'
export const DATABASE = DataSource
export const API_CONFIG = Symbol('API_CONFIG')
export type Database = DataSource
export type ApiConfig = ReturnType<typeof config>
@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => ({ ...databaseOptions(), retryAttempts: 1 }) }),
    TypeOrmModule.forFeature(entities),
  ],
  providers: [{ provide: API_CONFIG, useFactory: config }],
  exports: [TypeOrmModule, API_CONFIG],
})
export class InfrastructureModule {}
