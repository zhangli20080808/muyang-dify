import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm'
@Entity({ name: 'KnowledgeBase' })
export class KnowledgeBase {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text', default: 'openai' }) provider!: 'openai' | 'ollama'
  @Column({ type: 'text', nullable: true }) connectionId!: string | null
  @Column({ type: 'text' }) model!: string
  @Column({ type: 'integer' }) dimensions!: number
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}
@Entity({ name: 'KnowledgeDocument' })
export class KnowledgeDocument {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) knowledgeBaseId!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text', select: false }) source!: string
  @Column({ type: 'text' }) checksum!: string
  @Column({ type: 'text' }) status!: string
  @Column({ type: 'text', nullable: true }) activeGeneration!: string | null
  @Column({ type: 'text', nullable: true }) processingGeneration!: string | null
  @Column({ type: 'timestamp', nullable: true }) leaseExpiresAt!: Date | null
  @Column({ type: 'text', nullable: true }) errorCode!: string | null
  @Column({ type: 'timestamp', nullable: true }) deletedAt!: Date | null
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}
@Entity({ name: 'KnowledgeChunk' })
export class KnowledgeChunk {
  @PrimaryColumn({ type: 'text' }) id!: string
  @Column({ type: 'text' }) documentId!: string
  @Column({ type: 'text' }) generation!: string
  @Column({ type: 'integer' }) ordinal!: number
  @Column({ type: 'text' }) content!: string
  @Column({ type: 'integer' }) startLine!: number
  @Column({ type: 'integer' }) endLine!: number
}
