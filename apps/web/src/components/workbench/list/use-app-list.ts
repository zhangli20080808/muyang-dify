import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { response } from '../../../lib/api'
import type { AppInfo } from '../../../lib/app-info'
import { queries } from '../../../lib/queries'

export function useAppList(workspaceId: string | undefined) {
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)
  const [appsUrl] = queries.appsKey(workspaceId ?? '')
  const apps = useInfiniteQuery({
    queryKey: [appsUrl, { archived, search }],
    enabled: !!workspaceId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const filters = new URLSearchParams({ archived: String(archived), search })
      if (pageParam) filters.set('cursor', pageParam)
      const result = await response<AppInfo[]>(appsUrl + '?' + filters, { signal })
      return { rows: result.data, nextCursor: result.page?.nextCursor ?? null }
    },
    getNextPageParam: (page) => page.nextCursor,
  })
  useEffect(() => {
    if (apps.error) toast.error(apps.error.message)
  }, [apps.error])
  async function load(nextCursor?: string, shouldNotify = false) {
    if (!workspaceId) return
    const result = nextCursor
      ? await apps.fetchNextPage({ cancelRefetch: false })
      : await apps.refetch()
    if (shouldNotify && result.isSuccess)
      toast.success(nextCursor ? '已加载更多应用' : '应用列表已刷新')
  }
  return {
    search,
    setSearch,
    archived,
    setArchived,
    rows: apps.data?.pages.flatMap((page) => page.rows) ?? [],
    cursor: apps.data?.pages.at(-1)?.nextCursor ?? null,
    error: apps.error?.message ?? '',
    loading: apps.isFetching,
    load,
  }
}
