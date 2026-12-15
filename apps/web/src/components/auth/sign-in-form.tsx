import { Brand } from '../brand'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import type { useSignIn } from './use-sign-in'

export function SignInForm({ auth }: { auth: ReturnType<typeof useSignIn> }) {
  const {
    returning,
    busy,
    error,
    setError,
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
  } = auth
  return (
    <section className="login-form">
      <form onSubmit={login}>
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <span className="eyebrow">{mode === 'login' ? '欢迎回来' : '开始使用织流 AI'}</span>
        <h2>{mode === 'login' ? '登录工作空间' : '创建账号'}</h2>
        <p>
          {mode === 'login'
            ? returning
              ? '登录后将返回你刚才打开的页面。'
              : '登录后继续构建你的 AI 应用。'
            : '注册后将自动创建你的个人工作空间。'}
        </p>
        {mode === 'register' && (
          <>
            <label htmlFor="name">昵称</label>
            <Input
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
        <Input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label htmlFor="password">密码</label>
        <div className="password-wrap">
          <Input
            className="pr-12"
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            minLength={mode === 'register' ? 12 : 1}
            maxLength={mode === 'register' ? 128 : 256}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={showPassword ? '隐藏密码' : '显示密码'}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        {mode === 'register' && (
          <>
            <small className="password-help">密码长度为 12–128 个字符。</small>
            <label htmlFor="confirmation">确认密码</label>
            <Input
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
        <Button className="mt-7 w-full" disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" />}
          {busy
            ? mode === 'register'
              ? '正在创建…'
              : '正在登录…'
            : mode === 'register'
              ? '创建账号并登录'
              : '登录'}
        </Button>
        {process.env.NEXT_PUBLIC_DISABLE_REGISTRATION !== 'true' && (
          <div className="auth-footer">
            {mode === 'login' ? '还没有账号？' : '已有账号？'}
            <Button
              variant="link"
              className="h-auto p-1 text-xs"
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setShowPassword(false)
                setPassword('')
                setConfirmation('')
                setError('')
              }}
            >
              {mode === 'login' ? '创建账号' : '返回登录'}
            </Button>
          </div>
        )}
      </form>
    </section>
  )
}
