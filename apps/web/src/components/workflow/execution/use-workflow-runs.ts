import { toast } from 'sonner'
import { useEffect, useRef, useState } from 'react'
import type { Definition } from '@zhiliu/workflow-schema'
import { request, readEventStream } from '../../../lib/api'
import type { Run } from './run-types'
export function useWorkflowRuns({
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
  } | null>(null)
  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>({})
  const [runs, setRuns] = useState<Run[]>([])
  const [selected, setSelected] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reconnect, setReconnect] = useState(0)
  const sequence = useRef(0)
  const terminal = useRef(false)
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
  const submitting = useRef(false)
  async function start() {
    if (!saved || !write || submitting.current) return
    submitting.current = true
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
      submitting.current = false
      setBusy(false)
    }
  }

  function selectRun(id: string) {
    sequence.current = 0
    setSelected(id)
  }
  return {
    root,
    models,
    inputs,
    setInputs,
    runs,
    selected,
    selectRun,
    run,
    setRun,
    error,
    setError,
    busy,
    setReconnect,
    fields,
    refresh,
    start,
  }
}
