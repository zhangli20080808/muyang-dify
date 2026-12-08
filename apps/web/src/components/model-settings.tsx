'use client'
import { useEffect, useState, useRef, type FormEvent } from 'react'
import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'
import { request } from '../lib/api'
import { Brand } from './brand'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { NativeSelect } from './ui/native-select'
import { Badge } from './ui/badge'
type Connection = {
  id: string
  name: string
  baseUrl: string
  models: string[]
  enabled: boolean
  keyMask: string
  apiProtocol: 'chat_completions' | 'responses'
  tokenParameter: string
  disableThinking: boolean
}
export default function ModelSettings({ workspaceId }: { workspaceId: string }) {
  const root = `/workspaces/${workspaceId}/model-connections`
  const [rows, setRows] = useState<Connection[]>([]),
    [role, setRole] = useState('viewer'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState(''),
    [results, setResults] = useState<Record<string, { ok: boolean; text: string }>>({}),
    [loading, setLoading] = useState(true),
    [editing, setEditing] = useState<Connection | null>(null),
    [name, setName] = useState('DeepSeek'),
    [url, setUrl] = useState('https://api.deepseek.com'),
    [key, setKey] = useState(''),
    [models, setModels] = useState('deepseek-flash'),
    [protocol, setProtocol] = useState<'chat_completions' | 'responses'>('chat_completions'),
    [token, setToken] = useState('max_tokens'),
    [thinking, setThinking] = useState(true),
    [notice, setNotice] = useState(''),
    [testModels, setTestModels] = useState<Record<string, string>>({})
  const inFlight = useRef(false)
  function begin(operation: string, message: string) {
    if (inFlight.current) return null
    inFlight.current = true
    setBusy(true)
    setPending(operation)
    setError('')
    setNotice('')
    return toast.loading(message)
  }
  function finish() {
    inFlight.current = false
    setBusy(false)
    setPending('')
  }
  const write = ['owner', 'admin'].includes(role)
  async function load() {
    try {
      const [list, space] = await Promise.all([
        request<Connection[]>(root),
        request<{ role: string }>(`/workspaces/${workspaceId}`),
      ])
      setRows(list)
      setRole(space.role)
    } catch (e) {
      setError((e as Error).message)
      toast.error('模型列表加载失败：' + (e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [root])
  function edit(row: Connection | null) {
    setEditing(row)
    setKey('')
    setName(row?.name ?? 'DeepSeek')
    setUrl(row?.baseUrl ?? 'https://api.deepseek.com')
    setModels(row?.models.join('\n') ?? 'deepseek-flash')
    setProtocol(row?.apiProtocol ?? 'chat_completions')
    setToken(row?.tokenParameter ?? 'max_tokens')
    setThinking(row?.disableThinking ?? true)
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    const notification = begin('save', '正在保存模型连接…')
    if (notification === null) return
    try {
      await request(root + (editing ? '/' + editing.id : ''), {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name,
          baseUrl: url,
          models: models
            .split(/[\n,]/)
            .map((x) => x.trim())
            .filter(Boolean),
          apiProtocol: protocol,
          tokenParameter: token,
          disableThinking: thinking,
          ...(key ? { apiKey: key } : {}),
        }),
      })
      edit(null)
      setNotice('连接已保存')
      toast.success('连接已保存', { id: notification })
      await load()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  async function toggle(row: Connection) {
    const notification = begin(
      'toggle:' + row.id,
      `正在${row.enabled ? '停用' : '启用'}「${row.name}」…`,
    )
    if (notification === null) return
    try {
      await request(root + '/' + row.id, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !row.enabled }),
      })
      const message = `「${row.name}」已${row.enabled ? '停用' : '启用'}`
      setNotice(message)
      toast.success(message, { id: notification })
      await load()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  async function test(row: Connection) {
    const notification = begin('test:' + row.id, `正在测试「${row.name}」连接，请稍候…`)
    if (notification === null) return
    setResults((old) => {
      const next = { ...old }
      delete next[row.id]
      return next
    })
    try {
      const r = await request<{ ok: boolean; durationMs: number; errorCode?: string }>(
        root + '/' + row.id + '/test',
        { method: 'POST', body: JSON.stringify({ model: testModels[row.id] ?? row.models[0] }) },
      )
      const message = r.ok
        ? `「${row.name}」连接成功，用时 ${r.durationMs}ms`
        : `「${row.name}」连接失败：${r.errorCode === 'MODEL_QUOTA_EXCEEDED' ? 'OpenAI API 账户余额或配额不足，请检查 API 项目的账单与额度后重试。' : r.errorCode === 'MODEL_AUTHENTICATION_FAILED' ? '供应商拒绝了 API Key（401），请检查密钥是否正确、有效及与服务地址匹配。' : r.errorCode}`
      setResults((old) => ({ ...old, [row.id]: { ok: r.ok, text: message } }))
      if (r.ok) {
        setNotice(message)
        toast.success(message, { id: notification })
      } else {
        setError(message)
        toast.error(message, { id: notification })
      }
    } catch (e) {
      setResults((old) => ({ ...old, [row.id]: { ok: false, text: (e as Error).message } }))
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  return (
    <main className="doc-page">
      <Brand />
      <a className="mt-5 inline-block text-sm" href="/">
        ← 返回工作台
      </a>
      <h1>模型服务</h1>
      <p>连接 OpenAI 兼容模型服务。密钥仅加密保存在服务端，不会写入工作流或返回页面。</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">正在加载连接…</p>}
      <div className="my-6 grid gap-4 md:grid-cols-2">
        {rows.map((row) => (
          <Card key={row.id}>
            <CardContent className="space-y-3 p-5">
              <div className="flex justify-between">
                <strong>{row.name}</strong>
                <Badge variant="secondary">{row.enabled ? '已启用' : '已停用'}</Badge>
              </div>
              <p className="break-all text-xs">
                {row.baseUrl} · {row.apiProtocol === 'responses' ? 'Responses' : 'Chat Completions'}
              </p>
              <p className="text-xs">
                密钥：{row.keyMask} · 模型：{row.models.join('、')}
              </p>
              {write && (
                <>
                  <NativeSelect
                    aria-label={`${row.name} 测试模型`}
                    disabled={busy}
                    value={testModels[row.id] ?? row.models[0]}
                    onChange={(e) => setTestModels({ ...testModels, [row.id]: e.target.value })}
                  >
                    {row.models.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </NativeSelect>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        edit(row)
                        toast.info(`正在编辑「${row.name}」，请在下方表单修改`)
                        document
                          .getElementById('model-connection-form')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                    >
                      编辑
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || !row.enabled}
                      aria-busy={pending === 'test:' + row.id}
                      onClick={() => test(row)}
                    >
                      {pending === 'test:' + row.id ? (
                        <>
                          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                          测试中…
                        </>
                      ) : (
                        '测试连接'
                      )}
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => toggle(row)}>
                      {pending === 'toggle:' + row.id ? '处理中…' : row.enabled ? '停用' : '启用'}
                    </Button>
                  </div>
                  {pending === 'test:' + row.id && (
                    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                      正在调取模型接口，请稍候…
                    </p>
                  )}
                  {results[row.id] && (
                    <p
                      role={results[row.id].ok ? 'status' : 'alert'}
                      className={
                        results[row.id].ok
                          ? 'text-sm text-emerald-600 dark:text-emerald-400'
                          : 'error text-sm'
                      }
                    >
                      {results[row.id].text}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {!loading && !rows.length && <p>尚无网页管理的连接，已有服务端模型配置仍可使用。</p>}
      {write ? (
        <Card>
          <CardContent className="p-6">
            <h2>{editing ? '编辑连接' : '新增连接'}</h2>
            <form id="model-connection-form" onSubmit={save}>
              <fieldset disabled={busy} className="grid min-w-0 gap-5">
                {!editing && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setName('OpenAI Codex')
                      setUrl('https://api.openai.com/v1')
                      setProtocol('responses')
                      setModels('gpt-6.1-sol')
                      setThinking(false)
                      toast.info('已填入 OpenAI 预设，请填写密钥并保存')
                    }}
                  >
                    使用 OpenAI / Codex 预设
                  </Button>
                )}
                <label>
                  调用协议
                  <NativeSelect
                    value={protocol}
                    onChange={(e) => setProtocol(e.target.value as typeof protocol)}
                  >
                    <option value="chat_completions">Chat Completions</option>
                    <option value="responses">Responses（OpenAI / Codex）</option>
                  </NativeSelect>
                </label>
                <label>
                  连接名称
                  <Input
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  Base URL
                  <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <small>
                    仅支持服务端允许域名的 HTTPS 地址。默认允许 api.deepseek.com、api.openai.com。
                  </small>
                </label>
                <label>
                  {editing ? '替换密钥（留空保留原值）' : 'API Key'}
                  <Input
                    type="password"
                    required={!editing}
                    autoComplete="new-password"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                </label>
                <label>
                  模型标识（每行一个或逗号分隔）
                  <Textarea required value={models} onChange={(e) => setModels(e.target.value)} />
                </label>
                {protocol === 'chat_completions' && (
                  <>
                    <label>
                      输出 Token 参数
                      <NativeSelect
                        className="ml-3"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                      >
                        <option>max_tokens</option>
                        <option>max_completion_tokens</option>
                      </NativeSelect>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={thinking}
                        onChange={(e) => setThinking(e.target.checked)}
                      />
                      发送禁用思考参数（DeepSeek）
                    </label>
                  </>
                )}
                {protocol === 'responses' && (
                  <small>
                    使用 max_output_tokens；不发送 Temperature 或 DeepSeek Thinking
                    参数。模型可用性以真实连接测试为准。
                  </small>
                )}
                <small>
                  测试连接会发起一次真实模型请求，可能产生少量费用；不将返回文本保存为业务记录。
                </small>
                <div className="flex gap-3">
                  <Button disabled={busy} aria-busy={pending === 'save'}>
                    {pending === 'save' ? '保存中…' : '保存连接'}
                  </Button>
                  {editing && (
                    <Button type="button" variant="outline" onClick={() => edit(null)}>
                      取消编辑
                    </Button>
                  )}
                </div>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      ) : (
        <p>当前角色只可查看连接，管理需要 owner/admin 权限。</p>
      )}
    </main>
  )
}
