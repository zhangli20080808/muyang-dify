import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@/lib/queries'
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
  const queryClient = useQueryClient()
  const historyQuery = useQuery({ ...queries.runs(runsUrl), staleTime: 0 })
  const modelsQuery = useQuery(queries.models(workspaceId))
  const models = modelsQuery.data
  const runs = historyQuery.data ?? []
  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>({})

  const [selectedRunId, setSelectedRunId] = useState('')
  // 先读快照再订阅 SSE。避免窗口重新聚焦时并发读取旧快照，覆盖已到达的节点事件。
  const detailQuery = useQuery({ ...queries.run(runsUrl, selectedRunId), enabled: false })
  const run = detailQuery.data ?? null
  const startMutation = useMutation({
    mutationFn: (body: string) => request<Run>(runsUrl, { method: 'POST', body }),
    onSuccess: (createdRun) => {
      queryClient.setQueryData(queries.run(runsUrl, createdRun.id).queryKey, createdRun)
      void queryClient.invalidateQueries({ queryKey: queries.runs(runsUrl).queryKey })
    },
  })
  const cancelMutation = useMutation({
    mutationFn: (runId: string) =>
      request<Run>(runsUrl + '/' + runId + '/cancel', { method: 'POST' }),
    onSuccess: async (cancelledRun) => {
      queryClient.setQueryData(queries.run(runsUrl, cancelledRun.id).queryKey, cancelledRun)
      await queryClient.invalidateQueries({ queryKey: queries.runs(runsUrl).queryKey })
    },
  })
  const [error, setError] = useState('')

  const [reconnectCount, setReconnectCount] = useState(0)
  const eventSequenceRef = useRef(0)
  const hasTerminalEventRef = useRef(false)
  const fields = definition.nodes.find((n) => n.kind === 'start')?.config.inputs ?? []
  async function refreshRuns(shouldNotify = false) {
    try {
      await Promise.all([
        historyQuery.refetch({ throwOnError: true }),
        shouldNotify && modelsQuery.refetch({ throwOnError: true }),
      ])
      setError('')
      if (shouldNotify) toast.success('运行记录已刷新')
    } catch (requestError) {
      setError((requestError as Error).message)
      toast.error((requestError as Error).message)
    }
  }

  useEffect(() => {
    if (!selectedRunId) return
    const controller = new AbortController()
    const runOptions = queries.run(runsUrl, selectedRunId)
    const fetchSnapshot = () => queryClient.fetchQuery({ ...runOptions, staleTime: 0 })
    hasTerminalEventRef.current = false
    setError('')
    async function listenForRunEvents() {
      try {
        const detail = await fetchSnapshot()
        if (controller.signal.aborted) return

        if (!['queued', 'running'].includes(detail.status)) return
        await readEventStream(
          runsUrl + '/' + selectedRunId + '/events?after=' + eventSequenceRef.current,
          controller.signal,
          (eventType, eventPayload, eventId) => {
            if (controller.signal.aborted) return
            if (eventId) eventSequenceRef.current = eventId
            if (eventType === 'auth_error') throw new Error('登录失效，请重新登录后刷新运行记录')
            if (eventType === 'error') throw new Error('事件连接中断，可重新连接查看结果')
            if (eventType === 'node') {
              queryClient.setQueryData(runOptions.queryKey, (previousRun) =>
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
              void fetchSnapshot()
                .then((result) => {
                  if (controller.signal.aborted) return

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
    return () => {
      controller.abort()
      void queryClient.cancelQueries({ queryKey: runOptions.queryKey })
    }
  }, [queryClient, runsUrl, selectedRunId, reconnectCount])
  const isSubmittingRef = useRef(false)
  async function startRun() {
    if (!isDraftSaved || !canEdit || isSubmittingRef.current) return
    isSubmittingRef.current = true

    setError('')
    try {
      const result = await startMutation.mutateAsync(
        JSON.stringify({
          revision,
          inputs: Object.fromEntries(
            Object.entries(inputs).filter(([key]) => fields.some((f) => f.name === key)),
          ),
        }),
      )
      toast.success('运行任务已创建，正在等待执行')
      eventSequenceRef.current = 0
      setSelectedRunId(result.id)
    } catch (requestError) {
      setError((requestError as Error).message)
      toast.error((requestError as Error).message)
    } finally {
      isSubmittingRef.current = false
    }
  }

  function selectRun(runId: string) {
    eventSequenceRef.current = 0
    setSelectedRunId(runId)
  }
  return {
    models,
    inputs,
    setInputs,
    runs,
    selectedRunId,
    selectRun,
    run,
    cancelRun: cancelMutation.mutateAsync,
    isCancelling: cancelMutation.isPending,
    error: error || historyQuery.error?.message || modelsQuery.error?.message || '',
    setError,
    isStartingRun: startMutation.isPending,
    setReconnectCount,
    fields,
    refreshRuns,
    startRun,
  }
}
