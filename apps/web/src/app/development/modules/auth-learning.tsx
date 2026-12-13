import { ArrowRight, Braces, Database, Fingerprint, KeyRound } from 'lucide-react'
import { ArticleFrame } from '../reader/record-article'
import { Code, CodeTabs } from '../reader/code-block'
import { AuthApi, authApis, authErrors, authOpenApi } from './auth-api'
import { AuthDatabase, authTableNames } from './auth-database'
import { AuthFlow } from './auth-flow'
import { AuthImplementation } from './auth-implementation'
import { LearningSection, RelatedLearning } from './learning-ui'

export const authChapters = [
  ['architecture', '架构设计'],
  ['implementation', 'NestJS 实现方案'],
  ['database', '数据库表设计'],
  ['api', 'API 设计'],
  ['verify', '动手验证与排错'],
] as const

const origin = 'http://127.0.0.1:4301/api/v1/auth'
const verification = [
  {
    id: 'login',
    title: '1. 登录',
    text: `curl -i '${origin}/login' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"email":"learner@example.com","password":"YOUR_TEST_PASSWORD"}'\n\n# 使用响应中的 data.accessToken\nTOKEN='ACCESS_TOKEN'`,
  },
  {
    id: 'me',
    title: '2. 当前用户',
    text: `curl -i '${origin}/me' \\\n  -H "Authorization: Bearer $TOKEN"`,
  },
  {
    id: 'logout',
    title: '3. 退出',
    text: `curl -i -X POST '${origin}/logout' \\\n  -H "Authorization: Bearer $TOKEN"`,
  },
  {
    id: 'revoked',
    title: '4. 验证撤销',
    text: `# 复用退出前的令牌，预期 401\ncurl -i '${origin}/me' \\\n  -H "Authorization: Bearer $TOKEN"`,
  },
]

export function AuthLearning() {
  return (
    <>
      <header className="mb-8 rounded-2xl border border-border bg-linear-to-br from-accent/65 to-card p-5 sm:p-7">
        <a
          href="#module-learning"
          className="inline-flex items-center gap-1 text-sm font-medium text-accent-foreground"
        >
          模块学习 <ArrowRight size={14} aria-hidden /> 认证
        </a>
        <div className="mt-4 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-border bg-card text-primary">
            <KeyRound size={21} aria-hidden />
          </span>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">用户登录</h1>
        </div>
        <p className="mt-3 max-w-prose leading-relaxed">
          追踪一次邮箱密码登录，理解 JWT 如何验证用户、数据库如何撤销会话，并用四次请求亲手验证。
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {['Passport Local + JWT', 'HS256 · 365 天', 'Session 摘要撤销', 'IP 限流'].map(
            (label) => (
              <span
                key={label}
                className="rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium"
              >
                {label}
              </span>
            ),
          )}
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {[
            { value: authTableNames.length, label: '核心表', id: 'database', icon: Database },
            { value: authApis.length, label: '认证端点', id: 'api', icon: Braces },
            { value: 7, label: '源码阅读文件', id: 'implementation', icon: Fingerprint },
          ].map(({ value, label, id, icon: Icon }) => (
            <a
              key={id}
              href={'#auth-login/' + id}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm hover:bg-accent"
            >
              <Icon size={17} aria-hidden className="text-primary" />
              <strong className="text-lg">{value}</strong>
              {label}
            </a>
          ))}
        </div>
      </header>
      <ArticleFrame openApi={authOpenApi}>
        <LearningSection
          id="auth-login/architecture"
          title="架构设计"
          description="切换三条时序，观察浏览器、API 和数据库各自承担的步骤。"
        >
          <AuthFlow />
        </LearningSection>
        <LearningSection
          id="auth-login/implementation"
          title="NestJS 实现方案"
          description="选择一个步骤，阅读从源码提取的真实方法。"
        >
          <AuthImplementation />
        </LearningSection>
        <LearningSection
          id="auth-login/database"
          title="数据库表设计"
          description="账号和会话是一对多关系。表字段与外键来自自动生成的目录。"
        >
          <AuthDatabase />
        </LearningSection>
        <LearningSection
          id="auth-login/api"
          title="API 设计"
          description="四个认证接口的请求、成功响应和常见错误示例。"
        >
          <AuthApi />
        </LearningSection>
        <LearningSection
          id="auth-login/verify"
          title="动手验证与排错"
          description="启动 API 后，在同一个终端按顺序执行。示例使用占位凭据，四步预期为 200 → 200 → 204 → 401。"
        >
          <CodeTabs
            label="终端验证步骤"
            examples={verification.map((item) => ({ ...item, language: 'bash' }))}
          />
          <h3>按状态码排查</h3>
          <div className="grid gap-2">
            {authErrors.map((error) => (
              <div
                key={error.code}
                id={'auth-login/error-' + error.code}
                className="rounded-lg border border-border bg-card p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-amber-500/10 px-2 py-0.5 font-mono text-xs text-[var(--docs-warning)]">
                    {error.status}
                  </span>
                  <code>{error.code}</code>
                  <strong className="text-sm">{error.title}</strong>
                </div>
                <div className="mt-1 text-sm">
                  {error.hint} <code>{error.source}</code>
                </div>
              </div>
            ))}
          </div>
          <h3>自动化测试</h3>
          <Code text={'pnpm test:jwt\npnpm test:api\npnpm test:registration'} language="bash" />
          <div className="text-sm text-muted-foreground">
            API 与注册联调需要仓库开发指南中的相关基础服务。
          </div>
        </LearningSection>
        <RelatedLearning
          previous={{ href: '#module-learning', title: '学习索引' }}
          next={{ href: '#knowledge-learning', title: '知识库' }}
        />
      </ArticleFrame>
    </>
  )
}
