import { useEffect, useState, useRef, type FormEvent } from 'react'
import { toast } from 'sonner'
import { request, ApiError } from '../../lib/api'
type Field = { name: string; type: 'text' | 'number' | 'boolean'; required: boolean }
type AppInfo = {
  name: string
  description: string
  releaseId: string
  version: number
  outputs: Field[]
  inputs: Field[]
}
export type Run = {
  conversationId?: string | null
  id: string
  releaseId: string
  status: string
  inputs: Record<string, unknown>
  output: Record<string, unknown> | null
  errorCode: string | null
  createdAt: string
}
export const labels: Record<string, string> = {
  queued: '排队中',
  running: '正在生成',
  succeeded: '已完成',
  failed: '执行失败',
  cancelled: '已取消',
}

export function usePublishedApp(workspaceId: string, appId: string) {
  const root = `/workspaces/${workspaceId}/apps/${appId}/published`
  const [app, setApp] = useState<AppInfo | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [history, setHistory] = useState<Run[]>([])
  const [selected, setSelected] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [pollRetry, setPollRetry] = useState(0)
  const submitting = useRef(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([request<AppInfo>(root), request<Run[]>(root + '/runs')])
      .then(([info, runs]) => {
        if (active) {
          setApp(info)
          setHistory(runs)
          setValues({})
          setSelected(runs[0] ?? null)
        }
      })
      .catch((e) => {
        if (active) {
          setApp(null)
          setError(
            e instanceof ApiError && e.status === 401
              ? '请先返回工作台登录，再打开此应用。'
              : e.message,
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [root, reload])
  useEffect(() => {
    if (!selected || !['queued', 'running'].includes(selected.status)) return
    let active = true
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const r = await request<Run>(root + '/runs/' + selected.id, { signal: controller.signal })
        if (!active) return
        setSelected(r)
        setHistory((rows) =>
          [r, ...rows.filter((x) => x.id !== r.id)]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 20),
        )
        if (['queued', 'running'].includes(r.status)) timer = setTimeout(poll, 1000)
        else if (r.status === 'succeeded') toast.success('应用运行完成，请查看结果')
        else if (r.status === 'cancelled') toast.success('已取消生成')
        else toast.error('应用运行未成功，请查看结果中的错误信息')
      } catch (e) {
        if (active)
          setError('运行状态更新失败，输入已保留；请点击刷新运行状态。' + (e as Error).message)
      }
    }
    timer = setTimeout(poll, 600)
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [root, selected?.id, selected?.status, pollRetry])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!app || submitting.current) return
    submitting.current = true
    const notification = toast.loading('正在提交运行…')
    setBusy(true)
    setError('')
    try {
      const inputs: Record<string, string | number | boolean> = {}
      for (const f of app.inputs) {
        const value = values[f.name]
        if (value === undefined || value === '') {
          if (f.required) throw Error('请填写 ' + f.name)
          continue
        }
        Object.defineProperty(inputs, f.name, {
          enumerable: true,
          value:
            f.type === 'number' ? Number(value) : f.type === 'boolean' ? value === 'true' : value,
        })
      }
      const run = await request<Run>(root + '/runs', {
        method: 'POST',
        body: JSON.stringify({ releaseId: app.releaseId, inputs }),
      })
      toast.success('任务已提交，正在等待执行结果', { id: notification })
      setSelected(run)
      setHistory((rows) => [run, ...rows].slice(0, 20))
    } catch (e) {
      toast.error((e as Error).message, { id: notification })
      setError(
        e instanceof ApiError && e.status === 412
          ? '发布版本已更新。请先保留当前输入，再点击重新加载应用。'
          : (e as Error).message,
      )
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  async function refreshRun() {
    if (!selected) return
    const notification = toast.loading('正在刷新运行状态…')
    try {
      setSelected(await request<Run>(root + '/runs/' + selected.id))
      setError('')
      setPollRetry((x) => x + 1)
      toast.success('运行状态已刷新', { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    }
  }

  return {
    app,
    values,
    setValues,
    history,
    setHistory,
    selected,
    setSelected,
    error,
    setError,
    loading,
    busy,
    setReload,
    submit,
    refreshRun,
  }
}
