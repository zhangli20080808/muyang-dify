import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { LearningNotesController } from './learning-notes.controller'
import { StudyService } from './study.service'
@Module({
  providers: [StudyService],
  imports: [InfrastructureModule, AuthModule],
  controllers: [LearningNotesController],
})
export class LearningNotesModule {}
