import { Disclosure } from '@/components/ui/disclosure'
import { ArrowRight, FileCode2 } from 'lucide-react'
import records from '../../../generated/development.json'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/ui/tabs'
import { Code } from '../reader/code-block'

type Step = { method: keyof typeof records.authSnippets; reason: string; title?: string }
const login: Step[] = [
  {
    method: 'AuthRateLimitGuard.canActivate',
    reason: '先按 IP 和动作检查频率，单进程内存窗口为一分钟，最多 10 次。',
  },
  {
    method: 'LocalAuthGuard.canActivate',
    reason: 'Passport 从请求体读取凭据前，先用 Zod 校验并规范化数据。',
  },
  { method: 'LocalStrategy.validate', reason: 'Local 策略把提取出的邮箱和密码交给业务层验证。' },
  {
    method: 'AuthService.validateUser',
    reason:
      '对比密码摘要，未知邮箱仍使用 dummy hash 验证。策略成功后，Controller 可从 req.user 取公开用户信息。',
  },
  { method: 'TokenService.issue', reason: '统一签发包含 sub、jti 和有效期的 JWT。' },
  {
    method: 'AuthService.login',
    title: '登录事务',
    reason: '事务内保存新会话的摘要，同时清理请求携带的旧会话和这个用户的过期会话。',
  },
]
const jwt: Step[] = [
  {
    method: 'JwtAuthGuard.handleRequest',
    reason: '受保护路由显式使用 JWT Guard。这个回调处理策略返回的身份或失败。',
  },
  {
    method: 'JwtStrategy.validate',
    reason: 'Passport 校验签名、有效期、issuer 与 audience 后，进入数据库会话校验。',
  },
  {
    method: 'TokenService.validateIdentity',
    reason: '核对 claims、令牌摘要及会话有效期，从数据库身份得到当前用户。',
  },
]
const reading = [
  'auth.controller.ts',
  'guards/local-auth.guard.ts',
  'strategies/local.strategy.ts',
  'auth.service.ts',
  'token.service.ts',
  'strategies/jwt.strategy.ts',
  'auth.module.ts',
]

function Pipeline({ steps, heading }: { steps: Step[]; heading: string }) {
  return (
    <Tabs defaultValue={steps[0].method}>
      <TabsList aria-label={heading} className="h-auto max-w-full flex-wrap justify-start gap-1">
        {steps.map(({ method, title }, i) => (
          <TabsTrigger
            key={method}
            value={method}
            className="max-w-full gap-2 whitespace-normal text-left"
          >
            <span className="font-mono text-xs tabular-nums">{i + 1}</span>
            {title ?? method.split('.')[0]}
          </TabsTrigger>
        ))}
      </TabsList>
      {steps.map(({ method, reason }) => {
        const snippet = records.authSnippets[method]
        return (
          <TabsContent key={method} value={method}>
            <div className="rounded-xl border border-border bg-card p-4">
              <strong className="break-all font-mono text-sm">{method}</strong>
              <div className="mt-1 text-sm text-muted-foreground">{reason}</div>
            </div>
            <Code text={snippet.code} language="ts" label={snippet.path} />
          </TabsContent>
        )
      })}
    </Tabs>
  )
}

export function AuthImplementation() {
  return (
    <>
      <Tabs defaultValue="login">
        <TabsList aria-label="认证请求链路">
          <TabsTrigger value="login">登录管道</TabsTrigger>
          <TabsTrigger value="jwt">鉴权管道</TabsTrigger>
        </TabsList>
        <TabsContent value="login">
          <Pipeline steps={login} heading="登录步骤" />
        </TabsContent>
        <TabsContent value="jwt">
          <Pipeline steps={jwt} heading="鉴权步骤" />
        </TabsContent>
      </Tabs>
      <h3>源码阅读顺序</h3>
      <ol className="grid gap-2 !list-none !p-0 sm:grid-cols-2">
        {reading.map((file, i) => (
          <li
            key={file}
            className="!mt-0 flex min-w-0 items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm"
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent font-mono text-accent-foreground">
              {i + 1}
            </span>
            <FileCode2 size={15} aria-hidden className="shrink-0" />
            <span className="break-all font-mono" title={'apps/api/src/auth/' + file}>
              {file}
            </span>
          </li>
        ))}
      </ol>
      <Disclosure
        className="rounded-xl border border-border bg-card p-4"
        title="自检：为什么登录时要在 Guard 中校验请求体？"
      >
        <div className="mt-3 flex gap-2 text-sm">
          <ArrowRight className="shrink-0" size={17} />
          Local 策略需要先读取邮箱和密码。Controller 参数上的 Pipe 在 Guard 之后执行，所以本项目在
          LocalAuthGuard 中先调用验证逻辑。
        </div>
      </Disclosure>
    </>
  )
}
