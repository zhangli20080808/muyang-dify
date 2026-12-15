import { toast } from 'sonner'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { CurrentUser, WorkspaceSummary, AuthResult } from '@zhiliu/contracts'
import { request, saveAccessToken, clearAccessToken, returnPath } from '../../lib/api'
type Me = { user: CurrentUser }
export function useSignIn() {
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const [returning, setReturning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [spaces, setSpaces] = useState<WorkspaceSummary[]>([])
  const [email, setEmail] = useState(
    process.env.NODE_ENV === 'development' ? 'admin@zhiliu.local' : '',
  )
  const [password, setPassword] = useState(
    process.env.NODE_ENV === 'development'
      ? (process.env.NEXT_PUBLIC_DEV_LOGIN_PASSWORD ?? '')
      : '',
  )
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [confirmation, setConfirmation] = useState('')
  useEffect(() => {
    setReturning(!!returnPath())
    request<Me>('/auth/me')
      .then((current) => {
        // 已登录时直接回到来源页面，不停留在工作台。
        const next = returnPath()
        if (next) {
          setLeaving(true)
          router.replace(next)
        } else setMe(current)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [router])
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
      toast.error('两次输入的密码不一致')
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
      toast.success(mode === 'register' ? '注册成功，已登录' : '登录成功')
      saveAccessToken(result.accessToken)
      // 注册会进入新的个人空间，不回跳到原空间页面。
      const next = mode === 'login' ? returnPath() : ''
      setPassword('')
      setConfirmation('')
      if (next) {
        setLeaving(true)
        router.replace(next)
        return
      }
      setMe({ user: result.user })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      await request('/auth/logout', { method: 'POST' })
      toast.success('已退出登录')
      clearAccessToken()
      setMe(null)
      setSpaces([])
      setPassword(
        process.env.NODE_ENV === 'development'
          ? (process.env.NEXT_PUBLIC_DEV_LOGIN_PASSWORD ?? '')
          : '',
      )
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return {
    me,
    loading,
    leaving,
    returning,
    busy,
    error,
    setError,
    spaces,
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    mode,
    setMode,
    name,
    setName,
    confirmation,
    setConfirmation,
    login,
    logout,
  }
}
