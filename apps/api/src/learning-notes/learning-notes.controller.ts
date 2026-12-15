import {
  Query,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common'
import { z } from 'zod'
import { LearningNote } from '@zhiliu/database'
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard'
import { envelope } from '../common/http/envelope'
import { fail } from '../common/http/api-error'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { StudyService } from './study.service'
const schema = z
  .object({ title: z.string().trim().min(1).max(120), content: z.string().max(50000) })
  .strict()
type NoteInput = z.infer<typeof schema>
@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class LearningNotesController {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(StudyService) private study: StudyService,
  ) {}
  @Get('learning/notes') async search(
    @Req() req: AuthenticatedRequest,
    @Query(
      new ZodValidationPipe(
        z.object({ search: z.string().trim().max(160).default('') }),
        '关键词过长',
      ),
    )
    query: { search: string },
  ) {
    return envelope(req, await this.study.all(req.user.row.userId, query.search))
  }
  @Get('learning/progress') async progress(@Req() req: AuthenticatedRequest) {
    return envelope(req, await this.study.progress(req.user.row.userId))
  }
  @Put('learning/progress/:chapter') async mark(
    @Req() req: AuthenticatedRequest,
    @Param('chapter') chapter: string,
    @Body(
      new ZodValidationPipe(
        z.object({ status: z.enum(['new', 'learning', 'mastered', 'review']) }).strict(),
        '进度无效',
      ),
    )
    body: { status: string },
  ) {
    return envelope(
      req,
      await this.study.mark(req.user.row.userId, this.chapter(chapter), body.status),
    )
  }
  private chapter(chapter: string) {
    const limits: Record<string, number> = {
      '01': 8,
      '02': 7,
      '03': 9,
      '04': 8,
      '05': 9,
      '06': 6,
      '11': 8,
      '12': 8,
      '13': 8,
      '14': 6,
    }
    const [topic, lesson] = chapter.split('-')
    if (!/^\d{2}-0[1-9]$/.test(chapter) || !limits[topic] || Number(lesson) > limits[topic])
      fail(400, 'INVALID_CHAPTER', '章节编号无效')
    return chapter
  }
  @Get('learning/chapters/:chapter/notes') async list(
    @Req() req: AuthenticatedRequest,
    @Param('chapter') chapter: string,
  ) {
    return envelope(
      req,
      await this.db.getRepository(LearningNote).find({
        where: { userId: req.user.row.userId, chapter: this.chapter(chapter) },
        order: { updatedAt: 'DESC' },
        take: 100,
      }),
    )
  }
  @Post('learning/chapters/:chapter/notes') async create(
    @Req() req: AuthenticatedRequest,
    @Param('chapter') chapter: string,
    @Body(new ZodValidationPipe(schema, '笔记名称或内容无效')) body: NoteInput,
  ) {
    const repo = this.db.getRepository(LearningNote)
    return envelope(
      req,
      await repo.save(
        repo.create({ ...body, chapter: this.chapter(chapter), userId: req.user.row.userId }),
      ),
    )
  }
  @Put('learning/chapters/:chapter/notes/:id') async update(
    @Req() req: AuthenticatedRequest,
    @Param('chapter') chapter: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(schema, '笔记名称或内容无效')) body: NoteInput,
  ) {
    const repo = this.db.getRepository(LearningNote)
    const note = await repo.findOneBy({
      id,
      chapter: this.chapter(chapter),
      userId: req.user.row.userId,
    })
    if (!note) fail(404, 'NOT_FOUND', '笔记不存在')
    return envelope(req, await repo.save(Object.assign(note, body)))
  }
  @Delete('learning/chapters/:chapter/notes/:id') async remove(
    @Req() req: AuthenticatedRequest,
    @Param('chapter') chapter: string,
    @Param('id') id: string,
  ) {
    const result = await this.db
      .getRepository(LearningNote)
      .delete({ id, chapter: this.chapter(chapter), userId: req.user.row.userId })
    if (!result.affected) fail(404, 'NOT_FOUND', '笔记不存在')
    return envelope(req, { deleted: true })
  }
}
