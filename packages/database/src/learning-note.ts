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
@Entity({ name: 'LearningNote' })
@Index('LearningNote_userId_chapter_idx', ['userId', 'chapter'])
export class LearningNote {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'LearningNote_pkey' }) id!: string
  @Column({ type: 'text' }) userId!: string
  @Column({ type: 'text' }) chapter!: string
  @Column({ type: 'text' }) title!: string
  @Column({ type: 'text' }) content!: string
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'LearningNote_userId_fkey' })
  user!: Relation<User>
}
