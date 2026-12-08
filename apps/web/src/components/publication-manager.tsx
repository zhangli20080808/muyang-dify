'use client'
import { useEffect, useState, useRef } from 'react'
import { toast } from 'sonner'
import { request } from '../lib/api'
import ApiCommandGuide from './api-command-guide'
import { Brand } from './brand'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { NativeSelect } from './ui/native-select'
import { Card, CardContent } from './ui/card'
import { Badge } from './ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/tabs'
type Release = { id: string; version: number; sourceRevision: number; createdAt: string }
type Key = {
  id: string
  name: string
  prefix: string
  releaseId: string
  expiresAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  rateLimitPerMinute: number
}
export default function PublicationManager({
  workspaceId,
  appId,
}: {
  workspaceId: string
  appId: string
}) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`,
    base = `/w/${workspaceId}/apps/${appId}`
  const [name, setName] = useState(''),
    [revision, setRevision] = useState(0),
    [role, setRole] = useState('viewer'),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [releases, setReleases] = useState<Release[]>([]),
    [current, setCurrent] = useState<string | null>(null),
    [keys, setKeys] = useState<Key[]>([])
  const [keyName, setKeyName] = useState('业务系统'),
    [releaseId, setReleaseId] = useState(''),
    [days, setDays] = useState(90),
    [rate, setRate] = useState(20),
    [secret, setSecret] = useState(''),
    [secretId, setSecretId] = useState('')
  const inFlight = useRef(false)
  const admin = ['owner', 'admin'].includes(role)
  async function load(notify = false) {
    const notification = notify ? toast.loading('正在刷新发布状态…') : undefined
    try {
      const [app, space, draft, list] = await Promise.all([
        request<{ name: string }>(root),
        request<{ role: string }>(`/workspaces/${workspaceId}`),
        request<{ revision: number }>(root + '/workflow/draft'),
        request<{ publishedReleaseId: string | null; releases: Release[] }>(root + '/releases'),
      ])
      setName(app.name)
      setRole(space.role)
      setRevision(draft.revision)
      setReleases(list.releases)
      setCurrent(list.publishedReleaseId)
      setReleaseId((old) => old || list.publishedReleaseId || '')
      if (['owner', 'admin'].includes(space.role)) setKeys(await request<Key[]>(root + '/api-keys'))
      if (notify) toast.success('发布状态已刷新', { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error('发布状态加载失败：' + (e as Error).message, { id: notification })
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [root])
  async function action(fn: () => Promise<unknown>, message: string) {
    if (inFlight.current) return
    inFlight.current = true
    const notification = toast.loading('正在处理，请稍候…')
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice(message)
      toast.success(message, { id: notification })
      await load()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const active = releases.find((r) => r.id === current)
  return (
    <main className="doc-page max-w-5xl">
      <Brand />
      <nav className="my-5 flex flex-wrap gap-5 text-sm">
        <a href="/">← 工作台</a>
        <a href={base + '/workflow'}>工作流编辑器</a>
        <a href={base + '/use'}>使用应用 ↗</a>
        <a href="/development/phase-5">第五期开发记录</a>
      </nav>
      <h1>{name || '应用'} · 发布与 API</h1>
      <p>
        发布已保存的流程供空间成员使用。草稿修改不会改变已发布版本；模型连接凭据仍由服务端管理。
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {busy && (
        <p role="status" aria-live="polite">
          正在处理，请勿重复提交…
        </p>
      )}
      {loading ? (
        <p role="status">正在加载…</p>
      ) : (
        <>
          <Card className="my-6">
            <CardContent className="space-y-4 p-6">
              <Badge variant="secondary">{active ? `已发布 v${active.version}` : '未发布'}</Badge>
              <p>服务端已保存草稿：r{revision}。发布前请先在编辑器保存并确认输入输出。</p>
              {admin ? (
                <div className="flex flex-wrap gap-3">
                  <Button
                    disabled={busy || !revision}
                    onClick={() => {
                      if (window.confirm(`将服务端已保存的草稿 r${revision} 发布？`))
                        void action(
                          () =>
                            request(root + '/releases', {
                              method: 'POST',
                              body: JSON.stringify({ revision }),
                            }),
                          '发布成功',
                        )
                    }}
                  >
                    发布已保存草稿 r{revision}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy || !current}
                    onClick={() => {
                      if (
                        window.confirm(
                          '停止成员页面和所有 API Key 的新调用？已接受任务仍会继续执行。',
                        )
                      )
                        void action(
                          () => request(root + '/published', { method: 'DELETE' }),
                          '应用已停止使用',
                        )
                    }}
                  >
                    停止发布
                  </Button>
                </div>
              ) : (
                <p>当前角色可以查看和使用应用；发布和密钥管理需要 owner/admin 权限。</p>
              )}
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setError('')
                  void load(true)
                }}
              >
                刷新发布状态
              </Button>
            </CardContent>
          </Card>
          <Tabs defaultValue="versions">
            <TabsList>
              <TabsTrigger value="versions">发布版本</TabsTrigger>
              <TabsTrigger value="keys">API Key 与调用</TabsTrigger>
            </TabsList>
            <TabsContent value="versions" className="space-y-3">
              {!releases.length && <p>尚无发布版本。请先配置可执行流程，再发布。</p>}
              {releases.map((r) => (
                <Card key={r.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <strong>
                        v{r.version} {r.id === current ? '· 当前使用' : ''}
                      </strong>
                      <p className="text-sm text-muted-foreground">
                        来源 r{r.sourceRevision} · {new Date(r.createdAt).toLocaleString()}
                      </p>
                      <code className="break-all text-xs">{r.id}</code>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <small>显示最近 50 个版本。历史快照不提供编辑；重新发布生成新版本。</small>
            </TabsContent>
            <TabsContent value="keys" className="space-y-5">
              <p>
                API Key
                固定绑定一个发布版本。后续发布不会悄悄切换业务系统使用的流程；停止发布或归档会阻止调用。
              </p>
              {admin && (
                <Card>
                  <CardContent className="space-y-4 p-6">
                    <h2>签发应用密钥</h2>
                    <form
                      className="grid gap-4 sm:grid-cols-2"
                      onSubmit={(e) => {
                        e.preventDefault()
                        setSecret('')
                        void action(async () => {
                          const r = await request<{ id: string; apiKey: string }>(
                            root + '/api-keys',
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                name: keyName,
                                releaseId,
                                expiresInDays: days,
                                rateLimitPerMinute: rate,
                              }),
                            },
                          )
                          setSecret(r.apiKey)
                          setSecretId(r.id)
                        }, '密钥已签发，请立即保存；页面仅显示一次')
                      }}
                    >
                      <label>
                        名称
                        <Input
                          required
                          maxLength={60}
                          value={keyName}
                          onChange={(e) => setKeyName(e.target.value)}
                        />
                      </label>
                      <label>
                        固定发布版本
                        <NativeSelect
                          required
                          value={releaseId}
                          onChange={(e) => setReleaseId(e.target.value)}
                        >
                          <option value="">选择版本</option>
                          {releases.map((r) => (
                            <option key={r.id} value={r.id}>
                              v{r.version} · r{r.sourceRevision}
                            </option>
                          ))}
                        </NativeSelect>
                      </label>
                      <label>
                        有效天数
                        <Input
                          type="number"
                          min={1}
                          max={365}
                          required
                          value={days}
                          onChange={(e) => setDays(Number(e.target.value))}
                        />
                      </label>
                      <label>
                        每分钟创建运行上限
                        <Input
                          type="number"
                          min={1}
                          max={60}
                          required
                          value={rate}
                          onChange={(e) => setRate(Number(e.target.value))}
                        />
                      </label>
                      <Button disabled={busy || !current || !releaseId}>签发 API Key</Button>
                    </form>
                  </CardContent>
                </Card>
              )}
              {secret && (
                <Card>
                  <CardContent className="space-y-3 p-5">
                    <p role="status">
                      请私下保存。刷新或隐藏后无法再次查看；不要将它填写到工作流节点中。
                    </p>
                    <pre
                      aria-label="新签发的完整 API Key"
                      className="whitespace-pre-wrap break-all rounded-lg border bg-muted p-4 font-mono text-sm select-all"
                    >
                      {secret}
                    </pre>
                    <Button
                      variant="outline"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(secret)
                          .then(() => {
                            setNotice('密钥已复制')
                            toast.success('密钥已复制')
                          })
                          .catch(() => {
                            setError('无法复制，请从输入框手动保存')
                            toast.error('无法复制，请从输入框手动保存')
                          })
                      }
                    >
                      复制密钥
                    </Button>
                    <Button variant="ghost" onClick={() => setSecret('')}>
                      已保存，隐藏密钥
                    </Button>
                  </CardContent>
                </Card>
              )}
              {admin &&
                keys.map((k) => (
                  <Card key={k.id}>
                    <CardContent className="space-y-2 p-5">
                      <strong>{k.name}</strong>
                      <p className="break-all text-sm">
                        {secret && secretId === k.id ? (
                          <span className="block select-all font-mono">{secret}</span>
                        ) : (
                          <span className="block">
                            密钥前缀：{k.prefix}（完整值仅签发时显示，刷新后无法恢复）
                          </span>
                        )}
                        绑定版本：v
                        {releases.find((r) => r.id === k.releaseId)?.version ?? '历史版本'} ·{' '}
                        {k.rateLimitPerMinute}/分钟
                      </p>
                      <p className="text-sm">
                        {k.revokedAt
                          ? '已撤销'
                          : new Date(k.expiresAt) <= new Date()
                            ? '已过期'
                            : '有效'}{' '}
                        · 到期 {new Date(k.expiresAt).toLocaleString()} · 最近创建运行{' '}
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : '尚无'}
                      </p>
                      <Button
                        variant="outline"
                        disabled={busy || !!k.revokedAt}
                        onClick={() => {
                          if (window.confirm(`撤销「${k.name}」？此操作不能恢复。`))
                            void action(
                              () => request(root + '/api-keys/' + k.id, { method: 'DELETE' }),
                              '密钥已撤销',
                            )
                        }}
                      >
                        撤销
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              {!admin && <p>当前角色无法查看、签发或撤销应用密钥。</p>}
              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2>版本、密钥和运行记录是什么关系？</h2>
                  <p>打开“发布与 API”只进入管理页面，不会自动发布、生成 Key 或执行流程。</p>
                  <p>
                    保存草稿得到 r56 这样的修订号；发布后得到 v1
                    这样的固定流程快照。一份发布版本可以签发多把 Key，例如分别交给系统 A 和系统
                    B，方便单独限流和撤销。
                  </p>
                  <p>
                    只有点击“签发 API Key”才会生成一个新的随机密钥。它不是某次执行的编号；同一把有效
                    Key 可以重复调用，通常给一个业务系统签发一次即可。
                  </p>
                  <p>
                    每次调用创建接口才会生成一条新运行记录和独立
                    runId。不同输入可能得到不同结果；即使输入一样，模型生成也可能不同。换 Key
                    本身不会改变流程内容，真正决定流程的是 Key 绑定的发布版本。
                  </p>
                  <p>
                    例如：草稿 r56 → 发布 v1 → 给系统 A 签发 Key A → 用 Key A 调用三次 → 得到三个
                    runId。后来发布 v2，Key A 仍使用 v1；要调用 v2，需要明确签发绑定 v2 的密钥。
                  </p>
                </CardContent>
              </Card>
              <h2>业务调用方式</h2>
              <p>
                使用应用 API Key，不使用登录 JWT。先创建异步任务，再查询结果；两步均需 Bearer 密钥。
              </p>
              <ApiCommandGuide appId={appId} />
              <small>
                示例 query 请按开始节点字段修改。每个应用最多 5
                个排队或执行中的任务；失败请求不自动重试，避免重复计费。密钥列表显示最近 100 条。
              </small>
              <a className="block text-sm" href="/openapi/phase-05.json">
                第五期 Apifox / OpenAPI 增量
              </a>
            </TabsContent>
          </Tabs>
        </>
      )}
    </main>
  )
}
