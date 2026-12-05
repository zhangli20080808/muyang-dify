'use client'
import { useEffect, useState, type FormEvent } from 'react'
import type { CurrentUser, WorkspaceSummary, HealthStatus } from '@zhiliu/contracts'
type Me = { user: CurrentUser; csrfToken: string }
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api/v1' + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (res.status === 204) return undefined as T
  const json = await res.json()
  if (!res.ok) throw new Error(json.error?.message ?? '请求失败')
  return json.data
}
export default function Page() {
  const [me, setMe] = useState<Me | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [spaces, setSpaces] = useState<WorkspaceSummary[]>([]),
    [health, setHealth] = useState<HealthStatus | null>(null),
    [healthError, setHealthError] = useState('')
  const [email, setEmail] = useState('admin@zhiliu.local'),
    [password, setPassword] = useState('')
  const [tab, setTab] = useState('overview')
  async function refresh() {
    setHealthError('')
    try {
      const res = await fetch('/api/v1/health/ready')
      const j = await res.json()
      setHealth(j.data)
      if (!res.ok) setHealthError('部分服务尚未就绪')
    } catch {
      setHealthError('无法连接 API 服务')
      setHealth(null)
    }
  }
  useEffect(() => {
    request<Me>('/auth/me')
      .then(setMe)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => {
    if (me) {
      request<WorkspaceSummary[]>('/workspaces')
        .then(setSpaces)
        .catch((e) => setError(e.message))
      void refresh()
    }
  }, [me])
  async function login(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      setMe(
        await request<Me>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }),
      )
      setPassword('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      await request('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': me!.csrfToken } })
      setMe(null)
      setSpaces([])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (loading) return <main className="loading">正在连接工作空间…</main>
  if (!me)
    return (
      <main className="login">
        <section className="intro">
          <span className="wordmark">织流 AI</span>
          <h1>
            让想法，
            <br />
            成为可运行的应用。
          </h1>
          <p>
            连接模型、知识与业务流程。
            <br />
            从一个工作空间开始。
          </p>
          <small>第一期 · 工程与数据基础</small>
        </section>
        <section className="login-form">
          <form onSubmit={login}>
            <span className="eyebrow">欢迎回来</span>
            <h2>登录工作空间</h2>
            <p>使用本地初始化的管理员账号登录。</p>
            <label htmlFor="email">邮箱</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label htmlFor="password">密码</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy}>{busy ? '正在登录…' : '登录'}</button>
            <small>管理员口令保存在本机 .env 文件中。</small>
          </form>
        </section>
      </main>
    )
  return (
    <div className="shell">
      <aside>
        <a className="wordmark" href="/">
          织流 AI
        </a>
        <div className="workspace">{spaces[0]?.name ?? '工作空间'}</div>
        <nav>
          <button
            className={tab === 'overview' ? 'selected' : ''}
            onClick={() => setTab('overview')}
          >
            工作台
          </button>
          <button
            className={tab === 'development' ? 'selected' : ''}
            onClick={() => setTab('development')}
          >
            开发记录
          </button>
        </nav>
        <div className="account">
          <strong>{me.user.name}</strong>
          <small>{me.user.email}</small>
          <button className="quiet" onClick={logout} disabled={busy}>
            退出登录
          </button>
        </div>
      </aside>
      <main className="content">
        <header>
          <div>
            <span className="eyebrow">织流 AI / {tab === 'overview' ? '工作台' : '开发记录'}</span>
            <h1>{tab === 'overview' ? '工作空间已就绪' : '开发记录'}</h1>
            <p>第一期 · 工程与数据基础</p>
          </div>
          <span className="badge">开发版本</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {tab === 'overview' ? (
          <>
            <section className="welcome">
              <div>
                <span className="eyebrow">从这里开始</span>
                <h2>基础已经连接，接下来构建应用。</h2>
                <p>
                  当前支持真实登录、会话管理和工作空间权限校验。
                  <br />
                  应用管理与工作流编辑器将在第二期接入。
                </p>
              </div>
              <span className="phase">01 / 06</span>
            </section>
            <section>
              <div className="section-heading">
                <h2>服务状态</h2>
                <button className="quiet" onClick={refresh}>
                  刷新状态
                </button>
              </div>
              {healthError && (
                <p role="status" className="error">
                  {healthError}
                </p>
              )}
              <div className="services">
                {(['postgres', 'qdrant', 'worker'] as const).map((key) => (
                  <div key={key}>
                    <h3>
                      {key === 'postgres'
                        ? 'PostgreSQL'
                        : key === 'qdrant'
                          ? 'Qdrant'
                          : '后台 Worker'}
                    </h3>
                    <p>
                      {key === 'postgres'
                        ? '账号、空间与业务数据'
                        : key === 'qdrant'
                          ? '知识库向量索引服务'
                          : '独立进程与存活心跳'}
                    </p>
                    <span className={health?.services[key] ? 'ok' : 'muted'}>
                      {!health ? '尚未取得状态' : health.services[key] ? '连接正常' : '未就绪'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h2>当前工作空间</h2>
              <div className="table">
                <div className="table-head">
                  <span>空间名称</span>
                  <span>角色</span>
                </div>
                {spaces.map((s) => (
                  <div key={s.id}>
                    <span>{s.name}</span>
                    <span>{s.role === 'owner' ? '所有者' : s.role}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="records">
            <h2>每一期，都有可追溯的设计与实现。</h2>
            <p>架构设计、实现方案、接口契约和验证结果按期记录。</p>
            <a
              href="https://chatgpt.com/space/page_5c58ed5b8f148191a1ea059d368ee4dd"
              target="_blank"
              rel="noreferrer"
            >
              打开项目开发总览
            </a>
            <a
              href="https://chatgpt.com/space/page_285b0a1f74fc81919db6c1f0b5684393"
              target="_blank"
              rel="noreferrer"
            >
              第一期 · 工程与数据基础
            </a>
            <div className="notice">第二期计划：创建应用、编辑节点、保存工作流并重新打开。</div>
          </section>
        )}
      </main>
    </div>
  )
}
