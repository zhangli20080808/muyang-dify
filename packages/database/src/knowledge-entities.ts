import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm'

/**
 * 知识库：一组文档 + 一套向量化配置。
 * 向量模型和维度在建库时固定，之后所有文档都按它切片与向量化，
 * 换模型等于重建索引，所以这两列不做就地修改。
 */
@Entity({ name: 'KnowledgeBase' })
export class KnowledgeBase {
  /** 主键，由调用方生成 UUID 后写入。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属工作空间，权限隔离与列表过滤的依据。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 知识库名称，展示用，可重名。 */
  @Column({ type: 'text' }) name!: string

  /** 向量化供应商标识：openai（远程）/ ollama（本地），决定走哪套 embedding 客户端。 */
  @Column({ type: 'text', default: 'openai' }) provider!: 'openai' | 'ollama'

  /**
   * 复用的模型连接 ID（ModelConnection）。
   * 为 null 表示使用内置或环境变量里的默认凭据，适用于 ollama 这类本地无密钥的场景。
   */
  @Column({ type: 'text', nullable: true }) connectionId!: string | null

  /** 向量模型名（如 text-embedding-3-small）。换它必须整库重建，否则新旧向量不可比。 */
  @Column({ type: 'text' }) model!: string

  /** 向量维度。写入时校验 embedding 返回长度，不一致会直接报错而不是静默存坏数据。 */
  @Column({ type: 'integer' }) dimensions!: number

  /** 创建时间。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}

/**
 * 知识库文档。
 *
 * 索引构建按"代际（generation）"组织：每次重建生成新的 generation，
 * 切片写完后再把 activeGeneration 原子切过去。这样重建期间旧索引仍可查询，
 * 不会出现"检索到一半没有数据"的窗口。
 */
@Entity({ name: 'KnowledgeDocument' })
export class KnowledgeDocument {
  /** 主键，由调用方生成 UUID 后写入。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属知识库。 */
  @Column({ type: 'text' }) knowledgeBaseId!: string

  /** 文档名，展示与搜索用。 */
  @Column({ type: 'text' }) name!: string

  /**
   * 原文正文。
   * `select: false` 让它不随列表查询返回——列表只关心元信息，正文可能很大，
   * 需要时用专门接口单独取，避免把整页文档内容塞进一个响应。
   */
  @Column({ type: 'text', select: false }) source!: string

  /** 正文的内容指纹。重新上传时比对它，内容没变就跳过重建索引，省一次全量向量化。 */
  @Column({ type: 'text' }) checksum!: string

  /**
   * 索引状态：
   * queued（已入队待处理）/ ready（可检索）/ failed（处理失败）/ deleted（已软删除）。
   * 只有 ready 且 activeGeneration 非空的文档会命中检索。
   */
  @Column({ type: 'text' }) status!: string

  /**
   * 当前对外生效的索引代际。
   * 检索、切片分页都只读这一代的 chunk；为 null 表示还没有可用索引（首次处理中或处理失败）。
   */
  @Column({ type: 'text', nullable: true }) activeGeneration!: string | null

  /** 正在构建中的索引代际。构建完成后由它切换到 activeGeneration，成功后清空。 */
  @Column({ type: 'text', nullable: true }) processingGeneration!: string | null

  /**
   * 处理任务的租约到期时间。
   * worker 崩溃后租约过期，任务可被重新领取，避免文档永久卡在 queued 无人处理。
   */
  @Column({ type: 'timestamp', nullable: true }) leaseExpiresAt!: Date | null

  /** 处理失败的错误码，前端据此提示是解析失败、向量化失败还是配额问题。 */
  @Column({ type: 'text', nullable: true }) errorCode!: string | null

  /** 软删除时间。非空后从列表与检索中隐藏，切片数据留给后续清理任务回收。 */
  @Column({ type: 'timestamp', nullable: true }) deletedAt!: Date | null

  /** 上传时间。列表按它排序。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}

/**
 * 文档切片（检索的最小单位）。
 * 主键由文档、代际和序号共同定位；(documentId, generation) 决定它属于哪一批索引。
 */
@Entity({ name: 'KnowledgeChunk' })
export class KnowledgeChunk {
  /** 主键，由处理任务生成。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属文档。查询时必须同时限定 generation，否则会把历史批次的切片混进来。 */
  @Column({ type: 'text' }) documentId!: string

  /** 所属索引代际，与文档的 activeGeneration 比对来决定是否生效。 */
  @Column({ type: 'text' }) generation!: string

  /**
   * 文档内的顺序号，从 0 开始。
   * 既是检索结果的排序依据，也是分页游标的组成部分（游标形如 `generation:ordinal`）。
   */
  @Column({ type: 'integer' }) ordinal!: number

  /** 切片正文，即送入向量模型并被检索命中的那段文本。 */
  @Column({ type: 'text' }) content!: string

  /** 切片在原文中的起始行号（从 1 开始），用于把命中结果回链到原文位置。 */
  @Column({ type: 'integer' }) startLine!: number

  /** 切片在原文中的结束行号，与 startLine 一起圈出引用范围。 */
  @Column({ type: 'integer' }) endLine!: number
}
