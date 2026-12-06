'use client'
import Workbench from '../components/workbench'
import { useEffect, useState, type FormEvent } from 'react'
import type { CurrentUser, WorkspaceSummary, AuthResult } from '@zhiliu/contracts'
import { request, saveAccessToken, clearAccessToken } from '../lib/api'
type Me = { user: CurrentUser }
export default function Page() {
  const [me, setMe] = useState<Me | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [spaces, setSpaces] = useState<WorkspaceSummary[]>([])
  const [email, setEmail] = useState('admin@zhiliu.local'),
    [password, setPassword] = useState('')
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [confirmation, setConfirmation] = useState('')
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
    }
  }, [me])
  async function login(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (mode === 'register' && password !== confirmation) {
      setError('两次输入的密码不一致')
      return
    }
    setBusy(true)
    try {
      const result = await request<AuthResult>(
        mode === 'register' ? '/auth/register' : '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(
            mode === 'register' ? { name, email, password } : { email, password },
          ),
        },
      )
      saveAccessToken(result.accessToken)
      setMe({ user: result.user })
      setPassword('')
      setConfirmation('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      await request('/auth/logout', { method: 'POST' })
      clearAccessToken()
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
          <small>第二期 · 应用与工作流</small>
        </section>
        <section className="login-form">
          <form onSubmit={login}>
            <span className="eyebrow">{mode === 'login' ? '欢迎回来' : '开始使用织流 AI'}</span>
            <h2>{mode === 'login' ? '登录工作空间' : '创建账号'}</h2>
            <p>
              {mode === 'login'
                ? '登录后继续构建你的 AI 应用。'
                : '注册后将自动创建你的个人工作空间。'}
            </p>
            {mode === 'register' && (
              <>
                <label htmlFor="name">昵称</label>
                <input
                  id="name"
                  autoComplete="nickname"
                  minLength={2}
                  maxLength={40}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </>
            )}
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
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={mode === 'register' ? 12 : 1}
              maxLength={mode === 'register' ? 128 : 256}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'register' && (
              <>
                <small className="password-help">密码长度为 12–128 个字符。</small>
                <label htmlFor="confirmation">确认密码</label>
                <input
                  id="confirmation"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy}>
              {busy
                ? mode === 'register'
                  ? '正在创建…'
                  : '正在登录…'
                : mode === 'register'
                  ? '创建账号并登录'
                  : '登录'}
            </button>
            <div className="auth-footer">
              {mode === 'login' ? '还没有账号？' : '已有账号？'}
              <button
                className="auth-switch"
                type="button"
                disabled={busy}
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  setPassword('')
                  setConfirmation('')
                  setError('')
                }}
              >
                {mode === 'login' ? '创建账号' : '返回登录'}
              </button>
            </div>
          </form>
        </section>
      </main>
    )
  return <Workbench spaces={spaces} name={me.user.name} email={me.user.email} logout={logout} />
}
