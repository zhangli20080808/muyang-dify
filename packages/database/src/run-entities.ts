import { randomUUID } from 'node:crypto'
import { Entity, PrimaryColumn, Column, CreateDateColumn, Index, BeforeInsert } from 'typeorm'

/**
 * 一次工作流运行的快照与状态。
 *
 * 调度模型是"数据库当队列"：worker 用 `FOR UPDATE SKIP LOCKED` 领取 `status='queued'` 的行，
 * 领到后写 `workerId` + `leaseExpiresAt` 形成租约，再靠续租维持所有权。
 * 租约过期说明 worker 已失联，运行会被标成 `WORKER_LOST`，不会永远卡在 running。
 */
@Entity({ name: 'WorkflowRun' })
@Index('WorkflowRun_app_created_idx', ['appId', 'createdAt'])
@Index('WorkflowRun_conversation_idx', ['conversationId', 'createdAt'])
export class WorkflowRun {
  /**
   * 对话应用的会话标识。
   * 只有对话类型应用（多轮问答）会写入，普通调试运行和 API 调用为 null；
   * 与 createdAt 组成索引，用于按时间倒序取某个会话的历史消息。
   */
  @Column({ type: 'text', nullable: true }) conversationId!: string | null

  /** 主键，插入前由 assignId 生成 UUID；同时也是运行事件流（SSE）的 runId。 */
  @PrimaryColumn({ type: 'text' }) id!: string

  /** 所属工作空间。所有列表与权限判断都按它隔离，跨空间不可见。 */
  @Column({ type: 'text' }) workspaceId!: string

  /** 发起运行的应用；与 createdAt 组成索引，支撑"最近运行"分页。 */
  @Column({ type: 'text' }) appId!: string

  /** 触发这次运行的用户。用于审计与"我的运行"过滤，API 调用时记录密钥的创建者。 */
  @Column({ type: 'text' }) createdById!: string

  /**
   * 本次运行使用的发布版本。
   * source 为 published / api 时写入；draft 调试运行为 null，因为跑的是未发布的草稿。
   */
  @Column({ type: 'text', nullable: true }) releaseId!: string | null

  /**
   * 通过公开 API 触发时记录的密钥 ID。
   * 用途是按密钥统计调用量，以及密钥吊销后仍能追溯到历史运行来源。
   */
  @Column({ type: 'text', nullable: true }) apiKeyId!: string | null

  /**
   * 运行来源：
   * - draft：编辑器内调试，跑的是当前草稿
   * - published：成员页面使用已发布版本
   * - api：外部系统用 API Key 调用
   */
  @Column({ type: 'text', default: 'draft' }) source!: 'draft' | 'published' | 'api'

  /**
   * 运行使用的流程版本号。
   * 草稿运行记录草稿 revision，发布运行记录发布记录 revision，
   * 目的是事后能回答"这次跑的是哪一版定义"。
   */
  @Column({ type: 'integer' }) revision!: number

  /**
   * 运行时冻结的流程定义快照。
   * 不从草稿实时读取，避免运行途中被编辑影响，也让历史运行可以原样复现。
   */
  @Column({ type: 'jsonb' }) definition!: Record<string, unknown>

  /** 本次运行的入参，形如 { 输入变量名: 用户填写的值 }，对应应用定义的 inputs 声明。 */
  @Column({ type: 'jsonb' }) inputs!: Record<string, unknown>

  /** 运行成功时的输出结果，对应应用定义的 outputs；失败或取消时为 null。 */
  @Column({ type: 'jsonb', nullable: true }) output!: Record<string, unknown> | null

  /**
   * 运行状态机：
   * queued（入队待领取）→ running（已被某 worker 领取）→ succeeded / failed / cancelled。
   * 只有 queued 能被领取，只有 running 能被续租、写入结果或标记取消。
   */
  @Column({ type: 'text', default: 'queued' }) status!: string

  /** 失败原因的错误码（如 WORKER_LOST），只放码不放堆栈，前端据此映射提示文案。 */
  @Column({ type: 'text', nullable: true }) errorCode!: string | null

