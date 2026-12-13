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

export function useKnowledgeDetail(w: string, id: string) {
  const root = `/workspaces/${w}/knowledge-bases`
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
  const lock = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const write = ['owner', 'admin', 'editor'].includes(role)

  function fail(e: unknown) {
    if (isUnauthorized(e)) return goToLogin()
    // 库不存在或已移除时只显示空状态说明，不再叠加错误横幅和提示。
    if (isNotFound(e)) return setMissing(true)
    setError((e as Error).message)
    toast.error((e as Error).message)
  }
  async function loadBase() {
    const [bases, space] = await Promise.all([
      request<Base[]>(root),
      request<{ role: string }>(`/workspaces/${w}`),
    ])
    const found = bases.find((b) => b.id === id) ?? null
    setBase(found)
    setMissing(!found)
    setRole(space.role)
    if (found?.provider === 'openai') {
      const connections = await request<{ id: string; name: string }[]>(
        `/workspaces/${w}/model-connections`,
      )
      setConnectionName(connections.find((c) => c.id === found.connectionId)?.name ?? '')
    }
  }
  async function act(label: Pending, task: () => Promise<unknown>, success: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setPending(label)
    setError('')
    const notification = toast.loading('正在处理…')
    try {
      await task()
      toast.success(success, { id: notification })
      return true
    } catch (e) {
      if (isUnauthorized(e)) {
        toast.dismiss(notification)
        goToLogin()
        return
      }
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      lock.current = false
      setBusy(false)
      setPending('')
    }
  }
  const documentPath = `${root}/${id}/documents`
  const { docs, documents } = useDocumentStatus(documentPath, fail)
  useEffect(() => {
    void loadBase().catch(fail)
  }, [root, id])
  function uploadDocument(file: File) {
    return act(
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
    return act(
      'retry',
      async () => {
        await request(documentPath + '/' + documentId + '/retry', { method: 'POST' })
        await documents()
      },
      '已提交重新入库',
    )
  }
  function removeDocument(documentId: string) {
    return act(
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
    return act(
      'search',
      async () => {
        setHits([])
        setSearched(false)
        setHits(
          await request<Hit[]>(`${root}/${id}/search`, {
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
    return act('refresh', documents, '文档状态已刷新')
  }
  function retryLoading() {
    return act(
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
    file,
    write,
    uploadDocument,
    retryDocument,
    removeDocument,
    search,
    refresh,
    retryLoading,
  }
}
