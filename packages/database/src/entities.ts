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
/** 账号。邮箱唯一作为登录标识，口令只存单向哈希。 */
@Entity({ name: 'User' })
export class User {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'User_pkey' }) id!: string

  /** 登录邮箱。唯一索引保证同一邮箱只能注册一个账号，同时作为登录查询的入口。 */
  @Index('User_email_key', { unique: true })
  @Column({ type: 'text' })
  email!: string

  /** 展示用昵称，可重名，不参与任何唯一约束。 */
  @Column({ type: 'text' }) name!: string

  /** 口令的单向哈希，不存明文；校验时对提交的口令重新哈希后比对。 */
  @Column({ type: 'text' }) passwordHash!: string

  /** 注册时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }

  /** 该账号的全部登录会话；删除用户时会话级联删除。 */
  @OneToMany(() => Session, (x) => x.user) sessions!: Relation<Session[]>

  /** 该账号加入的工作空间及其角色。 */
  @OneToMany(() => WorkspaceMember, (x) => x.user) memberships!: Relation<WorkspaceMember[]>

  /** 该账号创建的应用。用户被删除时因 RESTRICT 约束而无法级联删除，避免应用失去归属。 */
  @OneToMany(() => App, (x) => x.createdBy) createdApps!: Relation<App[]>

  /** 该账号最后编辑过的草稿，用于审计"谁改过流程"。 */
  @OneToMany(() => WorkflowDraft, (x) => x.updatedBy) updatedDrafts!: Relation<WorkflowDraft[]>
}

/**
 * 登录会话。
 * 存的是令牌哈希而不是令牌本身，所以即使库被读走也无法直接冒用；
 * 一次登录（一个标签页的登录态）对应一行。
 */
@Entity({ name: 'Session' })
@Index('Session_expiresAt_idx', ['expiresAt'])
export class Session {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'Session_pkey' }) id!: string

  /**
   * 客户端令牌的哈希值。
   * 唯一索引让每个令牌只能对应一个会话；鉴权时先把请求头里的令牌哈希再查这张表。
   */
  @Index('Session_tokenHash_key', { unique: true })
  @Column({ type: 'text' })
  tokenHash!: string

  /** 会话归属的账号；外键级联删除，账号被删则所有登录态同时失效。 */
  @Column({ type: 'text' }) userId!: string

  /** 过期时间。过期后请求按 401 处理，需要重新登录；有独立索引供清理任务扫描。 */
  @Column({ type: 'timestamp', precision: 3 }) expiresAt!: Date

  /** 登录时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }

  @ManyToOne(() => User, (x) => x.sessions, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'Session_userId_fkey' })
  user!: Relation<User>
}

/** 工作空间。所有应用、知识库、模型连接都挂在它下面，是多租户隔离的边界。 */
@Entity({ name: 'Workspace' })
export class Workspace {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'Workspace_pkey' }) id!: string

  /** 空间名称，仅用于展示，可重名。 */
  @Column({ type: 'text' }) name!: string

  /** 创建时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }

  /** 空间成员及各自角色，权限判定的数据来源。 */
  @OneToMany(() => WorkspaceMember, (x) => x.workspace) members!: Relation<WorkspaceMember[]>

  /** 空间下的应用列表。 */
  @OneToMany(() => App, (x) => x.workspace) apps!: Relation<App[]>
}

/**
 * 工作空间成员关系。
 * 主键是 (workspaceId, userId)，同一个人在同一空间只可能有一个角色。
 */
@Entity({ name: 'WorkspaceMember' })
@Index('WorkspaceMember_userId_idx', ['userId'])
export class WorkspaceMember {
  /** 所属工作空间，与 userId 共同构成主键。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkspaceMember_pkey' })
  workspaceId!: string

  /** 成员账号 ID，与 workspaceId 共同构成主键；单独建索引用于"我加入了哪些空间"的反查。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkspaceMember_pkey' }) userId!: string

  /**
   * 角色，决定能做什么：
   * owner（拥有者，可删空间）/ admin（管理发布与密钥）/ editor（可编辑流程）/ viewer（只读）。
   * 权限判断统一读这一列，不在业务代码里另立标志。
   */
  @Column({ type: 'text' }) role!: string

  @ManyToOne(() => Workspace, (x) => x.members, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId', foreignKeyConstraintName: 'WorkspaceMember_workspaceId_fkey' })
  workspace!: Relation<Workspace>

  @ManyToOne(() => User, (x) => x.memberships, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'WorkspaceMember_userId_fkey' })
  user!: Relation<User>
}

/**
 * worker 存活心跳。
 * 每个 worker 进程一行，靠定时更新 updatedAt 表示"我还活着"；
 * 调度方据此判断是否存在可用的执行者，避免任务入队后无人领取。
 */
