import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useShellData } from '../../workspace/use-shell-data'
import { goToLogin, isUnauthorized, request } from '../../../lib/api'
import { type KnowledgeBaseInfo as Base } from '../shared'

type Provider = Base['provider']
type Connection = { id: string; name: string; enabled: boolean }

export function useKnowledgeList(workspaceId: string) {
  const router = useRouter()
  const { data, error: shellError } = useShellData()
  const [bases, setBases] = useState<Base[]>([])
  const [connections, setConnections] = useState<Connection[]>([])
  const [role, setRole] = useState('viewer')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [dialog, setDialog] = useState(false)
  const [name, setName] = useState('')
  const [provider, setProvider] = useState<Provider>('ollama')
  const [connection, setConnection] = useState('')
  const [model, setModel] = useState('embeddinggemma')
  const [dimensions, setDimensions] = useState(768)
  const isCreatingRef = useRef(false)
  const canEdit = ['owner', 'admin', 'editor'].includes(role)

  async function loadKnowledgeBases(shouldNotify = false) {
    try {
      const [knowledgeBases, modelConnections, workspace] = await Promise.all([
        request<Base[]>(`/workspaces/${workspaceId}/knowledge-bases`),
        request<Connection[]>(`/workspaces/${workspaceId}/model-connections`),
        request<{ role: string }>(`/workspaces/${workspaceId}`),
      ])
      setBases(knowledgeBases)
      setConnections(modelConnections.filter((connection) => connection.enabled))
      setRole(workspace.role)
      setError('')
      if (shouldNotify) toast.success('知识库列表已刷新')
    } catch (requestError) {
      if (isUnauthorized(requestError)) return goToLogin()
      setError((requestError as Error).message)
      toast.error((requestError as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void loadKnowledgeBases()
  }, [workspaceId])

  function openCreateDialog() {
    setFormError('')
    setDialog(true)
  }
  async function createKnowledgeBase(submitEvent: FormEvent) {
    submitEvent.preventDefault()
    if (isCreatingRef.current) return
    isCreatingRef.current = true
    const notification = toast.loading('正在创建知识库…')
    setBusy(true)
    setFormError('')
    try {
      const createdKnowledgeBase = await request<Base>(
        `/workspaces/${workspaceId}/knowledge-bases`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            provider,
            connectionId: provider === 'ollama' ? null : connection,
            model: model.trim(),
            dimensions,
          }),
        },
      )
      toast.success('知识库已创建，可以开始上传文档', { id: notification })
      setDialog(false)
      router.push(`/w/${workspaceId}/knowledge/${createdKnowledgeBase.id}`)
    } catch (requestError) {
      if (isUnauthorized(requestError)) {
        toast.dismiss(notification)
        return goToLogin()
      }
      setFormError((requestError as Error).message)
      toast.error((requestError as Error).message, { id: notification })
    } finally {
      isCreatingRef.current = false
      setBusy(false)
    }
  }

  return {
    data,
    shellError,
    bases,
    connections,
    loading,
    busy,
    error,
    formError,
    dialog,
    setDialog,
    name,
    setName,
    provider,
    setProvider,
    connection,
    setConnection,
    model,
    setModel,
    dimensions,
    setDimensions,
    canEdit,
    loadKnowledgeBases,
    openCreateDialog,
    createKnowledgeBase,
  }
}
