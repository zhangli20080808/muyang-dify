import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { response } from '../../../lib/api'
import type { AppInfo } from '../../../lib/app-info'

export function useAppList(workspaceId: string | undefined) {
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)
  const [rows, setRows] = useState<AppInfo[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!!workspaceId)
  const pending = useRef<AbortController | null>(null)
  const root = `/workspaces/${workspaceId}/apps`

  async function load(next?: string, notify = false) {
    if (!workspaceId) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ archived: String(archived), search })
      if (next) query.set('cursor', next)
      const result = await response<AppInfo[]>(root + '?' + query, { signal: controller.signal })
      if (controller.signal.aborted) return
      setRows((old) => (next ? [...old, ...result.data] : result.data))
      setCursor(result.page?.nextCursor ?? null)
      if (notify) toast.success(next ? '已加载更多应用' : '应用列表已刷新')
    } catch (e) {
      if (controller.signal.aborted) return
      const message = (e as Error).message
      setError(message)
      toast.error(message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    setRows([])
    setCursor(null)
    void load()
    return () => pending.current?.abort()
  }, [root, search, archived])

  return { search, setSearch, archived, setArchived, rows, cursor, error, loading, load }
}
