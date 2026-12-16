import { QueryClient, queryOptions } from '@tanstack/react-query'
import type { CurrentUser, WorkspaceSummary } from '@zhiliu/contracts'
import type { KnowledgeBaseInfo, KnowledgeDocumentInfo } from '../components/knowledge/shared'
import type { Connection } from '../components/model-settings/use-model-settings'
import type { Run } from '../components/workflow/execution/run-types'
import { request } from './api'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false },
      // 离线操作立即报错，避免恢复网络时自动重放发布、签发密钥等操作。
      mutations: { retry: false, gcTime: 0, networkMode: 'always' },
    },
  })
}

export function isIndexing(status: string) {
  return status === 'queued' || status === 'processing'
}

export function documentPollingInterval(
  documents: Pick<KnowledgeDocumentInfo, 'status'>[] | undefined,
  hasError: boolean,
) {
  return !hasError && documents?.some((document) => isIndexing(document.status)) ? 3000 : false
}

type ModelCatalog = {
  configured: boolean
  localModels?: string[]
  models: string[]
  legacyConfigured?: boolean
  connections: {
    connectionId: string
    connectionName: string
    apiProtocol?: string
    model: string
  }[]
}

// 同一个资源在不同页面复用同一份查询定义。路径包含工作空间和资源 ID，避免跨空间命中。
function resource<Result>(path: string) {
  return queryOptions({
    queryKey: [path] as const,
    queryFn: ({ signal }) => request<Result>(path, { signal }),
  })
}

export const queries = {
  account: resource<{ user: CurrentUser }>('/auth/me'),
  spaces: resource<WorkspaceSummary[]>('/workspaces'),
  workspace: (workspaceId: string) => resource<{ role: string }>(`/workspaces/${workspaceId}`),
  appsKey: (workspaceId: string) => [`/workspaces/${workspaceId}/apps`] as const,
  connections: (workspaceId: string) =>
    resource<Connection[]>(`/workspaces/${workspaceId}/model-connections`),
  models: (workspaceId: string) => resource<ModelCatalog>(`/workspaces/${workspaceId}/models`),
  knowledge: (workspaceId: string) =>
    resource<KnowledgeBaseInfo[]>(`/workspaces/${workspaceId}/knowledge-bases`),
  documents: (documentPath: string) => resource<KnowledgeDocumentInfo[]>(documentPath),
  runs: (runsUrl: string) => resource<Run[]>(runsUrl),
  run: (runsUrl: string, runId: string) => resource<Run>(runsUrl + '/' + runId),
  publicationKey: (appUrl: string) => [appUrl, 'publication'] as const,
}
