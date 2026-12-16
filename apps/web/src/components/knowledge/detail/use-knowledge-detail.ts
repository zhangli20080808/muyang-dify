import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@/lib/queries'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useDocumentStatus } from './documents/use-document-status'
import { useShellData } from '../../workspace/use-shell-data'
import { goToLogin, isNotFound, isUnauthorized, request } from '../../../lib/api'
import { type KnowledgeDocumentInfo as Doc, type SearchHit as Hit } from '../shared'

type Pending = '' | 'upload' | 'retry' | 'delete' | 'search' | 'refresh'

export function useKnowledgeDetail(workspaceId: string, knowledgeBaseId: string) {
  const knowledgeBasesUrl = `/workspaces/${workspaceId}/knowledge-bases`
  const { data, error: shellError } = useShellData()
  const queryClient = useQueryClient()
  const documentPath = `${knowledgeBasesUrl}/${knowledgeBaseId}/documents`
  const basesQuery = useQuery(queries.knowledge(workspaceId))
  const workspaceQuery = useQuery(queries.workspace(workspaceId))
  const base =
    basesQuery.data?.find((knowledgeBase) => knowledgeBase.id === knowledgeBaseId) ?? null
  const role = workspaceQuery.data?.role ?? 'viewer'
  const connectionsQuery = useQuery({
    ...queries.connections(workspaceId),
    enabled: base?.provider === 'openai',
  })
  const connectionName =
    connectionsQuery.data?.find((connection) => connection.id === base?.connectionId)?.name ?? ''
  const documentsQuery = useDocumentStatus(documentPath)
  const loadError =
    basesQuery.error ??
    workspaceQuery.error ??
    documentsQuery.error ??
    (base?.provider === 'openai' ? connectionsQuery.error : null)
  const missing = isNotFound(loadError) || (basesQuery.isSuccess && !base)
  useEffect(() => {
    if (isUnauthorized(loadError)) return goToLogin()
    if (loadError && !isNotFound(loadError)) toast.error(loadError.message)
  }, [loadError])
  const documentMutation = useMutation({
    mutationFn: async (executeChange: () => Promise<unknown>) => {
      await executeChange()
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queries.documents(documentPath).queryKey }),
  })
  const [hits, setHits] = useState<Hit[]>([])
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending>('')
  const [toDelete, setToDelete] = useState<Doc | null>(null)
  const [copied, setCopied] = useState(false)
  const [reader, setReader] = useState<{ id: string; mode: 'source' | 'chunks' } | null>(null)
  const [tab, setTab] = useState('documents')
  const [query, setQuery] = useState('')
  const [topK, setTopK] = useState(5)
  const isActionPendingRef = useRef(false)
  const canEdit = ['owner', 'admin', 'editor'].includes(role)

  async function runKnowledgeAction(
    actionName: Pending,
    executeAction: () => Promise<unknown>,
    successMessage: string,
  ) {
    if (isActionPendingRef.current) return
    isActionPendingRef.current = true
    setBusy(true)
    setPending(actionName)
    setError('')
    const notification = toast.loading('正在处理…')
    try {
      if (['upload', 'retry', 'delete'].includes(actionName))
        await documentMutation.mutateAsync(executeAction)
      else await executeAction()
      toast.success(successMessage, { id: notification })
      return true
    } catch (requestError) {
      if (isUnauthorized(requestError)) {
        toast.dismiss(notification)
        goToLogin()
        return
      }
      setError((requestError as Error).message)
      toast.error((requestError as Error).message, { id: notification })
    } finally {
      documentMutation.reset()
      isActionPendingRef.current = false
      setBusy(false)
      setPending('')
    }
  }
  function uploadDocument(file: File) {
    return runKnowledgeAction(
      'upload',
      async () => {
        const body = new FormData()
        body.append('file', file)
        await request(documentPath, { method: 'POST', body })
      },
      '文档已接受，正在后台入库',
    )
  }
  function retryDocument(documentId: string) {
    return runKnowledgeAction(
      'retry',
      async () => {
        await request(documentPath + '/' + documentId + '/retry', { method: 'POST' })
      },
      '已提交重新入库',
    )
  }
  function removeDocument(documentId: string) {
    return runKnowledgeAction(
      'delete',
      async () => {
        await request(documentPath + '/' + documentId, { method: 'DELETE' })
        setHits([])
        setToDelete(null)
      },
      '文档已删除',
    )
  }
  function search() {
    return runKnowledgeAction(
      'search',
      async () => {
        setHits([])
        setSearched(false)
        setHits(
          await request<Hit[]>(`${knowledgeBasesUrl}/${knowledgeBaseId}/search`, {
            method: 'POST',
            body: JSON.stringify({ query: query.trim(), topK }),
          }),
        )
        setSearched(true)
      },
      '检索完成',
    )
  }
  function refresh() {
    return runKnowledgeAction(
      'refresh',
      () => documentsQuery.refetch({ throwOnError: true }),
      '文档状态已刷新',
    )
  }
  function retryLoading() {
    return runKnowledgeAction(
      'refresh',
      async () => {
        await Promise.all([
          basesQuery.refetch({ throwOnError: true }),
          workspaceQuery.refetch({ throwOnError: true }),
          documentsQuery.refetch({ throwOnError: true }),
          base?.provider === 'openai' && connectionsQuery.refetch({ throwOnError: true }),
        ])
      },
      '状态已刷新',
    )
  }

  return {
    documentPath,
    data,
    shellError,
    base,
    connectionName,
    missing,
    docs: documentsQuery.data ?? [],
    hits,
    searched,
    error: error || (!missing && loadError?.message) || '',
    busy,
    pending,
    toDelete,
    setToDelete,
    copied,
    setCopied,
    reader,
    setReader,
    tab,
    setTab,
    query,
    setQuery,
    topK,
    setTopK,
    canEdit,
    uploadDocument,
    retryDocument,
    removeDocument,
    search,
    refresh,
    retryLoading,
  }
}
