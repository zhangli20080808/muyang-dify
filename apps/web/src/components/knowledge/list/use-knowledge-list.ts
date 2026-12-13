import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useShellData } from '../../workspace/use-shell-data'
import { goToLogin, isUnauthorized, request } from '../../../lib/api'
import { type KnowledgeBaseInfo as Base } from '../shared'

type Provider = Base['provider']
type Connection = { id: string; name: string; enabled: boolean }

export function useKnowledgeList(w: string) {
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
  const inFlight = useRef(false)
  const write = ['owner', 'admin', 'editor'].includes(role)

  async function load(notify = false) {
    try {
      const [b, c, s] = await Promise.all([
        request<Base[]>(`/workspaces/${w}/knowledge-bases`),
        request<Connection[]>(`/workspaces/${w}/model-connections`),
        request<{ role: string }>(`/workspaces/${w}`),
      ])
      setBases(b)
      setConnections(c.filter((c) => c.enabled))
      setRole(s.role)
      setError('')
      if (notify) toast.success('知识库列表已刷新')
    } catch (e) {
      if (isUnauthorized(e)) return goToLogin()
      setError((e as Error).message)
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [w])

  function open() {
    setFormError('')
    setDialog(true)
  }
  async function create(e: FormEvent) {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    const notification = toast.loading('正在创建知识库…')
    setBusy(true)
    setFormError('')
    try {
      const b = await request<Base>(`/workspaces/${w}/knowledge-bases`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          provider,
          connectionId: provider === 'ollama' ? null : connection,
          model: model.trim(),
          dimensions,
        }),
      })
      toast.success('知识库已创建，可以开始上传文档', { id: notification })
      setDialog(false)
      router.push(`/w/${w}/knowledge/${b.id}`)
    } catch (e) {
      if (isUnauthorized(e)) {
        toast.dismiss(notification)
        return goToLogin()
      }
      setFormError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      inFlight.current = false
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
    write,
    load,
    open,
    create,
  }
}
