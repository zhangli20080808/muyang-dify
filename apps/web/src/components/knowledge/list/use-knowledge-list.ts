import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@/lib/queries'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useShellData } from '../../workspace/use-shell-data'
import { goToLogin, isUnauthorized, request } from '../../../lib/api'
import { type KnowledgeBaseInfo as Base } from '../shared'

type Provider = Base['provider']
export function useKnowledgeList(workspaceId: string) {
  const router = useRouter()
  const { data, error: shellError } = useShellData()
  const queryClient = useQueryClient()
  const basesQuery = useQuery(queries.knowledge(workspaceId))
  const connectionsQuery = useQuery(queries.connections(workspaceId))
  const workspaceQuery = useQuery(queries.workspace(workspaceId))
  const bases = basesQuery.data ?? []
  const connections = connectionsQuery.data?.filter((connection) => connection.enabled) ?? []
  const role = workspaceQuery.data?.role ?? 'viewer'
  const loading = basesQuery.isLoading || connectionsQuery.isLoading || workspaceQuery.isLoading
  const loadError = basesQuery.error ?? connectionsQuery.error ?? workspaceQuery.error
  useEffect(() => {
    if (isUnauthorized(loadError)) return goToLogin()
    if (loadError) toast.error(loadError.message)
  }, [loadError])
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
    const results = await Promise.all([
      basesQuery.refetch(),
      connectionsQuery.refetch(),
      workspaceQuery.refetch(),
    ])
    if (shouldNotify && results.every((result) => result.isSuccess))
      toast.success('知识库列表已刷新')
  }
  const createMutation = useMutation({
    mutationFn: () =>
      request<Base>(`/workspaces/${workspaceId}/knowledge-bases`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          provider,
          connectionId: provider === 'ollama' ? null : connection,
          model: model.trim(),
          dimensions,
        }),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queries.knowledge(workspaceId).queryKey }),
  })
  function openCreateDialog() {
    setFormError('')
    setDialog(true)
  }
  async function createKnowledgeBase(submitEvent: FormEvent) {
    submitEvent.preventDefault()
    if (isCreatingRef.current) return
    isCreatingRef.current = true
    const notification = toast.loading('正在创建知识库…')

    setFormError('')
    try {
      const createdKnowledgeBase = await createMutation.mutateAsync()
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
    }
  }

  return {
    data,
    shellError,
    bases,
    connections,
    loading,
    busy: createMutation.isPending,
    error: loadError?.message ?? '',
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
