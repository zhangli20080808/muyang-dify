import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { AppsModule } from '../apps/apps.module'
import { ModelsController } from './models.controller'
import { ModelsService } from './models.service'
@Module({
  imports: [AuthModule, InfrastructureModule, AppsModule],
  controllers: [ModelsController],
  providers: [ModelsService],
  exports: [ModelsService],
})
export class ModelsModule {}
