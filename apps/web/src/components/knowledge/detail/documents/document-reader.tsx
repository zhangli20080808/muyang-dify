import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { goToLogin, isUnauthorized, request } from '../../../../lib/api'
import { Button } from '../../../ui/button'
import type { KnowledgeDocumentInfo } from '../../shared'

type Source = { source: string }
type Chunk = { id: string; ordinal: number; content: string; startLine: number; endLine: number }
type ChunkPage = { items: Chunk[]; nextCursor: string | null }
const textClass =
  'max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-4 text-sm leading-6'

export function DocumentReader({
  path,
  doc,
  mode,
  close,
}: {
  path: string
  doc: KnowledgeDocumentInfo
  mode: 'source' | 'chunks'
  close: () => void
}) {
  const [cursors, setCursors] = useState<string[]>([''])
  const [result, setResult] = useState<Source | ChunkPage | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  const cursor = cursors[cursors.length - 1]

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ limit: '20' })
    if (cursor) params.set('cursor', cursor)
    const suffix = mode === 'source' ? '/source' : '/chunks?' + params.toString()
    void request<Source | ChunkPage>(path + suffix, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult(data)
      })
      .catch((err: Error) => {
        if (controller.signal.aborted) return
        if (isUnauthorized(err)) return goToLogin()
        setError(err.message)
        toast.error(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [path, mode, cursor, retry])

  function changePage(next: string[]) {
    setResult(null)
    setError('')
    setLoading(true)
    setCursors(next)
    setRetry((value) => value + 1)
  }
  const page = result && 'items' in result ? result : null
  return (
    <section
      aria-label={mode === 'source' ? '文档原文' : '切片详情'}
      className="mt-4 space-y-3 rounded-lg border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold break-all">
          {mode === 'source' ? '原文' : '切片'} · {doc.name}
        </h3>
        <Button size="sm" variant="outline" onClick={close}>
          关闭详情
        </Button>
      </div>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          正在读取…
        </p>
      )}
      {error && (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{error}</p>
          <Button size="sm" variant="outline" onClick={() => changePage([''])}>
            重新读取
          </Button>
        </div>
      )}
      {result && 'source' in result && (
        <pre tabIndex={0} className={textClass}>
          {result.source}
        </pre>
      )}
      {page && (
        <>
          <p className="text-sm text-muted-foreground">
            {doc.chunkCount} 个有效切片 · 第 {cursors.length} 页
          </p>
          {!page.items.length && <p className="text-sm">暂无有效切片，入库完成后可查看。</p>}
          {page.items.map((chunk) => (
            <article key={chunk.id} className="space-y-2 rounded-lg border p-3">
              <h4 className="text-sm font-medium">
                切片 {chunk.ordinal + 1} · 第 {chunk.startLine}–{chunk.endLine} 行
              </h4>
              <pre tabIndex={0} className={textClass}>
                {chunk.content}
              </pre>
            </article>
          ))}
          {(cursors.length > 1 || page.nextCursor) && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={cursors.length === 1}
                onClick={() => changePage(cursors.slice(0, -1))}
              >
                上一页
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!page.nextCursor}
                onClick={() => {
                  if (page.nextCursor) changePage([...cursors, page.nextCursor])
                }}
              >
                下一页
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
