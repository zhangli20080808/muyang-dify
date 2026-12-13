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

export function usePublication(workspaceId: string, appId: string) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`,
    base = `/w/${workspaceId}/apps/${appId}`
  const [name, setName] = useState('')
  const [revision, setRevision] = useState(0)
  const [role, setRole] = useState('viewer')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [releases, setReleases] = useState<Release[]>([])
  const [current, setCurrent] = useState<string | null>(null)
  const [keys, setKeys] = useState<Key[]>([])
  const [keyName, setKeyName] = useState('业务系统')
  const [releaseId, setReleaseId] = useState('')
  const [days, setDays] = useState(90)
  const [rate, setRate] = useState(20)
  const [secret, setSecret] = useState('')
  const [secretId, setSecretId] = useState('')
  const inFlight = useRef(false)
  const admin = ['owner', 'admin'].includes(role)
  async function load(notify = false) {
    if (notify) setSecret('')
    const notification = notify ? toast.loading('正在刷新发布状态…') : undefined
    try {
      const [app, space, draft, list] = await Promise.all([
        request<{ name: string }>(root),
        request<{ role: string }>(`/workspaces/${workspaceId}`),
        request<{ revision: number }>(root + '/workflow/draft'),
        request<{ publishedReleaseId: string | null; releases: Release[] }>(root + '/releases'),
      ])
      setName(app.name)
      setRole(space.role)
      setRevision(draft.revision)
      setReleases(list.releases)
      setCurrent(list.publishedReleaseId)
      setReleaseId((old) => old || list.publishedReleaseId || '')
      if (['owner', 'admin'].includes(space.role)) setKeys(await request<Key[]>(root + '/api-keys'))
      if (notify) toast.success('发布状态已刷新', { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error('发布状态加载失败：' + (e as Error).message, { id: notification })
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [root])
  async function action(fn: () => Promise<unknown>, message: string) {
    if (inFlight.current) return
    inFlight.current = true
    const notification = toast.loading('正在处理，请稍候…')
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice(message)
      toast.success(message, { id: notification })
      await load()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const active = releases.find((r) => r.id === current)

  function publish() {
    return action(
      () =>
        request(root + '/releases', {
          method: 'POST',
          body: JSON.stringify({ revision }),
        }),
      '发布成功',
    )
  }
  function stopPublication() {
    return action(() => request(root + '/published', { method: 'DELETE' }), '应用已停止使用')
  }
  function refresh() {
    setError('')
    return load(true)
  }
  function issueKey() {
    return action(async () => {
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
    }, '密钥已签发，管理员可通过查看密钥再次获取')
  }
  function revealKey(id: string) {
    return action(async () => {
      setSecret('')
      setSecretId(id)
      const result = await request<{ apiKey: string }>(root + '/api-keys/' + id + '/reveal', {
        method: 'POST',
      })
      setSecret(result.apiKey)
    }, '密钥已显示，可复制或隐藏')
  }
  function revokeKey(id: string) {
    return action(async () => {
      setSecret('')
      await request(root + '/api-keys/' + id, { method: 'DELETE' })
    }, '密钥已撤销')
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
    error,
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
