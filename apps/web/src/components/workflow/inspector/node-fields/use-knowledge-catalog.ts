import { useQuery } from '@tanstack/react-query'
import { queries } from '@/lib/queries'

export function useKnowledgeCatalog(workspaceId: string) {
  const catalogQuery = useQuery(queries.knowledge(workspaceId))
  return {
    bases: catalogQuery.data ?? [],
    basesError: catalogQuery.error ? '知识库列表加载失败，请点击刷新知识库列表重试' : '',
    refreshKnowledgeBases: () => catalogQuery.refetch(),
  }
}
