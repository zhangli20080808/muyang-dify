import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@/lib/queries'
import { useEffect, useState, useRef } from 'react'
import { toast } from 'sonner'
import { request } from '../../lib/api'
type Release = { id: string; version: number; sourceRevision: number; createdAt: string }
export type Key = {
  id: string
  name: string
  prefix: string
  releaseId: string
  expiresAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  rateLimitPerMinute: number
}

type PublicationAction = {
  changeType: 'release' | 'key' | 'reveal'
  executeAction: () => Promise<unknown>
}
export function usePublication(workspaceId: string, appId: string) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`,
    base = `/w/${workspaceId}/apps/${appId}`
  const queryClient = useQueryClient()
  const publicationKey = queries.publicationKey(root)
  // 版本与草稿必须从同一次加载结果派生，发布操作沿用服务端的 revision 校验。
  const publication = useQuery({
    queryKey: publicationKey,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const [app, space, draft, versions] = await Promise.all([
        request<{ name: string }>(root, { signal }),
        queryClient.fetchQuery({ ...queries.workspace(workspaceId), staleTime: 0 }),
        request<{ revision: number }>(root + '/workflow/draft', { signal }),
        request<{ publishedReleaseId: string | null; releases: Release[] }>(root + '/releases', {
          signal,
        }),
      ])
      const canManageKeys = ['owner', 'admin'].includes(space.role)
      const keys = canManageKeys ? await request<Key[]>(root + '/api-keys', { signal }) : []
      return { name: app.name, revision: draft.revision, canManageKeys, keys, ...versions }
    },
  })
  const name = publication.data?.name ?? ''
  const revision = publication.data?.revision ?? 0
  const admin = publication.isSuccess && publication.data.canManageKeys
  const releases = publication.data?.releases ?? []
  const current = publication.data?.publishedReleaseId ?? null
  const keys = admin ? publication.data.keys : []
  const loading = publication.isLoading
  // 仅缓存密钥元数据。签发、查看操作的明文只交给当前页面显示。
  const publicationMutation = useMutation({
    mutationFn: async ({ executeAction }: PublicationAction) => {
      await executeAction()
    },
    onSuccess: async (_result, { changeType }) => {
      if (changeType === 'reveal') return
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: publicationKey }),
        changeType === 'release' &&
          queryClient.invalidateQueries({ queryKey: queries.appsKey(workspaceId) }),
      ])
    },
  })
  const busy = publicationMutation.isPending
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [keyName, setKeyName] = useState('业务系统')
  const [releaseId, setReleaseId] = useState('')
  const [days, setDays] = useState(90)
  const [rate, setRate] = useState(20)
  const [secret, setSecret] = useState('')
  const [secretId, setSecretId] = useState('')
  const isPublishingRef = useRef(false)
  useEffect(() => {
    if (current) setReleaseId((previousReleaseId) => previousReleaseId || current)
  }, [current])
  useEffect(() => {
    if (publication.error) toast.error('发布状态加载失败：' + publication.error.message)
  }, [publication.error])
  async function runPublicationAction(
    changeType: PublicationAction['changeType'],
    executeAction: () => Promise<unknown>,
    message: string,
  ) {
    if (isPublishingRef.current) return
    isPublishingRef.current = true
    const notification = toast.loading('正在处理，请稍候…')

    setError('')
    setNotice('')
    try {
      await publicationMutation.mutateAsync({ executeAction, changeType })
      setNotice(message)
      toast.success(message, { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      isPublishingRef.current = false
      publicationMutation.reset()
    }
  }
  const active = releases.find((r) => r.id === current)

  function publish() {
    return runPublicationAction(
      'release',
      () =>
        request(root + '/releases', {
          method: 'POST',
          body: JSON.stringify({ revision }),
        }),
      '发布成功',
    )
  }
  function stopPublication() {
    return runPublicationAction(
      'release',
      () => request(root + '/published', { method: 'DELETE' }),
      '应用已停止使用',
    )
  }
  function refresh() {
    setError('')
    setSecret('')
    return publication.refetch().then((result) => {
      if (result.isSuccess) toast.success('发布状态已刷新')
    })
  }
  function issueKey() {
    return runPublicationAction(
      'key',
      async () => {
        setSecret('')
        const result = await request<{ id: string; apiKey: string }>(root + '/api-keys', {
          method: 'POST',
          body: JSON.stringify({
            name: keyName,
            releaseId,
            expiresInDays: days,
            rateLimitPerMinute: rate,
          }),
        })
        setSecret(result.apiKey)
        setSecretId(result.id)
      },
      '密钥已签发，管理员可通过查看密钥再次获取',
    )
  }
  function revealKey(id: string) {
    return runPublicationAction(
      'reveal',
      async () => {
        setSecret('')
        setSecretId(id)
        const result = await request<{ apiKey: string }>(root + '/api-keys/' + id + '/reveal', {
          method: 'POST',
        })
        setSecret(result.apiKey)
      },
      '密钥已显示，可复制或隐藏',
    )
  }
  function revokeKey(id: string) {
    return runPublicationAction(
      'key',
      async () => {
        setSecret('')
        await request(root + '/api-keys/' + id, { method: 'DELETE' })
      },
      '密钥已撤销',
    )
  }
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(secret)
      setNotice('密钥已复制')
      toast.success('密钥已复制')
    } catch {
      const message = '无法复制，请手动选择密钥'
      setError(message)
      toast.error(message)
    }
  }

  return {
    base,
    name,
    revision,
    loading,
    busy,
    error: error || publication.error?.message || '',
    notice,
    releases,
    current,
    keys,
    keyName,
    setKeyName,
    releaseId,
    setReleaseId,
    days,
    setDays,
    rate,
    setRate,
    secret,
    setSecret,
    secretId,
    admin,
    active,
    publish,
    stopPublication,
    refresh,
    issueKey,
    revealKey,
    revokeKey,
    copyKey,
  }
}