@Entity({ name: 'WorkerHeartbeat' })
export class WorkerHeartbeat {
  /** worker 实例 ID，同时是主键；同一实例重启会复用或覆盖这一行。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkerHeartbeat_pkey' }) id!: string

  /** 最近一次心跳时间，由 UpdateDateColumn 在每次更新时自动刷新。 */
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt: Date = new Date()

  /** 进程首次注册时间，用于观察实例存活时长。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) startedAt!: Date
}

/** 应用（目前只有工作流类型），是草稿、发布版本和运行记录的归属主体。 */
@Entity({ name: 'App' })
@Index('App_workspaceId_archivedAt_updatedAt_id_idx', [
  'workspaceId',
  'archivedAt',
  'updatedAt',
  'id',
])
export class App {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'App_pkey' }) id!: string

  /** 所属工作空间，列表查询与权限隔离的过滤条件。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 应用名称，展示与搜索用。 */
  @Column({ type: 'text' }) name!: string

  /** 应用描述，默认空串而不是 null，前端可直接渲染无需判空。 */
  @Column({ type: 'text', default: '' }) description!: string

  /**
   * 当前对外生效的发布版本 ID。
   * 冗余在应用行上是为了列表页直接展示"已发布"状态，不必每次关联查询最新版本；
   * 为 null 表示从未发布或已停止发布。
   */
  @Column({ type: 'text', nullable: true }) publishedReleaseId!: string | null

  /** 应用类型，目前只有 workflow；保留该列以便后续扩展对话流等形态。 */
  @Column({ type: 'text', default: 'workflow' }) type!: string

  /** 创建者。外键为 RESTRICT：只要还有应用，账号就不能被删除，避免出现无主应用。 */
  @Column({ type: 'text' }) createdById!: string

  /** 创建时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  /** 最后更新时间。列表默认按它倒序，归档操作也会刷新它。 */
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt: Date = new Date()

  /**
   * 归档时间，软删除标记。
   * 为 null 表示正常；非空表示已归档——从默认列表隐藏，但草稿、发布与运行记录全部保留，可随时恢复。
   * 列表索引正是按 (workspaceId, archivedAt, updatedAt, id) 建的，支撑"过滤归档 + 时间倒序 + 稳定分页"。
   */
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

  /** 应用当前的可编辑草稿，一对一；新建应用时同步创建，应用删除时级联删除。 */
  @OneToOne(() => WorkflowDraft, (x) => x.app) draft!: Relation<WorkflowDraft>
}

/**
 * 工作流草稿，即"编辑中的唯一真相"。
 * 每个应用只有一行（appId 唯一），保存时整体覆盖 definition 并递增 revision。
 */
@Entity({ name: 'WorkflowDraft' })
export class WorkflowDraft {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'WorkflowDraft_pkey' }) id!: string

  /** 所属应用。唯一索引保证一个应用只有一份草稿，也避免并发创建出两份。 */
  @Index('WorkflowDraft_appId_key', { unique: true })
  @Column({ type: 'text' })
  appId!: string

  /**
   * 定义结构自身的版本号，与业务数据无关。
   * 用于将来升级节点/边的 JSON 结构时识别并迁移旧格式，默认 1。
   */
  @Column({ type: 'integer', default: 1 }) schemaVersion!: number

  /** 完整流程图 JSON（节点、边与画布布局），每次保存整体覆盖。 */
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>

  /**
   * 草稿修订号，每次保存 +1。
   * 运行与发布都会记录当时的 revision，用来回答"这一版是从哪个草稿状态来的"，
   * 也是判断前端手上定义是否过期的依据。
   */
  @Column({ type: 'integer', default: 1 }) revision!: number

  /** 最后一次保存人。外键 RESTRICT，账号有草稿记录时不可删除，保留审计链。 */
  @Column({ type: 'text' }) updatedById!: string

  /** 最后保存时间。 */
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

/**
 * 章节学习进度。
 * 主键 (userId, chapter) 天然幂等：同一用户同一章节只有一行，
 * 首次打开与重复打开都走 upsert，不会产生重复记录。
 */
@Entity({ name: 'LearningProgress' })
export class LearningProgress {
  /** 学员账号 ID，与 chapter 共同构成主键。 */
  @PrimaryColumn({ type: 'text' }) userId!: string

  /** 章节标识（如 `01-foundation`），与 userId 共同构成主键。 */
  @PrimaryColumn({ type: 'text' }) chapter!: string

  /** 学习状态，取值由调用方约定（如未开始 / 进行中 / 已完成），服务端只做存储与回显。 */
  @Column({ type: 'text' }) status!: string

  /** 最近一次操作时间，用于"继续上次学习"的排序。 */
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: Relation<User>
}

/** 全局实体注册表，TypeORM 初始化时只认这个数组。新增实体必须同时加到这里。 */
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
