import { KnowledgeStore } from '@zhiliu/knowledge'
import { workspaceGateway } from '@zhiliu/model-providers'
import { config } from '@zhiliu/config'
import { WorkflowRun, WorkflowNodeRun, WorkflowRunEvent, type DataSource } from '@zhiliu/database'
import {
  executeWorkflow,
  ExecutionError,
  type ModelGateway,
  type ExecutionEvent,
} from '@zhiliu/workflow-engine'
import type { Definition } from '@zhiliu/workflow-engine'
import { randomUUID } from 'node:crypto'
export class WorkflowRunner {
  readonly id = randomUUID()
  private controller: AbortController | undefined
  constructor(
    private db: DataSource,
    private model: ModelGateway,
    private knowledge = new KnowledgeStore(db, config()),
  ) {}
  stop() {
    this.controller?.abort()
  }
  async runOnce() {
    await this.db.query(
      `UPDATE "WorkflowRun" SET status='failed',"errorCode"='WORKER_LOST',"finishedAt"=NOW() WHERE status='running' AND "leaseExpiresAt" < NOW()`,
    )
    const rows = await this.db.query(
      `UPDATE "WorkflowRun" SET status='running',"workerId"=$1,"startedAt"=NOW(),"leaseExpiresAt"=NOW()+INTERVAL '5 minutes' WHERE id=(SELECT id FROM "WorkflowRun" WHERE status='queued' AND NOT "cancelRequested" ORDER BY "createdAt",id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id`,
      [this.id],
    )
    if (!rows[0]?.[0]?.id && !rows[0]?.id) return false
    // pg returns [rows, affected] for UPDATE RETURNING through TypeORM.
    const id: string = rows[0]?.[0]?.id ?? rows[0].id
    const run = await this.db.getRepository(WorkflowRun).findOneByOrFail({ id })
    const controller = new AbortController()
    this.controller = controller
    const deadline = setTimeout(() => controller.abort('RUN_TIMEOUT'), 180000)
    let checking = false
    const timer = setInterval(() => {
      if (checking) return
      checking = true
      void this.db
        .getRepository(WorkflowRun)
        .findOneBy({ id })
        .then((row) => {
          if (!row || row.cancelRequested || row.workerId !== this.id || row.status !== 'running')
            controller.abort()
        })
        .catch(() => controller.abort())
        .finally(() => {
          checking = false
        })
    }, 500)
    try {
      // 一条运行就是一轮对话。失败、取消的消息不进入下一轮上下文。
      const gateway = workspaceGateway(this.db, run.workspaceId, config(), this.model)
      const history = run.conversationId
        ? await this.db.getRepository(WorkflowRun).find({
            where: {
              workspaceId: run.workspaceId,
              appId: run.appId,
              createdById: run.createdById,
              source: 'published',
              conversationId: run.conversationId,
              releaseId: run.releaseId!,
              status: 'succeeded',
            },
            order: { createdAt: 'DESC' },
            take: 6,
            select: { inputs: true, output: true },
          })
        : []
      const previous = history
        .reverse()
        .map((h) => ({
          question: String(h.inputs.query).slice(0, 600),
          answer: String(h.output?.answer ?? '').slice(0, 1200),
        }))
      const output = await executeWorkflow(
        run.definition as Definition,
        run.inputs,
        previous.length
          ? {
              generate: (request) =>
                gateway.generate({
                  ...request,
                  userPrompt:
                    '以下历史仅供理解追问，不作为事实依据：\n' +
                    JSON.stringify(previous) +
                    '\n本轮请求：\n' +
                    request.userPrompt,
                }),
            }
          : gateway,
        controller.signal,
        (event) => this.record(id, event),
        (kb, query, topK, signal) =>
          this.knowledge.context(
            run.workspaceId,
            kb,
            previous.length && query.length < 32 ? previous.at(-1)!.question + ' ' + query : query,
            topK,
            signal,
          ),
      )
      await this.db.query(
        `UPDATE "WorkflowRun" SET status=CASE WHEN "cancelRequested" THEN 'cancelled' ELSE 'succeeded' END,output=CASE WHEN "cancelRequested" THEN NULL ELSE $3::jsonb END,"finishedAt"=NOW() WHERE id=$1 AND "workerId"=$2 AND status='running'`,
        [id, this.id, JSON.stringify(output)],
      )
    } catch (e) {
      const code =
        controller.signal.reason === 'RUN_TIMEOUT'
          ? 'RUN_TIMEOUT'
          : e instanceof ExecutionError
            ? e.code
            : 'EXECUTION_FAILED'
      await this.db.getRepository(WorkflowRun).update(
        { id, workerId: this.id, status: 'running' },
        {
          status: code === 'CANCELLED' ? 'cancelled' : 'failed',
          errorCode: code,
          finishedAt: new Date(),
        },
      )
    } finally {
      clearInterval(timer)
      clearTimeout(deadline)
      this.controller = undefined
    }
    return true
  }
  private async record(id: string, event: ExecutionEvent) {
    await this.db.transaction(async (tx) => {
      const run = await tx
        .getRepository(WorkflowRun)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } })
      if (!run || run.workerId !== this.id || run.status !== 'running')
        throw new ExecutionError('CANCELLED')
      run.lastSequence++
      await tx.save(run)
      const nodes = tx.getRepository(WorkflowNodeRun),
        previous = await nodes.findOneBy({ runId: id, nodeId: event.nodeId })
      await nodes.save(
        nodes.create({
          ...previous,
          runId: id,
          nodeId: event.nodeId,
          status: event.status === 'streaming' ? 'running' : event.status,
          ...(event.status === 'running'
            ? { startedAt: new Date() }
            : event.status === 'streaming'
              ? {}
              : { finishedAt: new Date() }),
          ...(event.output ? { output: event.output } : {}),
          ...(event.usage ? { usage: event.usage } : {}),
          errorCode: event.errorCode ?? null,
        }),
      )
      await tx.save(
        WorkflowRunEvent,
        tx.create(WorkflowRunEvent, {
          runId: id,
          sequence: run.lastSequence,
          payload: { ...event },
        }),
      )
    })
  }
}
