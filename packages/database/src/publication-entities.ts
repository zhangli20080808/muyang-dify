import { randomUUID } from 'node:crypto'
import { Entity, PrimaryColumn, Column, CreateDateColumn, Index, BeforeInsert } from 'typeorm'

/**
 * 发布版本，即对外的不可变快照。
 * 发布动作把当前草稿原样冻结成一行，之后草稿怎么改都不影响它；
 * 成员页面与 API 调用跑的永远是某个 release，而不是草稿。
 */
@Entity({ name: 'WorkflowRelease' })
@Index('WorkflowRelease_app_version_key', ['appId', 'version'], { unique: true })
export class WorkflowRelease {
  /** 主键，插入前由 assignId 生成 UUID；应用上的 publishedReleaseId 指向它。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属工作空间，用于权限隔离与统计。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 所属应用。与 version 组成唯一索引，保证同一应用内版本号不重复。 */
  @Column({ type: 'text' }) appId!: string

  /** 版本号，按应用自增（v1、v2…），递增由发布逻辑计算，不使用数据库序列。 */
  @Column({ type: 'integer' }) version!: number

  /**
   * 发布时草稿的 revision。
   * 用于溯源"这一版是从哪个草稿状态发布的"，排查"改了没生效"时先比这两个号。
   */
  @Column({ type: 'integer' }) sourceRevision!: number

  /** 冻结时定义结构的版本号，与 WorkflowDraft.schemaVersion 同源，供结构升级时识别旧版本。 */
  @Column({ type: 'integer' }) schemaVersion!: number

  /** 发布时冻结的完整流程图 JSON。运行时读取它，不读草稿。 */
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>

  /** 发布人，用于审计与"谁上线了这一版"的追溯。 */
  @Column({ type: 'text' }) createdById!: string

  /** 发布时间；同一应用的版本列表按它倒序展示。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}

/**
 * 应用 API Key，供外部系统调用已发布版本。
 * 令牌本身不落库：平时只存哈希用于鉴权，另存一份加密副本供"查看密钥"使用。
 */
@Entity({ name: 'AppApiKey' })
@Index('AppApiKey_tokenHash_key', ['tokenHash'], { unique: true })
@Index('AppApiKey_app_idx', ['appId'])
export class AppApiKey {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属工作空间，用于权限隔离与用量统计。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 所属应用；单独建索引支撑"某应用的密钥列表"查询。 */
  @Column({ type: 'text' }) appId!: string

  /** 绑定的发布版本。密钥只对这一个版本生效，重新发布不会自动升级绑定。 */
  @Column({ type: 'text' }) releaseId!: string

  /** 密钥名称，由创建者填写，仅用于在列表里区分用途。 */
  @Column({ type: 'text' }) name!: string

  /**
   * 令牌哈希，鉴权时比对用。
   * `select: false` 让普通查询默认不返回这一列，避免哈希顺着列表接口泄露。
   */
  @Column({ type: 'text', select: false }) tokenHash!: string

  /**
   * 令牌的加密副本，仅在"查看密钥"时解密返回。
   * 存加密副本而不是明文，是为了既不牺牲可用性、又不在库里留下可直接使用的密钥；
   * 同样 `select: false`，不参与常规查询。
   */
  @Column({ type: 'text', nullable: true, select: false }) encryptedToken!: string | null

  /** 展示用前缀（如 `zg-xxxx`），列表里用来肉眼辨识是哪把密钥，长度不足以反推令牌。 */
  @Column({ type: 'text' }) prefix!: string

  /** 创建人，用于审计与"谁签发了这把钥匙"。 */
  @Column({ type: 'text' }) createdById!: string

  /** 限流阈值：每分钟允许的调用次数。 */
  @Column({ type: 'integer' }) rateLimitPerMinute!: number

  /**
   * 当前限流窗口的起点。
   * 与 windowCount 组成固定窗口计数：窗口过期后把它重置为新的起点。
   */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) windowStart!: Date | null

  /** 当前窗口内已消耗的调用次数，配合 windowStart 判断是否超限。 */
  @Column({ type: 'integer', default: 0 }) windowCount = 0

  /** 最近一次成功调用的时间。用于识别长期闲置的密钥，也是"是否还在用"的唯一依据。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) lastUsedAt!: Date | null

  /** 到期时间。过期后鉴权直接拒绝，与是否吊销无关。 */
  @Column({ type: 'timestamp', precision: 3 }) expiresAt!: Date

  /**
   * 吊销时间，非空即失效。
   * 不物理删除：保留行才能让历史运行里的 apiKeyId 继续可追溯，也能回答"什么时候被谁吊销"。
   */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) revokedAt!: Date | null

  /** 创建时间。密钥列表按它倒序展示。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
