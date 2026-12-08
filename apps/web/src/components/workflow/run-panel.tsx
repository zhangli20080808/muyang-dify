'use client'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { NativeSelect } from '../ui/native-select'
import { Badge } from '../ui/badge'
import { Play, RefreshCw, Radio, Square, CircleCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Definition } from '@zhiliu/workflow-schema'
import { request, readEventStream } from '../../lib/api'
type Run = {
  id: string
  revision: number
  source?: 'draft' | 'published' | 'api'
  status: string
  errorCode: string | null
  output: Record<string, unknown> | null
  nodes?: {
    nodeId: string
    status: string
    errorCode?: string
    output?: Record<string, unknown>
    usage?: Record<string, unknown>
  }[]
}
const names: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  succeeded: '成功',
  failed: '失败',
  cancelled: '已取消',
  skipped: '已跳过',
  streaming: '生成中',
}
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
  const root = `/workspaces/${workspaceId}/apps/${appId}/runs`
  const [models, setModels] = useState<{
      configured: boolean
      models: string[]
      connections?: { connectionName: string; model: string }[]
    } | null>(null),
    [inputs, setInputs] = useState<Record<string, string | number | boolean>>({}),
    [runs, setRuns] = useState<Run[]>([]),
    [selected, setSelected] = useState(''),
    [run, setRun] = useState<Run | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [reconnect, setReconnect] = useState(0)
  const sequence = useRef(0),
    terminal = useRef(false)
  const fields = definition.nodes.find((n) => n.kind === 'start')?.config.inputs ?? []
  async function refresh(notify = false) {
    try {
      const [history, configured] = await Promise.all([
        request<Run[]>(root),
        request<{
          configured: boolean
          models: string[]
          connections?: { connectionName: string; model: string }[]
        }>(`/workspaces/${workspaceId}/models`),
      ])
      setError('')
      setRuns(history)
      setModels(configured)
      if (notify) toast.success('运行记录已刷新')
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
    }
  }
  useEffect(() => {
    void refresh()
  }, [root, workspaceId])
  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    terminal.current = false
    setError('')
    async function listen() {
      try {
        const detail = await request<Run>(root + '/' + selected)
        if (controller.signal.aborted) return
        setRun(detail)
        if (!['queued', 'running'].includes(detail.status)) return
        await readEventStream(
          root + '/' + selected + '/events?after=' + sequence.current,
          controller.signal,
          (type, data, id) => {
            if (id) sequence.current = id
            if (type === 'auth_error') throw new Error('登录失效，请重新登录后刷新运行记录')
            if (type === 'error') throw new Error('事件连接中断，可重新连接查看结果')
            if (type === 'node') {
              setRun((old) =>
                old
                  ? {
                      ...old,
                      status: 'running',
                      nodes: [
                        ...(old.nodes ?? []).filter((n) => n.nodeId !== data.nodeId),
                        data as unknown as NonNullable<Run['nodes']>[number],
                      ],
                    }
                  : old,
              )
            }
            if (type === 'complete') {
              terminal.current = true
              void request<Run>(root + '/' + selected)
                .then((result) => {
                  if (controller.signal.aborted) return
                  setRun(result)
                  if (result.status === 'succeeded')
                    toast.success('工作流运行成功', { id: 'run-' + result.id })
                  else if (result.status === 'failed')
                    toast.error('工作流运行失败：' + (result.errorCode ?? '请查看运行详情'), {
                      id: 'run-' + result.id,
                    })
                  else if (result.status === 'cancelled')
                    toast.info('运行已取消', { id: 'run-' + result.id })
                })
                .catch((e) => {
                  if (!controller.signal.aborted) {
                    setError(e.message)
                    toast.error(e.message)
                  }
                })
              void refresh()
            }
          },
        )
        if (!terminal.current && !controller.signal.aborted)
          throw new Error('事件连接已关闭，请重新连接')
      } catch (e) {
        if (!controller.signal.aborted) {
          setError((e as Error).message)
          toast.error((e as Error).message)
        }
      }
    }
    void listen()
    return () => controller.abort()
  }, [root, selected, reconnect])
  async function start() {
    if (!saved || !write) return
    setBusy(true)
    setError('')
    try {
      const result = await request<Run>(root, {
        method: 'POST',
        body: JSON.stringify({
          revision,
          inputs: Object.fromEntries(
            Object.entries(inputs).filter(([key]) => fields.some((f) => f.name === key)),
          ),
        }),
      })
      toast.success('运行任务已创建，正在等待执行')
      sequence.current = 0
      setRun(result)
      setSelected(result.id)
      await refresh()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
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
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void start()
        }}
      >
        {fields.map((field) => (
          <label key={field.name}>
            {field.name}
            {field.required ? ' *' : ''}
            {field.type === 'boolean' ? (
              <NativeSelect
                value={String(inputs[field.name] ?? '')}
                required={field.required}
                onChange={(e) => setInputs({ ...inputs, [field.name]: e.target.value === 'true' })}
              >
                <option value="">请选择</option>
                <option value="true">true</option>
                <option value="false">false</option>
              </NativeSelect>
            ) : (
              <Input
                required={field.required}
                type={field.type === 'number' ? 'number' : 'text'}
                step={field.type === 'number' ? 'any' : undefined}
                maxLength={20000}
                value={String(inputs[field.name] ?? '')}
                onChange={(e) => {
                  const next = { ...inputs }
                  if (e.target.value === '') delete next[field.name]
                  else
                    next[field.name] =
                      field.type === 'number' ? Number(e.target.value) : e.target.value
                  setInputs(next)
                }}
              />
            )}
          </label>
        ))}
        <Button disabled={!write || !saved || busy || models?.configured !== true}>
          <Play size={14} />
          {busy ? '创建任务…' : '运行已保存流程'}
        </Button>
        {!saved && <small>请先完成保存，再创建运行快照。</small>}
      </form>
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
        <NativeSelect
          value={selected}
          onChange={(e) => {
            sequence.current = 0
            setSelected(e.target.value)
          }}
        >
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
      {run && (
        <div>
          <p>
            状态：{names[run.status] ?? run.status}
            {run.errorCode ? ' · ' + run.errorCode : ''}
          </p>
          {run.nodes?.map((n) => (
            <div className="run-node" key={n.nodeId}>
              <strong>{definition.nodes.find((x) => x.id === n.nodeId)?.label ?? n.nodeId}</strong>
              <Badge variant="secondary" className={`run-status run-status-${n.status}`}>
                {names[n.status] ?? n.status}
              </Badge>
              {n.errorCode && <p className="error">{n.errorCode}</p>}
              {n.output && <pre>{JSON.stringify(n.output, null, 2)}</pre>}
              {n.usage && <small>Token：{JSON.stringify(n.usage)}</small>}
            </div>
          ))}
          {run.output && (
            <>
              <h3 className="flex items-center gap-2">
                <CircleCheck size={15} className="text-emerald-600" />
                最终输出
              </h3>
              <pre>{JSON.stringify(run.output, null, 2)}</pre>
            </>
          )}
        </div>
      )}
    </section>
  )
}
