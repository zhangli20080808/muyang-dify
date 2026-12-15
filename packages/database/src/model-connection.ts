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

/**
 * 模型连接：一套 OpenAI 兼容端点的接入配置。
 * 密钥加密存储且默认不查询返回，同一工作空间可配多个连接供不同应用选用。
 */
@Entity({ name: 'ModelConnection' })
@Index('ModelConnection_workspaceId_idx', ['workspaceId'])
export class ModelConnection {
  /** 主键，插入前由 assignId 生成 UUID。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属工作空间，用于权限隔离与"只看到自己的连接"。单独建索引支撑该列表查询。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 连接名称，由用户填写，用于在模型选择器里区分不同供应商。 */
  @Column({ type: 'text' }) name!: string

  /** 端点根地址（如 https://api.openai.com/v1），请求时在它后面拼具体路径。 */
  @Column({ type: 'text' }) baseUrl!: string

  /**
   * 调用协议：
   * chat_completions 走 `/chat/completions`（通用兼容接口），
   * responses 走 `/responses`（新版接口，支持部分供应商的额外能力）。
   */
  @Column({ type: 'text', default: 'chat_completions' }) apiProtocol:
    | 'chat_completions'
    | 'responses' = 'chat_completions'

  /**
   * API Key 的加密密文。
   * `select: false` 保证它不会随任何常规查询返回；只在真正发起模型请求时解密使用。
   */
  @Column({ type: 'text', select: false }) encryptedKey!: string

  /** 该连接下允许选择的模型名数组，用于前端下拉与后端校验，避免填错模型名。 */
  @Column({ type: 'jsonb' }) models!: string[]

  /**
   * 是否可用于新请求。
   * 停用后不再出现在可选列表，但历史运行记录仍然引用它，因此不删除行。
   */
  @Column({ type: 'boolean', default: true }) enabled = true

  /**
   * 输出长度上限参数用哪个名字。
   * 不同供应商分别认 max_tokens 和 max_completion_tokens，混用会被直接拒绝。
   */
  @Column({ type: 'text', default: 'max_tokens' }) tokenParameter:
    | 'max_tokens'
    | 'max_completion_tokens' = 'max_tokens'

  /** 是否在请求里关闭推理/思考输出，避免思考过程混进最终回答。 */
  @Column({ type: 'boolean', default: true }) disableThinking = true

  /** 创建时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  /** 最后修改时间，改动配置后用于提示其他标签页刷新。 */
  @UpdateDateColumn({ type: 'timestamp', precision: 3 }) updatedAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}
