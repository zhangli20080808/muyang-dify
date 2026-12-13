import { randomUUID } from 'node:crypto'
import { Entity, PrimaryColumn, Column, CreateDateColumn, Index, BeforeInsert } from 'typeorm'
@Entity({ name: 'WorkflowRelease' })
@Index('WorkflowRelease_app_version_key', ['appId', 'version'], { unique: true })
export class WorkflowRelease {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) appId!: string
  @Column({ type: 'integer' }) version!: number
  @Column({ type: 'integer' }) sourceRevision!: number
  @Column({ type: 'integer' }) schemaVersion!: number
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>
  @Column({ type: 'text' }) createdById!: string
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
@Entity({ name: 'AppApiKey' })
@Index('AppApiKey_tokenHash_key', ['tokenHash'], { unique: true })
@Index('AppApiKey_app_idx', ['appId'])
export class AppApiKey {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) appId!: string
  @Column({ type: 'text' }) releaseId!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text', select: false }) tokenHash!: string
  @Column({ type: 'text', nullable: true, select: false }) encryptedToken!: string | null
  @Column({ type: 'text' }) prefix!: string
  @Column({ type: 'text' }) createdById!: string
  @Column({ type: 'integer' }) rateLimitPerMinute!: number
  @Column({ type: 'timestamp', precision: 3, nullable: true }) windowStart!: Date | null
  @Column({ type: 'integer', default: 0 }) windowCount = 0
  @Column({ type: 'timestamp', precision: 3, nullable: true }) lastUsedAt!: Date | null
  @Column({ type: 'timestamp', precision: 3 }) expiresAt!: Date
  @Column({ type: 'timestamp', precision: 3, nullable: true }) revokedAt!: Date | null
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