  /**
   * 协作式取消标志。
   * 置位后 worker 不再调度新节点，等当前节点收尾再落成 cancelled；
   * 队列中的运行直接改 cancelled，不需要 worker 介入。
   */
  @Column({ type: 'boolean', default: false }) cancelRequested!: boolean

  /**
   * 已写入的最大事件序号。
   * 前端 SSE 断线重连时带上 Last-Event-ID，服务端从这里之后继续补发，保证事件不重不漏。
   */
  @Column({ type: 'integer', default: 0 }) lastSequence!: number

  /** 当前持有租约的 worker 实例 ID；写结果时用 (id, workerId) 校验，防止过期 worker 覆盖新结果。 */
  @Column({ type: 'text', nullable: true }) workerId!: string | null

  /** 租约到期时间。worker 定期续租；超时未续视为失联，运行按失败处理并可被接管。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) leaseExpiresAt!: Date | null

  /** 实际开始执行的时刻（领取租约时写入），用于计算排队耗时与执行耗时。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) startedAt!: Date | null

  /** 进入终态（succeeded / failed / cancelled）的时刻；为 null 表示仍在进行中。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) finishedAt!: Date | null

  /** 入队时间。队列按 (createdAt, id) 顺序领取，保证先到先执行且顺序稳定。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date

  @BeforeInsert() assignId() {
    this.id ||= randomUUID()
  }
}

/**
 * 单个节点在一次运行中的执行结果。
 * 主键为 (runId, nodeId)：同一节点在一次运行里只会有一行，重试是原地更新而不是追加。
 */
@Entity({ name: 'WorkflowNodeRun' })
export class WorkflowNodeRun {
  /** 所属运行 ID，与 nodeId 共同构成主键。 */
  @PrimaryColumn({ type: 'text' }) runId!: string

  /** 流程定义中的节点 ID，与 runId 共同构成主键；同一节点重试时覆盖同一行。 */
  @PrimaryColumn({ type: 'text' }) nodeId!: string

  /** 节点执行状态：running / succeeded / failed。节点级失败不必然中断整条流程，取决于编排策略。 */
  @Column({ type: 'text' }) status!: string

  /** 节点输出变量，供下游节点取值，也用于调试面板展示每个节点的中间结果。 */
  @Column({ type: 'jsonb', nullable: true }) output!: Record<string, unknown> | null

  /** 模型调用的计量信息（token 用量等）；非模型节点为 null。 */
  @Column({ type: 'jsonb', nullable: true }) usage!: Record<string, unknown> | null

  /** 节点失败的错误码，与 WorkflowRun.errorCode 同一套编码习惯。 */
  @Column({ type: 'text', nullable: true }) errorCode!: string | null

  /** 节点开始执行时刻。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) startedAt!: Date | null

  /** 节点结束时刻（成功或失败都会写入）。 */
  @Column({ type: 'timestamp', precision: 3, nullable: true }) finishedAt!: Date | null
}

/**
 * 运行事件的追加日志。
 * 只插入不修改，(runId, sequence) 即事件流的唯一位置：既是 SSE 增量推送的数据源，
 * 也是断线重放时的补偿来源。
 */
@Entity({ name: 'WorkflowRunEvent' })
export class WorkflowRunEvent {
  /** 所属运行 ID，与 sequence 共同构成主键。 */
  @PrimaryColumn({ type: 'text' }) runId!: string

  /** 运行内严格递增的事件序号。复合主键保证同一位置不会写入两次事件。 */
  @PrimaryColumn({ type: 'integer' }) sequence!: number

  /** 事件正文（type + data），前端按 type 分发到对应的渲染逻辑。 */
  @Column({ type: 'jsonb' }) payload!: Record<string, unknown>

  /** 事件写入时间，仅用于排障定位，不参与业务排序（排序用 sequence）。 */
  @CreateDateColumn({ type: 'timestamp', precision: 3 }) createdAt!: Date
}
