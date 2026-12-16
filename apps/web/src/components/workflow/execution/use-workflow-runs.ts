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
  isDraftSaved,
  canEdit,
}: {
  workspaceId: string
  appId: string
  definition: Definition
  revision: number
  isDraftSaved: boolean
  canEdit: boolean
}) {
  const runsUrl = `/workspaces/${workspaceId}/apps/${appId}/runs`
  const [models, setModels] = useState<{
    configured: boolean
    models: string[]
    connections?: { connectionName: string; model: string }[]
  } | null>(null)
  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>({})
  const [runs, setRuns] = useState<Run[]>([])
  const [selectedRunId, setSelectedRunId] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [isStartingRun, setIsStartingRun] = useState(false)
  const [reconnectCount, setReconnectCount] = useState(0)
  const eventSequenceRef = useRef(0)
  const hasTerminalEventRef = useRef(false)
  const fields = definition.nodes.find((n) => n.kind === 'start')?.config.inputs ?? []
  async function refreshRuns(shouldNotify = false) {
    try {
      const [history, configured] = await Promise.all([
        request<Run[]>(runsUrl),
        request<{
          configured: boolean
          models: string[]
          connections?: { connectionName: string; model: string }[]
        }>(`/workspaces/${workspaceId}/models`),
      ])
      setError('')
      setRuns(history)
      setModels(configured)
      if (shouldNotify) toast.success('运行记录已刷新')
    } catch (requestError) {
      setError((requestError as Error).message)
      toast.error((requestError as Error).message)
    }
  }
  useEffect(() => {
    void refreshRuns()
  }, [runsUrl, workspaceId])
  useEffect(() => {
    if (!selectedRunId) return
    const controller = new AbortController()
    hasTerminalEventRef.current = false
    setError('')
    async function listenForRunEvents() {
      try {
        const detail = await request<Run>(runsUrl + '/' + selectedRunId)
        if (controller.signal.aborted) return
        setRun(detail)
        if (!['queued', 'running'].includes(detail.status)) return
        await readEventStream(
          runsUrl + '/' + selectedRunId + '/events?after=' + eventSequenceRef.current,
          controller.signal,
          (eventType, eventPayload, eventId) => {
            if (eventId) eventSequenceRef.current = eventId
            if (eventType === 'auth_error') throw new Error('登录失效，请重新登录后刷新运行记录')
            if (eventType === 'error') throw new Error('事件连接中断，可重新连接查看结果')
            if (eventType === 'node') {
              setRun((previousRun) =>
                previousRun
                  ? {
                      ...previousRun,
                      status: 'running',
                      nodes: [
                        ...(previousRun.nodes ?? []).filter(
                          (n) => n.nodeId !== eventPayload.nodeId,
                        ),
                        eventPayload as unknown as NonNullable<Run['nodes']>[number],
                      ],
                    }
                  : previousRun,
              )
            }
            if (eventType === 'complete') {
              hasTerminalEventRef.current = true
              void request<Run>(runsUrl + '/' + selectedRunId)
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
                .catch((streamError) => {
                  if (!controller.signal.aborted) {
                    setError(streamError.message)
                    toast.error(streamError.message)
                  }
                })
              void refreshRuns()
            }
          },
        )
        if (!hasTerminalEventRef.current && !controller.signal.aborted)
          throw new Error('事件连接已关闭，请重新连接')
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError((requestError as Error).message)
          toast.error((requestError as Error).message)
        }
      }
    }
    void listenForRunEvents()
    return () => controller.abort()
  }, [runsUrl, selectedRunId, reconnectCount])
  const isSubmittingRef = useRef(false)
  async function startRun() {
    if (!isDraftSaved || !canEdit || isSubmittingRef.current) return
    isSubmittingRef.current = true
    setIsStartingRun(true)
    setError('')
    try {
      const result = await request<Run>(runsUrl, {
        method: 'POST',
        body: JSON.stringify({
          revision,
          inputs: Object.fromEntries(
            Object.entries(inputs).filter(([key]) => fields.some((f) => f.name === key)),
          ),
        }),
      })
      toast.success('运行任务已创建，正在等待执行')
      eventSequenceRef.current = 0
      setRun(result)
      setSelectedRunId(result.id)
      await refreshRuns()
    } catch (requestError) {
      setError((requestError as Error).message)
      toast.error((requestError as Error).message)
    } finally {
      isSubmittingRef.current = false
      setIsStartingRun(false)
    }
  }

  function selectRun(runId: string) {
    eventSequenceRef.current = 0
    setSelectedRunId(runId)
  }
  return {
    runsUrl,
    models,
    inputs,
    setInputs,
    runs,
    selectedRunId,
    selectRun,
    run,
    setRun,
    error,
    setError,
    isStartingRun,
    setReconnectCount,
    fields,
    refreshRuns,
    startRun,
  }
}
