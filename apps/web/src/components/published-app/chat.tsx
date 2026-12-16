import { Textarea } from '@/components/ui/textarea'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, MessagesSquare, Plus, Square } from 'lucide-react'
import { toast } from 'sonner'
import { request, readEventStream } from '../../lib/api'
import { Button } from '../ui/button'
import { Brand } from '../brand'
import { labels, type Run, type usePublishedApp } from './use-published-app'
function sources(value: unknown): string[] {
  if (typeof value !== 'string') return []
  try {
    const rows = JSON.parse(value)
    if (!Array.isArray(rows)) return []
    return rows
      .map((row, i) =>
        row &&
        typeof row.documentName === 'string' &&
        Number.isInteger(row.startLine) &&
        Number.isInteger(row.endLine)
          ? '[' +
            (i + 1) +
            '] ' +
            row.documentName +
            ' · 第 ' +
            row.startLine +
            '–' +
            row.endLine +
            ' 行'
          : '',
      )
      .filter(Boolean)
  } catch {
    return []
  }
}
export function Chat({
  root,
  execution,
  form,
}: {
  root: string
  execution: ReturnType<typeof usePublishedApp>
  form: () => void
}) {
  const { history, selected, setSelected, setHistory, app, error, setError } = execution
  const recent = history.filter((r) => r.conversationId && r.releaseId === app?.releaseId)
  const [id, choose] = useState(recent[0]?.conversationId ?? '')
  const [rows, setRows] = useState<Run[]>([]),
    [text, setText] = useState(''),
    [partial, setPartial] = useState('')
  const [pending, setPending] = useState(''),
    [stopping, setStopping] = useState(false)
  const created = useRef('')
  const end = useRef<HTMLDivElement>(null)
  const url = root + '/published/runs'
  const last = selected && id && selected.conversationId === id ? selected : null
  const running = last && ['queued', 'running'].includes(last.status) ? last.id : ''
  const locked = !!pending || !!running
  const messages = last ? [...rows.filter((r) => r.id !== last.id), last] : rows
  // 切换会话时只接受本次请求，避免迟到的旧响应覆盖当前对话。
  useEffect(() => {
    if (id && created.current === id) {
      created.current = ''
      return
    }
    setRows([])
    setError('')
    setSelected(null)
    if (!id) return
    let active = true
    setPending('正在加载对话…')
    request<Run[]>(url + '?conversationId=' + encodeURIComponent(id))
      .then((list) => {
        if (!active) return
        setSelected(list[0] ?? null)
        setRows(list.reverse())
      })
      .catch(() => {
        if (active) {
          setError('对话加载失败，请刷新后重试')
          toast.error('对话加载失败')
        }
      })
      .finally(() => {
        if (active) setPending('')
      })
    return () => {
      active = false
    }
  }, [id, url, setError, setSelected])
  useEffect(() => {
    setPartial('')
    setStopping(false)
    if (!running) return
    const controller = new AbortController()
    // 流式事件给出累计文本。事件流断开时，原有轮询仍会拿到最终结果。
    readEventStream(root + '/runs/' + running + '/events', controller.signal, (type, data) => {
      const output = data.output as { content?: unknown } | undefined
      if (type === 'node' && data.status === 'streaming' && typeof output?.content === 'string')
        setPartial(output.content)
    }).catch(() => {})
    return () => controller.abort()
  }, [running, root])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length, partial, last?.status])
  async function send(e: FormEvent) {
    e.preventDefault()
    if (locked || !text.trim() || !app) return
    setPending('提交中…')
    setError('')
    try {
      const conversationId = id || crypto.randomUUID()
      const run = await request<Run>(url, {
        method: 'POST',
        body: JSON.stringify({
          releaseId: app.releaseId,
          inputs: { query: text.trim() },
          conversationId,
        }),
      })
      if (!id) created.current = conversationId
      setRows(messages)
      setText('')
      choose(conversationId)
      setSelected(run)
      setHistory((old) => [run, ...old].slice(0, 20))
      toast.success('已提交，等待生成')
    } catch (e) {
      setError((e as Error).message)
      toast.error('提交失败，已保留问题')
    } finally {
      setPending('')
    }
  }
  async function stop() {
    if (!running || stopping) return
    setStopping(true)
    try {
      await request(root + '/runs/' + running + '/cancel', { method: 'POST' })
      toast.success('已请求停止生成')
    } catch {
      setStopping(false)
      setError('停止失败，请重试')
      toast.error('停止失败')
    }
  }
  return (
    <main className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] bg-card md:grid-cols-[250px_minmax(0,1fr)] md:grid-rows-1">
      <aside className="flex min-h-0 flex-col gap-4 overflow-auto border-r bg-background p-4 md:p-6">
        <Brand />
        <Button
          disabled={locked}
          onClick={() => {
            choose('')
            setText('')
            setError('')
          }}
        >
          <Plus />
          新对话
        </Button>
        <div className="hidden text-xs text-muted-foreground md:block">当前版本 · 最近对话</div>
        <div className="flex gap-1 overflow-auto md:flex-col">
          {recent
            .filter(
              (r, i) =>
                recent.findIndex((other) => other.conversationId === r.conversationId) === i,
            )
            .map((r) => (
              <Button
                variant="ghost"
                size="sm"
                key={r.id}
                disabled={locked}
                className="block w-full shrink-0 truncate rounded-lg px-3 py-2 text-left text-sm aria-current:bg-accent aria-current:text-accent-foreground"
                aria-current={id === r.conversationId ? 'true' : undefined}
                onClick={() => {
                  choose(r.conversationId!)
                  setText('')
                }}
              >
                {String(r.inputs.query).slice(0, 40)}
              </Button>
            ))}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-4 border-b px-6 py-4 text-sm">
          <a href="/">← 工作台</a>
          <strong className="mr-auto">
            {app?.name} · v{app?.version}
          </strong>
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={form}>
            表单与记录
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="mx-auto max-w-3xl p-6">
            {!messages.length && !pending && (
              <section className="mt-[12vh] text-center">
                <MessagesSquare className="mx-auto mb-5 text-primary" size={38} />
                <h1 className="text-2xl font-semibold">{app?.name}</h1>
                <p className="mt-3 text-sm text-muted-foreground">
                  {app?.description || '提出一个问题，或在同一对话中继续追问。'}
                </p>
              </section>
            )}
            {messages.map((r) => (
              <article
                key={r.id}
                className="mb-9 whitespace-pre-wrap text-[15px] leading-7 [overflow-wrap:anywhere]"
              >
                <p className="mb-5 ml-auto w-fit max-w-[86%] rounded-2xl rounded-tr-sm bg-accent px-4 py-3">
                  {String(r.inputs.query)}
                </p>
                <b className="mb-2 block text-xs text-muted-foreground">{app?.name}</b>
                {r.status === 'succeeded'
                  ? String(r.output?.answer ?? '')
                  : (r.id === running && partial) || labels[r.status]}
                {r.errorCode && <span className="text-destructive"> · {r.errorCode}</span>}
                {sources(r.output?.sources).length > 0 && (
                  <p className="mt-4 text-xs text-muted-foreground">
                    检索到的资料 · 按回答中的编号核对
                  </p>
                )}
                {sources(r.output?.sources).map((line) => (
                  <div
                    key={line}
                    className="mt-2 rounded-lg border px-3 py-2 text-xs text-muted-foreground"
                  >
                    {line}
                  </div>
                ))}
              </article>
            ))}
            <div ref={end} />
          </div>
        </div>
        <footer className="mx-auto w-full max-w-3xl p-5">
          {error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {error}{' '}
              <Button
                variant="ghost"
                size="sm"
                disabled={!!pending}
                onClick={async () => {
                  setPending('刷新中…')
                  try {
                    if (last && running) await execution.refreshRun()
                    else location.reload()
                  } finally {
                    setPending('')
                  }
                }}
              >
                刷新
              </Button>
            </p>
          )}
          {pending && <small role="status">{pending}</small>}
          <form
            onSubmit={send}
            className="flex items-end gap-2 rounded-2xl border bg-card p-3 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10"
          >
            <Textarea
              rows={2}
              className="min-h-0 min-w-0 flex-1 resize-none border-0 bg-transparent p-2 shadow-none outline-none focus-visible:ring-0"
              maxLength={20000}
              aria-label="问题"
              placeholder="输入问题，Enter 发送"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            {running ? (
              <Button type="button" onClick={stop} disabled={stopping}>
                <Square />
                {stopping ? '停止中' : '停止'}
              </Button>
            ) : (
              <Button type="submit" aria-label="发送" disabled={locked || !text.trim()}>
                <ArrowUp />
              </Button>
            )}
          </form>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            上下文最多保留最近 6 轮成功问答 · 请核对重要信息
          </p>
        </footer>
      </div>
    </main>
  )
}
