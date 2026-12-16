import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queries } from '../../lib/queries'
import { toast } from 'sonner'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { CurrentUser, AuthResult } from '@zhiliu/contracts'
import { request, saveAccessToken, clearAccessToken, returnPath } from '../../lib/api'

type Me = { user: CurrentUser }
type Mode = 'login' | 'register'

/**
 * 开发期的登录便利：只预填邮箱。
 *
 * 刻意不预填密码——密码走 NEXT_PUBLIC_* 会被内联进浏览器产物，
 * 任何共享环境的构建都可能把明文带出去。要图省事就让浏览器的密码
 * 管理器记住它，别用环境变量传密码。
 */
function devEmail() {
  return process.env.NODE_ENV === 'development' ? 'admin@zhiliu.local' : ''
}

/** fetch 被 abort 时抛的是 DOMException，属于正常取消，不该当成错误展示 */
function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function useSignIn() {
  const router = useRouter()

  // ── 会话态：登录成功后页面切到工作台，这里只持有当前账号与空间列表 ──
  const [me, setMe] = useState<Me | null>(null)
  const queryClient = useQueryClient()
  const spacesQuery = useQuery({ ...queries.spaces, enabled: !!me })
  const spaces = spacesQuery.data ?? []
  const [loading, setLoading] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const [returning, setReturning] = useState(false)

  // ── 表单态 ──
  const [email, setEmail] = useState(devEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [confirmation, setConfirmation] = useState('')

  // ── 请求态 ──
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // state 是异步的：连点两下时两次调用读到的 busy 都是 false。
  // 用 ref 做同步的"进行中"闸门，才真正挡得住重复提交。
  const submitting = useRef(false)
  const signingOut = useRef(false)

  /** 请求类错误统一走这里：内联提示 + toast 各一次，不重复 */
  const reportError = useCallback((e: unknown) => {
    const message = e instanceof Error ? e.message : '操作失败，请稍后再试'
    setError(message)
    toast.error(message)
  }, [])

  // 进入页面时确认登录态；已登录且带 ?next= 就直接跳回去。
  useEffect(() => {
    const controller = new AbortController()
    const next = returnPath()
    setReturning(Boolean(next))

    request<Me>('/auth/me', { signal: controller.signal })
      .then((current) => {
        if (next) {
          setLeaving(true)
          router.replace(next)
          return
        }
        queryClient.setQueryData(queries.account.queryKey, current)
        setMe(current)
      })
      .catch((e) => {
        // 未登录是正常状态，不打扰用户
        if (!isAbort(e)) setMe(null)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [router, queryClient])

  useEffect(() => {
    if (spacesQuery.error) reportError(spacesQuery.error)
  }, [spacesQuery.error, reportError])

  async function login(e: FormEvent) {
    e.preventDefault()
    if (submitting.current) return

    // 表单校验只走内联提示：用户正盯着输入框，再弹 toast 是二次打扰
    if (mode === 'register' && password !== confirmation) {
      setError('两次输入的密码不一致')
      return
    }

    submitting.current = true
    setBusy(true)
    setError('')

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

      queryClient.clear()
      saveAccessToken(result.accessToken)
      queryClient.setQueryData(queries.account.queryKey, { user: result.user })
      setPassword('')
      setConfirmation('')

      // 注册会生成新的个人空间，不回跳到原空间页面
      const next = mode === 'login' ? returnPath() : ''
      if (next) {
        setLeaving(true)
        toast.success('登录成功')
        router.replace(next)
        return
      }

      setMe({ user: result.user })
      toast.success(mode === 'register' ? '注册成功，已登录' : '登录成功')
    } catch (e) {
      reportError(e)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  async function logout() {
    if (signingOut.current) return
    signingOut.current = true

    try {
      await request('/auth/logout', { method: 'POST' })
    } catch {
      // 令牌已失效或网络抖动都不该阻塞前端登出：本地清理放在 finally
    } finally {
      // 关键：无论服务端返回什么，本地状态必须清干净，否则会出现
      // "token 已经没了、界面还显示已登录"的僵尸态
      clearAccessToken()
      setMe(null)
      queryClient.clear()
      setPassword('')
      setConfirmation('')
      signingOut.current = false
      // 不导航：本 hook 只挂在工作台入口 /，me 变 null 就会切回登录表单。
      // 在这里 router.replace('/') 会导航到同一路由，组件不卸载，
      // 若同时置 leaving=true 就会卡在加载态。
    }
  }

  return {
    // 会话
    me,
    spaces,
    loading,
    leaving,
    returning,
    // 表单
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
    // 请求
    busy,
    error,
    setError,
    login,
    logout,
  }
}
