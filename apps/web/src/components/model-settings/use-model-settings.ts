import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@/lib/queries'
import { useEffect, useState, useRef, type FormEvent } from 'react'
import { toast } from 'sonner'
import { goToLogin, isUnauthorized, request } from '../../lib/api'
export type Connection = {
  id: string
  name: string
  baseUrl: string
  models: string[]
  enabled: boolean
  keyMask: string
  apiProtocol: 'chat_completions' | 'responses'
  tokenParameter: string
  disableThinking: boolean
}

export function useModelSettings(workspaceId: string) {
  const root = `/workspaces/${workspaceId}/model-connections`
  const queryClient = useQueryClient()
  const connectionsQuery = useQuery(queries.connections(workspaceId))
  const workspaceQuery = useQuery(queries.workspace(workspaceId))
  const catalogQuery = useQuery(queries.models(workspaceId))
  const rows = connectionsQuery.data ?? []
  const role = workspaceQuery.data?.role ?? 'viewer'
  const localModels = catalogQuery.data?.localModels ?? []
  const loading = connectionsQuery.isLoading || workspaceQuery.isLoading || catalogQuery.isLoading
  const loadError = connectionsQuery.error ?? workspaceQuery.error ?? catalogQuery.error
  const changeConnection = useMutation({
    mutationFn: async (executeChange: () => Promise<unknown>) => {
      await executeChange()
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.connections(workspaceId).queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.models(workspaceId).queryKey }),
      ])
    },
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState('')
  const [results, setResults] = useState<Record<string, { ok: boolean; text: string }>>({})

  const [editing, setEditing] = useState<Connection | null>(null)
  const [name, setName] = useState('DeepSeek')
  const [url, setUrl] = useState('https://api.deepseek.com')
  const [key, setKey] = useState('')
  const [models, setModels] = useState('deepseek-flash')
  const [protocol, setProtocol] = useState<'chat_completions' | 'responses'>('chat_completions')
  const [token, setToken] = useState('max_tokens')
  const [thinking, setThinking] = useState(true)
  const [notice, setNotice] = useState('')
  const [testModels, setTestModels] = useState<Record<string, string>>({})

  const [localMessage, setLocalMessage] = useState('')
  const isProcessingRef = useRef(false)
  function begin(operation: string, message: string) {
    if (isProcessingRef.current) return null
    isProcessingRef.current = true
    setBusy(true)
    setPending(operation)
    setError('')
    setNotice('')
    return toast.loading(message)
  }
  function finish() {
    changeConnection.reset()
    isProcessingRef.current = false
    setBusy(false)
    setPending('')
  }
  const canEdit = ['owner', 'admin'].includes(role)
  useEffect(() => {
    if (isUnauthorized(loadError)) return goToLogin()
    if (loadError) toast.error('模型列表加载失败：' + loadError.message)
  }, [loadError])
  function edit(row: Connection | null) {
    setEditing(row)
    setKey('')
    setName(row?.name ?? 'DeepSeek')
    setUrl(row?.baseUrl ?? 'https://api.deepseek.com')
    setModels(row?.models.join('\n') ?? 'deepseek-flash')
    setProtocol(row?.apiProtocol ?? 'chat_completions')
    setToken(row?.tokenParameter ?? 'max_tokens')
    setThinking(row?.disableThinking ?? true)
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    const notification = begin('save', '正在保存模型连接…')
    if (notification === null) return
    try {
      await changeConnection.mutateAsync(() =>
        request(root + (editing ? '/' + editing.id : ''), {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify({
            name,
            baseUrl: url,
            models: models
              .split(/[\n,]/)
              .map((x) => x.trim())
              .filter(Boolean),
            apiProtocol: protocol,
            tokenParameter: token,
            disableThinking: thinking,
            ...(key ? { apiKey: key } : {}),
          }),
        }),
      )
      edit(null)
      setNotice('连接已保存')
      toast.success('连接已保存', { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  async function toggle(row: Connection) {
    const notification = begin(
      'toggle:' + row.id,
      `正在${row.enabled ? '停用' : '启用'}「${row.name}」…`,
    )
    if (notification === null) return
    try {
      await changeConnection.mutateAsync(() =>
        request(root + '/' + row.id, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: !row.enabled }),
        }),
      )
      const message = `「${row.name}」已${row.enabled ? '停用' : '启用'}`
      setNotice(message)
      toast.success(message, { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  async function test(row: Connection) {
    const notification = begin('test:' + row.id, `正在测试「${row.name}」连接，请稍候…`)
    if (notification === null) return
    setResults((old) => {
      const next = { ...old }
      delete next[row.id]
      return next
    })
    try {
      const r = await request<{ ok: boolean; durationMs: number; errorCode?: string }>(
        root + '/' + row.id + '/test',
        { method: 'POST', body: JSON.stringify({ model: testModels[row.id] ?? row.models[0] }) },
      )
      const message = r.ok
        ? `「${row.name}」连接成功，用时 ${r.durationMs}ms`
        : `「${row.name}」连接失败：${r.errorCode === 'MODEL_QUOTA_EXCEEDED' ? 'OpenAI API 账户余额或配额不足，请检查 API 项目的账单与额度后重试。' : r.errorCode === 'MODEL_AUTHENTICATION_FAILED' ? '供应商拒绝了 API Key（401），请检查密钥是否正确、有效及与服务地址匹配。' : r.errorCode}`
      setResults((old) => ({ ...old, [row.id]: { ok: r.ok, text: message } }))
      if (r.ok) {
        setNotice(message)
        toast.success(message, { id: notification })
      } else {
        setError(message)
        toast.error(message, { id: notification })
      }
    } catch (e) {
      setResults((old) => ({ ...old, [row.id]: { ok: false, text: (e as Error).message } }))
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      finish()
    }
  }
  async function refreshLocalModels() {
    const id = begin('local-refresh', '正在检查本地模型…')
    if (id === null) return
    try {
      const catalogResult = await catalogQuery.refetch({ throwOnError: true })
      const models = catalogResult.data?.localModels ?? []
      const message = models.length
        ? '本地模型目录已刷新'
        : '未发现本地生成模型，请检查 Ollama 服务及 OLLAMA_CHAT_MODELS 配置'
      setLocalMessage(message)
      if (models.length) toast.success(message, { id })
      else toast.warning(message, { id })
    } catch (e) {
      const message = (e as Error).message
      setLocalMessage(message)
      toast.error(message, { id })
    } finally {
      finish()
    }
  }

  return {
    rows,
    error: error || loadError?.message || '',
    busy,
    pending,
    results,
    loading,
    editing,
    name,
    setName,
    url,
    setUrl,
    key,
    setKey,
    models,
    setModels,
    protocol,
    setProtocol,
    token,
    setToken,
    thinking,
    setThinking,
    notice,
    testModels,
    setTestModels,
    localModels,
    localMessage,
    canEdit,
    edit,
    save,
    toggle,
    test,
    refreshLocalModels,
  }
}
