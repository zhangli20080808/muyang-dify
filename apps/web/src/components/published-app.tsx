'use client'
import { useEffect, useState, useRef, type FormEvent } from 'react'
import { toast } from 'sonner'
import { request, ApiError } from '../lib/api'
import { Brand } from './brand'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { NativeSelect } from './ui/native-select'
import { Card, CardContent } from './ui/card'
type Field = { name: string; type: 'text' | 'number' | 'boolean'; required: boolean }
type AppInfo = {
  name: string
  description: string
  releaseId: string
  version: number
  inputs: Field[]
}
type Run = {
  id: string
  releaseId: string
  status: string
  inputs: Record<string, unknown>
  output: Record<string, unknown> | null
  errorCode: string | null
  createdAt: string
}
const labels: Record<string, string> = {
  queued: '排队中',
  running: '正在生成',
  succeeded: '已完成',
  failed: '执行失败',
  cancelled: '已取消',
}
export default function PublishedApp({
  workspaceId,
  appId,
}: {
  workspaceId: string
  appId: string
}) {
  const root = `/workspaces/${workspaceId}/apps/${appId}/published`
  const [app, setApp] = useState<AppInfo | null>(null),
    [values, setValues] = useState<Record<string, string>>({}),
    [history, setHistory] = useState<Run[]>([]),
    [selected, setSelected] = useState<Run | null>(null)
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0),
    [pollRetry, setPollRetry] = useState(0)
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
  return (
    <main className="doc-page max-w-5xl">
      <Brand />
      <nav className="my-5 flex flex-wrap gap-5 text-sm">
        <a href="/">← 工作台 / 登录</a>
        <a href={`/w/${workspaceId}/apps/${appId}/publish`}>发布与 API</a>
      </nav>
      <h1>{app?.name ?? '使用应用'}</h1>
      {app && (
        <p>
          {app.description} · v{app.version} · 仅工作空间成员可用
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading && <p role="status">正在加载应用…</p>}
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => {
          if (
            !Object.keys(values).length ||
            window.confirm('重新加载应用会清空当前输入，是否已保存？')
          )
            setReload((x) => x + 1)
        }}
      >
        重新加载应用
      </Button>
      <div className="my-6 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-5 p-6">
            <h2>填写输入</h2>
            {app && (
              <form onSubmit={submit} className="grid gap-5">
                {app.inputs.map((f) => (
                  <label key={f.name}>
                    {f.name}
                    {f.required ? ' *' : '（选填）'}
                    {f.type === 'boolean' ? (
                      <NativeSelect
                        aria-label={f.name}
                        required={f.required}
                        value={values[f.name] ?? ''}
                        onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                      >
                        <option value="">请选择</option>
                        <option value="true">是 / true</option>
                        <option value="false">否 / false</option>
                      </NativeSelect>
                    ) : f.type === 'number' ? (
                      <Input
                        aria-label={f.name}
                        type="number"
                        step="any"
                        required={f.required}
                        value={values[f.name] ?? ''}
                        onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                      />
                    ) : (
                      <Textarea
                        aria-label={f.name}
                        required={f.required}
                        maxLength={20000}
                        value={values[f.name] ?? ''}
                        onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                      />
                    )}
                  </label>
                ))}
                <Button disabled={busy}>{busy ? '正在提交…' : '提交运行'}</Button>
                <small>会调用服务端配置的真实模型。页面不会自动重复提交请求。</small>
              </form>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 p-6">
            <h2>运行结果</h2>
            {selected ? (
              <>
                <p role="status">{labels[selected.status] ?? selected.status}</p>
                <code className="break-all text-xs">{selected.id}</code>
                {selected.output && (
                  <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 text-sm">
                    {Object.entries(selected.output)
                      .map(
                        ([name, value]) =>
                          `${name}\n${typeof value === 'string' ? value : JSON.stringify(value)}`,
                      )
                      .join('\n\n')}
                  </pre>
                )}
                {selected.errorCode && (
                  <p role="alert" className="error">
                    {selected.errorCode === 'MODEL_QUOTA_EXCEEDED'
                      ? '模型服务额度不足，请联系空间管理员。'
                      : selected.errorCode}
                  </p>
                )}
                <Button variant="outline" onClick={() => void refreshRun()}>
                  刷新运行状态
                </Button>
              </>
            ) : (
              <p>提交后可在这里查看结果。</p>
            )}
          </CardContent>
        </Card>
      </div>
      <h2>我的最近运行</h2>
      {!history.length && <p>暂无使用记录。</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {history.map((r) => (
          <Button
            key={r.id}
            variant="outline"
            className="h-auto justify-start whitespace-normal p-4 text-left"
            onClick={() => {
              setSelected(r)
              setError('')
            }}
          >
            {new Date(r.createdAt).toLocaleString()} · {labels[r.status] ?? r.status} ·{' '}
            {r.id.slice(0, 8)}
          </Button>
        ))}
      </div>
    </main>
  )
}
