'use client'
import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { NativeSelect } from '../../ui/native-select'
import { Play, RefreshCw, Radio, Square } from 'lucide-react'
import type { Definition } from '@zhiliu/workflow-schema'
import { request } from '../../../lib/api'
import { WorkflowRunForm } from './workflow-run-form'
import { WorkflowRunResult } from './workflow-run-result'
import { useWorkflowRuns } from './use-workflow-runs'
import { runStatusLabels as names, type Run } from './run-types'
export default function RunPanel({
  workspaceId,
  appId,
  definition,
  revision,
  saved,
  write,
}: {
  workspaceId: string
  appId: string
  definition: Definition
  revision: number
  saved: boolean
  write: boolean
}) {
  const execution = useWorkflowRuns({ workspaceId, appId, definition, revision, saved, write })
  const {
    root,
    models,
    runs,
    selected,
    selectRun,
    run,
    setRun,
    error,
    setError,
    setReconnect,
    refresh,
  } = execution
  return (
    <section className="run-panel" aria-label="测试运行与调试记录">
      <div className="run-heading">
        <span className="run-heading-icon">
          <Play size={17} />
        </span>
        <div>
          <h2>测试运行</h2>
          <small>运行当前已保存的流程快照</small>
        </div>
      </div>
      <p className="run-description">支持开始、大模型、条件与结束节点。单次运行最多等待三分钟。</p>
      {models && !models.configured && (
        <p className="error">
          当前服务尚未读取到模型密钥。请检查 .env 和启动配置，重启 API 与 Worker 后点击“刷新记录”。
        </p>
      )}
      {models && (
        <small>
          允许的模型：
          {[
            ...models.models,
            ...(models.connections ?? []).map((c) => c.connectionName + ' · ' + c.model),
          ].join('、')}
          。在大模型节点选择对应模型。
        </small>
      )}
      <WorkflowRunForm execution={execution} write={write} saved={saved} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="run-actions">
        <Button variant="outline" size="sm" className="quiet" onClick={() => refresh(true)}>
          <RefreshCw size={13} />
          刷新记录
        </Button>
        {selected && (
          <Button
            variant="outline"
            size="sm"
            className="quiet"
            onClick={() => {
              toast.info('正在重新连接运行记录…')
              setReconnect((v) => v + 1)
            }}
          >
            <Radio size={13} />
            重新连接
          </Button>
        )}
        {run && ['queued', 'running'].includes(run.status) && write && (
          <Button
            variant="outline"
            size="sm"
            className="quiet"
            onClick={async () => {
              try {
                setRun(await request<Run>(root + '/' + run.id + '/cancel', { method: 'POST' }))
                toast.success('取消请求已处理，请以运行状态为准')
              } catch (e) {
                setError((e as Error).message)
                toast.error((e as Error).message)
              }
            }}
          >
            <Square size={13} />
            取消运行
          </Button>
        )}
      </div>
      <label>
        最近 20 次运行（每次执行一条，不是 API Key）
        <NativeSelect value={selected} onChange={(e) => selectRun(e.target.value)}>
          <option value="">选择记录</option>
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              {names[r.status] ?? r.status} ·{' '}
              {r.source === 'api' ? 'API 调用' : r.source === 'published' ? '成员使用' : '草稿调试'}{' '}
              · r{r.revision} · {r.id.slice(0, 8)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <WorkflowRunResult run={run} definition={definition} />
    </section>
  )
}
