import { ModelsModule } from '../models/models.module'
import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { AppsModule } from '../apps/apps.module'
import { RunsController } from './runs.controller'
import { RunsService } from './runs.service'
@Module({
  imports: [AuthModule, InfrastructureModule, AppsModule, ModelsModule],
  controllers: [RunsController],
  providers: [RunsService],
  exports: [RunsService],
})
export class RunsModule {}
