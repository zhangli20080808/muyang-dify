'use client'
import { useEffect, useState, type FormEvent } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { request, response } from '../lib/api'
import './workspace.css'
export type AppInfo = {
  id: string
  name: string
  description: string
  archivedAt: string | null
  updatedAt: string
}
export default function Workbench({
  spaces,
  name,
  email,
  logout,
}: {
  spaces: WorkspaceSummary[]
  name: string
  email: string
  logout: () => void
}) {
  const [space, setSpace] = useState(''),
    [search, setSearch] = useState(''),
    [archived, setArchived] = useState(false),
    [rows, setRows] = useState<AppInfo[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<'new' | AppInfo | null>(null),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState('')
  const w = space || spaces[0]?.id,
    role = spaces.find((s) => s.id === w)?.role,
    write = ['owner', 'admin', 'editor'].includes(role ?? '')
  const root = `/workspaces/${w}/apps`
  async function load(next?: string) {
    if (!w) return
    setLoading(true)
    setError('')
    try {
      const r = await response<AppInfo[]>(
        root +
          `?archived=${archived}&search=${encodeURIComponent(search)}${next ? '&cursor=' + encodeURIComponent(next) : ''}`,
      )
      setRows((old) => (next ? [...old, ...r.data] : r.data))
      setCursor(r.page?.nextCursor ?? null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    setRows([])
    setCursor(null)
    void load()
  }, [w, search, archived])
  function open(item: 'new' | AppInfo) {
    setDialog(item)
    setTitle(item === 'new' ? '' : item.name)
    setDescription(item === 'new' ? '' : item.description)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const item = await request<AppInfo>(
        dialog === 'new' ? root : root + '/' + (dialog as AppInfo).id,
        {
          method: dialog === 'new' ? 'POST' : 'PATCH',
          body: JSON.stringify({
            name: title.trim(),
            description,
            ...(dialog === 'new' ? { type: 'workflow' } : {}),
          }),
        },
      )
      if (dialog === 'new') window.location.assign(`/w/${w}/apps/${item.id}/workflow`)
      else {
        setDialog(null)
        await load()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function archive(item: AppInfo) {
    if (!item.archivedAt && !confirm(`归档“${item.name}”？流程会保留，可稍后恢复。`)) return
    setBusy(true)
    try {
      await request(root + '/' + item.id + (item.archivedAt ? '/restore' : ''), {
        method: item.archivedAt ? 'POST' : 'DELETE',
      })
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="shell">
      <aside>
        <a className="wordmark" href="/">
          织流 AI
        </a>
        <label className="space-label">
          工作空间
          <select value={w ?? ''} onChange={(e) => setSpace(e.target.value)}>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <nav>
          <button className="selected">应用工作台</button>
          <a className="development-link" href="/development">
            开发记录
          </a>
        </nav>
        <div className="account">
          <strong>{name}</strong>
          <small>{email}</small>
          <button className="quiet" onClick={logout}>
            退出登录
          </button>
        </div>
      </aside>
      <main className="content">
        <header>
          <div>
            <span className="eyebrow">WORKSPACE / 应用</span>
            <h1>把想法，编排成应用。</h1>
            <p>连接节点与知识，构建属于你的 AI 工作流。</p>
          </div>
          <button disabled={!write || busy} onClick={() => open('new')}>
            ＋ 创建应用
          </button>
        </header>
        <div className="app-toolbar">
          <input
            aria-label="搜索应用"
            placeholder="搜索应用名称…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="归档筛选"
            value={String(archived)}
            onChange={(e) => setArchived(e.target.value === 'true')}
          >
            <option value="false">正常应用</option>
            <option value="true">已归档</option>
          </select>
        </div>
        {error && (
          <p role="alert" className="error">
            {error} <button onClick={() => load()}>重试</button>
          </p>
        )}
        {!write && w && <p>当前空间为只读权限，可以查看应用与流程。</p>}
        <div className="app-grid">
          {rows.map((item) => (
            <article className="app-card" key={item.id}>
              <span className="app-icon">WF</span>
              <span className="badge">工作流</span>
              <h2>
                <a href={`/w/${w}/apps/${item.id}/workflow`}>{item.name}</a>
              </h2>
              <p>{item.description || '从一个工作流，开始构建你的应用。'}</p>
              <small>更新于 {new Date(item.updatedAt).toLocaleString()}</small>
              {write && (
                <footer>
                  <button
                    className="quiet"
                    disabled={busy || !!item.archivedAt}
                    onClick={() => open(item)}
                  >
                    修改资料
                  </button>
                  <button className="quiet" disabled={busy} onClick={() => archive(item)}>
                    {item.archivedAt ? '恢复' : '归档'}
                  </button>
                </footer>
              )}
            </article>
          ))}
        </div>
        {loading && <p role="status">正在加载应用…</p>}
        {!loading && !rows.length && !error && (
          <section className="welcome">
            <div>
              <h2>{archived ? '暂无归档应用' : '创建你的第一个工作流'}</h2>
              <p>从“开始 → 大模型 → 结束”模板出发，逐步完善流程。</p>
              {write && !archived && <button onClick={() => open('new')}>创建工作流应用</button>}
            </div>
          </section>
        )}
        {cursor && (
          <button className="quiet" disabled={loading} onClick={() => load(cursor)}>
            加载更多
          </button>
        )}
        {dialog && (
          <div className="modal-backdrop">
            <form
              className="app-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="应用资料"
              onSubmit={submit}
            >
              <h2>{dialog === 'new' ? '创建工作流应用' : '修改应用资料'}</h2>
              <label>
                名称
                <input
                  autoFocus
                  required
                  maxLength={60}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                描述
                <textarea
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
              <small>{description.length}/500</small>
              {error && <p className="error">{error}</p>}
              <footer>
                <button
                  type="button"
                  className="quiet"
                  disabled={busy}
                  onClick={() => setDialog(null)}
                >
                  取消
                </button>
                <button disabled={busy || !title.trim()}>{busy ? '保存中…' : '确定'}</button>
              </footer>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
