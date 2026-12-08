import {
  Entity,
  Column,
  PrimaryColumn,
  BeforeInsert,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm'
import { randomUUID } from 'node:crypto'
@Entity({ name: 'ModelConnection' })
@Index('ModelConnection_workspaceId_idx', ['workspaceId'])
export class ModelConnection {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text' }) baseUrl!: string
  @Column({ type: 'text', default: 'chat_completions' }) apiProtocol:
    | 'chat_completions'
    | 'responses' = 'chat_completions'
  @Column({ type: 'text', select: false }) encryptedKey!: string
  @Column({ type: 'jsonb' }) models!: string[]
  @Column({ type: 'boolean', default: true }) enabled = true
  @Column({ type: 'text', default: 'max_tokens' }) tokenParameter:
    | 'max_tokens'
    | 'max_completion_tokens' = 'max_tokens'
  @Column({ type: 'boolean', default: true }) disableThinking = true
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
