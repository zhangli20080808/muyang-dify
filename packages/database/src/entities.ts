import { LearningNote } from './learning-note'
import { KnowledgeBase, KnowledgeDocument, KnowledgeChunk } from './knowledge-entities'
import { WorkflowRelease, AppApiKey } from './publication-entities'
import { ModelConnection } from './model-connection'
import { WorkflowRun, WorkflowNodeRun, WorkflowRunEvent } from './run-entities'
import 'reflect-metadata'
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
  OneToMany,
  OneToOne,
  JoinColumn,
  type Relation,
} from 'typeorm'

// https://typeorm.bootcss.com/connection-options#postgres/cockroachdb%E8%BF%9E%E6%8E%A5%E9%80%89%E9%A1%B9
@Entity({ name: 'User' })
export class User {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'User_pkey' }) id!: string
  @Index('User_email_key', { unique: true })
  @Column({ type: 'text' })
  email!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text' }) passwordHash!: string
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @OneToMany(() => Session, (x) => x.user) sessions!: Relation<Session[]>
  @OneToMany(() => WorkspaceMember, (x) => x.user) memberships!: Relation<WorkspaceMember[]>
  @OneToMany(() => App, (x) => x.createdBy) createdApps!: Relation<App[]>
  @OneToMany(() => WorkflowDraft, (x) => x.updatedBy) updatedDrafts!: Relation<WorkflowDraft[]>
}

@Entity({ name: 'Session' })
@Index('Session_expiresAt_idx', ['expiresAt'])
export class Session {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'Session_pkey' }) id!: string
  @Index('Session_tokenHash_key', { unique: true })
  @Column({ type: 'text' })
  tokenHash!: string
  @Column({ type: 'text' }) userId!: string
  @Column({ type: 'timestamp', precision: 3 }) expiresAt!: Date
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @ManyToOne(() => User, (x) => x.sessions, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'Session_userId_fkey' })
  user!: Relation<User>
}

@Entity({ name: 'Workspace' })
export class Workspace {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'Workspace_pkey' }) id!: string
  @Column({ type: 'text' }) name!: string
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @OneToMany(() => WorkspaceMember, (x) => x.workspace) members!: Relation<WorkspaceMember[]>
  @OneToMany(() => App, (x) => x.workspace) apps!: Relation<App[]>
}

@Entity({ name: 'WorkspaceMember' })
@Index('WorkspaceMember_userId_idx', ['userId'])
export class WorkspaceMember {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkspaceMember_pkey' })
  workspaceId!: string
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkspaceMember_pkey' }) userId!: string
  @Column({ type: 'text' }) role!: string
  @ManyToOne(() => Workspace, (x) => x.members, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId', foreignKeyConstraintName: 'WorkspaceMember_workspaceId_fkey' })
  workspace!: Relation<Workspace>
  @ManyToOne(() => User, (x) => x.memberships, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'WorkspaceMember_userId_fkey' })
  user!: Relation<User>
}

@Entity({ name: 'WorkerHeartbeat' })
export class WorkerHeartbeat {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkerHeartbeat_pkey' }) id!: string
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt: Date = new Date()
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) startedAt!: Date
}

@Entity({ name: 'App' })
@Index('App_workspaceId_archivedAt_updatedAt_id_idx', [
  'workspaceId',
  'archivedAt',
  'updatedAt',
  'id',
])
export class App {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'App_pkey' }) id!: string
  @Column({ type: 'text' }) workspaceId!: string
  @Column({ type: 'text' }) name!: string
  @Column({ type: 'text', default: '' }) description!: string
  @Column({ type: 'text', nullable: true }) publishedReleaseId!: string | null
  @Column({ type: 'text', default: 'workflow' }) type!: string
  @Column({ type: 'text' }) createdById!: string
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt: Date = new Date()
  @Column({ type: 'timestamp', precision: 3, nullable: true }) archivedAt!: Date | null
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @ManyToOne(() => Workspace, (x) => x.apps, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId', foreignKeyConstraintName: 'App_workspaceId_fkey' })
  workspace!: Relation<Workspace>
  @ManyToOne(() => User, (x) => x.createdApps, { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'createdById', foreignKeyConstraintName: 'App_createdById_fkey' })
  createdBy!: Relation<User>
  @OneToOne(() => WorkflowDraft, (x) => x.app) draft!: Relation<WorkflowDraft>
}

@Entity({ name: 'WorkflowDraft' })
export class WorkflowDraft {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkflowDraft_pkey' }) id!: string
  @Index('WorkflowDraft_appId_key', { unique: true })
  @Column({ type: 'text' })
  appId!: string
  @Column({ type: 'integer', default: 1 }) schemaVersion!: number
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>
  @Column({ type: 'integer', default: 1 }) revision!: number
  @Column({ type: 'text' }) updatedById!: string
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt: Date = new Date()
  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
  @OneToOne(() => App, (x) => x.draft, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'appId', foreignKeyConstraintName: 'WorkflowDraft_appId_fkey' })
  app!: Relation<App>
  @ManyToOne(() => User, (x) => x.updatedDrafts, { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'updatedById', foreignKeyConstraintName: 'WorkflowDraft_updatedById_fkey' })
  updatedBy!: Relation<User>
}

@Entity({ name: 'LearningProgress' })
export class LearningProgress {
  @PrimaryColumn({ type: 'text' }) userId!: string
  @PrimaryColumn({ type: 'text' }) chapter!: string
  @Column({ type: 'text' }) status!: string
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: Relation<User>
}
export const entities = [
  LearningProgress,
  LearningNote,
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeChunk,
  WorkflowRelease,
  AppApiKey,
  ModelConnection,
  WorkflowRun,
  WorkflowNodeRun,
  WorkflowRunEvent,
  User,
  Session,
  Workspace,
  WorkspaceMember,
  WorkerHeartbeat,
  App,
  WorkflowDraft,
]

export { WorkflowRun, WorkflowNodeRun, WorkflowRunEvent } from './run-entities'

export { ModelConnection } from './model-connection'

export { WorkflowRelease, AppApiKey } from './publication-entities'

export { KnowledgeBase, KnowledgeDocument, KnowledgeChunk } from './knowledge-entities'

export { LearningNote } from './learning-note'
