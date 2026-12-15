import { randomUUID } from 'node:crypto'
import {
  Entity,
  Column,
  PrimaryColumn,
  BeforeInsert,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  type Relation,
} from 'typeorm'
import { User } from './entities'

/**
 * 章节笔记，学习中心里"记录自己的理解"的落库形态。
 * 仅归属人可见，答题性质的进度不在这里，见 LearningProgress。
 */
@Entity({ name: 'LearningNote' })
@Index('LearningNote_userId_chapter_idx', ['userId', 'chapter'])
export class LearningNote {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'LearningNote_pkey' }) id!: string

  /** 笔记归属的账号。外键级联：账号删除时笔记一并清理，不存在共享笔记。 */
  @Column({ type: 'text' }) userId!: string

  /**
   * 所属章节标识（与 LearningProgress.chapter 同一套取值）。
   * 与 userId 组成索引，支撑"某人在某章节的笔记列表"这一唯一查询路径。
   */
  @Column({ type: 'text' }) chapter!: string

  /** 笔记标题，创建时必填，同时作为列表里的折叠条文案。 */
  @Column({ type: 'text' }) title!: string

  /** 笔记正文，纯文本存储（换行原样保留），长度上限由接口层校验。 */
  @Column({ type: 'text' }) content!: string

  /** 创建时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  /** 最后修改时间。列表按它倒序，保证刚改过的笔记排在最前。 */
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'LearningNote_userId_fkey' })
  user!: Relation<User>
}
