import { useQuery } from '@tanstack/react-query'
import { queries } from '@/lib/queries'

export function useModelCatalog(workspaceId: string) {
  const catalogQuery = useQuery(queries.models(workspaceId))
  return {
    catalog: catalogQuery.data ?? null,
    catalogError: catalogQuery.error ? '模型目录加载失败，请点击刷新模型目录重试' : '',
    refreshModelCatalog: () => catalogQuery.refetch(),
  }
}
