import { randomUUID } from 'node:crypto'
import { Entity, PrimaryColumn, Column, CreateDateColumn, Index, BeforeInsert } from 'typeorm'
@Entity({ name: 'WorkflowRun' })
@Index('WorkflowRun_app_created_idx', ['appId', 'createdAt'])
@Index('WorkflowRun_conversation_idx', ['conversationId', 'createdAt'])
export class WorkflowRun {
  @Column({ type: 'text', nullable: true }) conversationId!: string | null
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) appId!: string
  @Column({ type: 'text' }) createdById!: string
  @Column({ type: 'text', nullable: true }) releaseId!: string | null
  @Column({ type: 'text', nullable: true }) apiKeyId!: string | null
  @Column({ type: 'text', default: 'draft' }) source!: 'draft' | 'published' | 'api'
  @Column({ type: 'integer' }) revision!: number
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>
  @Column({ type: 'jsonb' }) inputs!: Record<string, unknown>
  @Column({ type: 'jsonb', nullable: true }) output!: Record<string, unknown> | null
  @Column({ type: 'text', default: 'queued' }) status!: string
  @Column({ type: 'text', nullable: true }) errorCode!: string | null
  @Column({ type: 'boolean', default: false }) cancelRequested!: boolean
  @Column({ type: 'integer', default: 0 }) lastSequence!: number
  @Column({ type: 'text', nullable: true }) workerId!: string | null
  @Column({ type: 'timestamp', precision: 3, nullable: true }) leaseExpiresAt!: Date | null
  @Column({ type: 'timestamp', precision: 3, nullable: true }) startedAt!: Date | null
  @Column({ type: 'timestamp', precision: 3, nullable: true }) finishedAt!: Date | null
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
@Entity({ name: 'WorkflowNodeRun' })
export class WorkflowNodeRun {
  @PrimaryColumn({ type: 'text' }) runId!: string
  @PrimaryColumn({ type: 'text' }) nodeId!: string
  @Column({ type: 'text' }) status!: string
  @Column({ type: 'jsonb', nullable: true }) output!: Record<string, unknown> | null
  @Column({ type: 'jsonb', nullable: true }) usage!: Record<string, unknown> | null
  @Column({ type: 'text', nullable: true }) errorCode!: string | null
  @Column({ type: 'timestamp', precision: 3, nullable: true }) startedAt!: Date | null
  @Column({ type: 'timestamp', precision: 3, nullable: true }) finishedAt!: Date | null
}
@Entity({ name: 'WorkflowRunEvent' })
export class WorkflowRunEvent {
  @PrimaryColumn({ type: 'text' }) runId!: string
  @PrimaryColumn({ type: 'integer' }) sequence!: number
  @Column({ type: 'jsonb' }) payload!: Record<string, unknown>
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}
