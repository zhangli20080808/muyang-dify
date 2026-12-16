import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useDocumentStatus } from './documents/use-document-status'
import { useShellData } from '../../workspace/use-shell-data'
import { goToLogin, isNotFound, isUnauthorized, request } from '../../../lib/api'
import {
  type KnowledgeBaseInfo as Base,
  type KnowledgeDocumentInfo as Doc,
  type SearchHit as Hit,
} from '../shared'

type Pending = '' | 'upload' | 'retry' | 'delete' | 'search' | 'refresh'

export function useKnowledgeDetail(workspaceId: string, knowledgeBaseId: string) {
  const knowledgeBasesUrl = `/workspaces/${workspaceId}/knowledge-bases`
  const { data, error: shellError } = useShellData()
  const [base, setBase] = useState<Base | null>(null)
  const [connectionName, setConnectionName] = useState('')
  const [role, setRole] = useState('viewer')
  const [missing, setMissing] = useState(false)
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
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canEdit = ['owner', 'admin', 'editor'].includes(role)

  function handleKnowledgeError(requestError: unknown) {
    if (isUnauthorized(requestError)) return goToLogin()
    // 库不存在或已移除时只显示空状态说明，不再叠加错误横幅和提示。
    if (isNotFound(requestError)) return setMissing(true)
    setError((requestError as Error).message)
    toast.error((requestError as Error).message)
  }
  async function loadBase() {
    const [bases, space] = await Promise.all([
      request<Base[]>(knowledgeBasesUrl),
      request<{ role: string }>(`/workspaces/${workspaceId}`),
    ])
    const found = bases.find((b) => b.id === knowledgeBaseId) ?? null
    setBase(found)
    setMissing(!found)
    setRole(space.role)
    if (found?.provider === 'openai') {
      const connections = await request<{ id: string; name: string }[]>(
        `/workspaces/${workspaceId}/model-connections`,
      )
      setConnectionName(connections.find((c) => c.id === found.connectionId)?.name ?? '')
    }
  }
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
      await executeAction()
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
      isActionPendingRef.current = false
      setBusy(false)
      setPending('')
    }
  }
  const documentPath = `${knowledgeBasesUrl}/${knowledgeBaseId}/documents`
  const { docs, documents } = useDocumentStatus(documentPath, handleKnowledgeError)
  useEffect(() => {
    void loadBase().catch(handleKnowledgeError)
  }, [knowledgeBasesUrl, knowledgeBaseId])
  function uploadDocument(file: File) {
    return runKnowledgeAction(
      'upload',
      async () => {
        const body = new FormData()
        body.append('file', file)
        await request(documentPath, { method: 'POST', body })
        await documents()
      },
      '文档已接受，正在后台入库',
    )
  }
  function retryDocument(documentId: string) {
    return runKnowledgeAction(
      'retry',
      async () => {
        await request(documentPath + '/' + documentId + '/retry', { method: 'POST' })
        await documents()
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
        await documents()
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
    return runKnowledgeAction('refresh', documents, '文档状态已刷新')
  }
  function retryLoading() {
    return runKnowledgeAction(
      'refresh',
      async () => {
        await Promise.all([loadBase(), documents()])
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
    docs,
    hits,
    searched,
    error,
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
    fileInputRef,
    canEdit,
    uploadDocument,
    retryDocument,
    removeDocument,
    search,
    refresh,
    retryLoading,
  }
}
