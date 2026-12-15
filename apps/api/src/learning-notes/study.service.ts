import { Inject, Injectable } from '@nestjs/common'
import { LearningNote, LearningProgress } from '@zhiliu/database'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
@Injectable()
export class StudyService {
  constructor(@Inject(DATABASE) private db: Database) {}
  all(userId: string, search: string) {
    const notes = this.db
      .getRepository(LearningNote)
      .createQueryBuilder('n')
      .where('n.userId = :userId', { userId })
    // 按纯文本查找，关键词里的 % 和 _ 也只代表它们自己。
    if (search)
      notes.andWhere(
        '(strpos(lower(n.title), lower(:word)) > 0 OR strpos(lower(n.content), lower(:word)) > 0)',
        { word: search },
      )
    return notes.orderBy('n.updatedAt', 'DESC').take(100).getMany()
  }
  progress(userId: string) {
    return this.db
      .getRepository(LearningProgress)
      .find({
        select: { chapter: true, status: true, updatedAt: true },
        where: { userId },
        order: { updatedAt: 'DESC' },
      })
  }
  async mark(userId: string, chapter: string, status: string) {
    // 用复合主键原子更新，避免多个标签页首次打开时创建重复记录。
    const [row] = await this.db.query(
      `INSERT INTO "LearningProgress" ("userId",chapter,status) VALUES ($1,$2,$3)
ON CONFLICT ("userId",chapter) DO UPDATE SET status=EXCLUDED.status,"updatedAt"=now() RETURNING chapter,status,"updatedAt"`,
      [userId, chapter, status],
    )
    return row
  }
}
