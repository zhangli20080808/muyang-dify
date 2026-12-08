'use client'
import { useEffect, useState } from 'react'
import records from '../../generated/development.json'
import styles from './records.module.css'
import { Brand } from '../../components/brand'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
const sections = [
  ['overview', '项目总览'],
  ['database', '数据库与表'],
  ['api', 'API 接口'],
  ['startup', '本地启动'],
  ['architecture', '架构设计'],
  ['progress', '开发过程'],
  ['phase2', '第二期 · 应用与工作流'],
  ['phase3', '第三期 · 工作流执行'],
  ['phase5', '第五期 · 发布与调用'],
  ['phase4', '第四期 · 模型服务'],
  ['ui', '前端 UI 升级'],
] as const
const fieldNotes: Record<string, string> = {
  id: '主键',
  email: '登录邮箱，统一转为小写',
  name: '显示名称',
  passwordHash: 'scrypt 密码摘要',
  createdAt: '创建时间',
  tokenHash: '会话令牌的 SHA-256 摘要',
  userId: '关联 User.id',
  workspaceId: '关联 Workspace.id',
  expiresAt: '会话过期时间',
  role: '空间角色，注册用户为个人空间 owner',
  updatedAt: '最近一次心跳时间',
  startedAt: 'Worker 首次启动时间',
  user: '关联用户',
  workspace: '关联空间',
  sessions: '关联会话',
  memberships: '关联成员记录',
  members: '关联成员记录',
}
const firstStart = `# 在项目根目录执行（有 apps、packages、package.json 的目录）
pnpm install --frozen-lockfile
pnpm setup:env
pnpm infra:up
pnpm db:check
pnpm db:migrate
pnpm db:seed
pnpm dev`
const dailyStart = `# 已完成首次初始化后，日常只需一条命令
pnpm dev`
function Code({ text }: { text: string }) {
  const [copied, setCopied] = useState(false),
    [failed, setFailed] = useState(false)
  return (
    <div className={styles.code}>
      <Button
        variant="ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setFailed(false)
            setTimeout(() => setCopied(false), 1800)
          } catch {
            setFailed(true)
          }
        }}
      >
        {failed ? '请手动选择复制' : copied ? '已复制' : '复制'}
      </Button>
      <pre>{text}</pre>
    </div>
  )
}
export default function Development() {
  const [active, setActive] = useState('overview'),
    [search, setSearch] = useState(''),
    [apiPhase, setApiPhase] = useState('all'),
    [expanded, setExpanded] = useState('User')
  useEffect(() => {
    const sync = () => {
      const id = location.hash.slice(1)
      if (sections.some((s) => s[0] === id)) setActive(id)
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const select = (id: string) => {
    setActive(id)
    setSearch('')
    history.replaceState(null, '', '#' + id)
  }
  const tableList = records.tables.filter((t) =>
    (t.name + t.title + t.description).toLowerCase().includes(search.toLowerCase()),
  )
  const apis = records.apis.filter(
    (a) =>
      (apiPhase === 'all' || String(a.phase) === apiPhase) &&
      (a.method + a.path + a.title).toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <Brand caption="开发记录" />
        <p className={styles.caption}>项目交接与实现档案</p>
        <nav aria-label="开发文档导航">
          {sections.map(([id, label]) => (
            <Button
              variant="ghost"
              key={id}
              aria-current={active === id ? 'page' : undefined}
              onClick={() => select(id)}
              className={active === id ? styles.active : ''}
            >
              {label}
            </Button>
          ))}
        </nav>
        <div className={styles.sidebarBottom}>
          <span>工程、应用与真实运行 · 持续迭代</span>
          <a href="/">返回工作台</a>
        </div>
      </aside>
      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <div className={styles.breadcrumb}>
              项目文档 / {sections.find((x) => x[0] === active)?.[1]}
            </div>
            <h1>{sections.find((x) => x[0] === active)?.[1]}</h1>
            <p>从架构、数据到接口，查看当前版本的真实实现。</p>
          </div>
          <span className={styles.badge}>持续更新</span>
        </header>
        {active === 'ui' && (
          <section>
            <div className={styles.notice}>
              <strong>Tailwind CSS + shadcn/ui · 统一界面与交互</strong>
              <p>登录、工作台、流程编辑和开发文档的设计与验证记录。</p>
              <p>支持浅色、深色和跟随系统，点击品牌旁的主题按钮切换；浏览器会记住选择。</p>
            </div>
            <p>
              <a href="/development/ui-upgrade">独立页面打开 UI 升级记录 →</a>
            </p>
            <Code text={records.uiUpgrade} />
          </section>
        )}
        {active === 'phase5' && <section><a href="/development/phase-5">独立打开第五期（左侧章节切换） →</a><Code text={records.phase5}/></section>}
        {active === 'phase4' && <section><p><a href="/development/phase-4">独立打开模型管理记录 →</a></p><p>2026-12-08：新增 OpenAI Responses / Codex 协议与预设；API 字段增量和升级步骤见下方记录。</p><Code text={records.phase4}/></section>}
        {active === 'phase3' && (
          <section>
            <h2>第三期 · 执行引擎与调试</h2>
            <p>
              启动配置已修复：模型变量仅透传给 API/Worker。更新后需重新运行根目录 pnpm
              dev，再刷新页面或点击“刷新记录”。
            </p>
            <p>
              DeepSeek
              浏览器真实运行、输出展示和刷新后历史恢复已验证；供应商取消、超时及运行中重启仍待验收。
            </p>
            <a href="/development/phase-3">独立页面打开第三期记录</a>
            <Code text={records.phase3} />
          </section>
        )}
        {active === 'phase2' && (
          <section>
            <h2>第二期 · 设计与实现记录</h2>
            <p>
              2026-12-07：登录失效恢复、双窗口冲突、下载保全、确认加载远端、保存传输中断重试已完成浏览器验收。二期核心闭环可进入三期，详见下方最新记录。
            </p>
            <a href="/development/phase-2">在独立页面打开第二期记录</a>
            <p>
              二期已本地分组提交。TypeORM 回归及断网、401 恢复、412
              冲突保全、远端加载已完成历史验收；本轮 UI 改造后的回归单独记载。
            </p>
            <Code text={records.phase2} />
          </section>
        )}
        {active === 'overview' && (
          <>
            <div className={styles.notice}>
              <strong>当前已实现：账号与空间、工作流应用、可视化编辑、真实模型运行。</strong>
              <p>应用支持保存、校验与历史调试；知识库检索、HTTP 执行和发布仍在后续计划中。</p>
            </div>
            <div className={styles.summary}>
              <Button variant="ghost" onClick={() => select('database')}>
                <span>已实现业务表</span>
                <strong>{records.tables.length}</strong>
                <small>查看字段、主键与关联</small>
              </Button>
              <Button variant="ghost" onClick={() => select('api')}>
                <span>已实现 API</span>
                <strong>{records.apis.length}</strong>
                <small>查看请求、认证与返回值</small>
              </Button>
              <Button variant="ghost" onClick={() => select('startup')}>
                <span>本地启动</span>
                <strong>1 条命令</strong>
                <small>首次初始化后日常启动</small>
              </Button>
            </div>
            <h2>先了解这三个部分</h2>
            <div className={styles.rows}>
              <div>
                <strong>PostgreSQL</strong>
                <p>
                  关系型数据库使用 PostgreSQL，业务库为 zhiliu。TypeORM 是 API/Worker 访问
                  PostgreSQL 的 ORM，不是数据库；实际数据保存在 PostgreSQL 持久化卷中。
                </p>
              </div>
              <div>
                <strong>Qdrant</strong>
                <p>
                  向量数据库，服务已接通。目前没有创建业务 Collection；后续知识库阶段才会写入向量。
                </p>
              </div>
              <div>
                <strong>原始文件存储</strong>
                <p>属于知识库阶段的规划，当前尚未实现文档上传及文件管理。</p>
              </div>
            </div>
            <h2>阅读顺序</h2>
            <p>
              第一次接手项目，先阅读“本地启动”，再看“数据库与表”和“API
              接口”；需要理解模块职责时查看“架构设计”。
            </p>
          </>
        )}
        {active === 'database' && (
          <>
            <div className={styles.notice}>
              这里列的是当前 TypeORM 实体对应的业务表，不包含 PostgreSQL 系统表。字段目录来自{' '}
              <code>{records.schemaSource}</code>，不是实时读取数据库中的业务数据。
            </div>
            <h2>连接与存储分工</h2>
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>服务</th>
                    <th>地址</th>
                    <th>用途</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>PostgreSQL / zhiliu</td>
                    <td>
                      <code>127.0.0.1:55432</code>
                    </td>
                    <td>
                      用户 zhiliu；默认 schema 为 public；密码查看本机 .env 中 POSTGRES_PASSWORD
                    </td>
                  </tr>
                  <tr>
                    <td>Qdrant</td>
                    <td>
                      <a href="http://127.0.0.1:56333/dashboard" target="_blank" rel="noreferrer">
                        打开控制台
                      </a>
                    </td>
                    <td>API Key 查看 .env 中 QDRANT_API_KEY。不是通过 PostgreSQL 驱动连接。</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <Code text="jdbc:postgresql://127.0.0.1:55432/zhiliu" />
            <h2>业务表与字段</h2>
            <Input
              className={styles.search}
              aria-label="搜索数据库表"
              placeholder="搜索表名或用途，例如 User、会话"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {tableList.map((t) => (
              <section key={t.name} className={styles.entity}>
                <Button
                  variant="ghost"
                  className={styles.entityHeading}
                  onClick={() => setExpanded(expanded === t.name ? '' : t.name)}
                  aria-expanded={expanded === t.name}
                >
                  <span>
                    <code>{t.name}</code>
                    <strong>{t.title}</strong>
                  </span>
                  <span>{expanded === t.name ? '收起字段' : '查看字段'}</span>
                </Button>
                <p>{t.description}</p>
                {expanded === t.name && (
                  <>
                    <div className={styles.tableWrap}>
                      <table>
                        <thead>
                          <tr>
                            <th>字段</th>
                            <th>类型</th>
                            <th>说明</th>
                            <th>约束 / 关联</th>
                          </tr>
                        </thead>
                        <tbody>
                          {t.fields.map((f) => (
                            <tr key={f.name}>
                              <td>
                                <code>{f.name}</code>
                              </td>
                              <td>
                                {f.type}
                                {f.relation ? ' · 关联属性' : ''}
                              </td>
                              <td>{fieldNotes[f.name] ?? '—'}</td>
                              <td>
                                <code>{f.attributes || '—'}</code>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {t.constraints.length > 0 && (
                      <p>
                        表级约束：<code>{t.constraints.join('；')}</code>
                      </p>
                    )}
                  </>
                )}
              </section>
            ))}
            {!tableList.length && <p role="status">没有匹配的业务表。</p>}
            <p>
              关联属性由 ORM 提供，例如 sessions 和 memberships，不是数据库中实际存储的列。
              <code>typeorm_migrations</code> 是当前迁移记录表；旧数据库可能保留历史{' '}
              <code>_prisma_migrations</code> 表，均不属于业务模型。
            </p>
            <h2>主要关联</h2>
            <Code
              text={
                'User.id ← Session.userId\nUser.id ← WorkspaceMember.userId\nWorkspace.id ← WorkspaceMember.workspaceId\nWorkerHeartbeat 独立记录后台进程心跳'
              }
            />
            <h2>后续计划，尚未建表</h2>
            <p>
              知识库、文档和分段尚未接入。应用、草稿、运行、模型连接、发布版本与应用 API Key 已接入，详见当前表目录。
            </p>
          </>
        )}
        {active === 'api' && (
          <>
            <div className={styles.notice}>
              只列当前控制器中已经实现的端点。控制台使用 Bearer JWT 认证；当前尚未实现对外应用调用
              API。
            </div>
            <Input
              className={styles.search}
              aria-label="搜索 API"
              placeholder="搜索路径、方法或用途"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label>
              按新增阶段查看{' '}
              <NativeSelect value={apiPhase} onChange={(e) => setApiPhase(e.target.value)}>
                <option value="all">全部阶段</option>
                {records.apiPhases.map((phase) => (
                  <option key={phase.id} value={phase.number}>
                    {phase.label}（新增 {phase.count} 个）
                  </option>
                ))}
              </NativeSelect>
            </label>
            <p>
              各期文件只含本期新增接口，不重复以前的接口；请求 Body、路径/查询参数、Bearer
              JWT、ETag/If-Match 和 SSE 已包含在导入文件中。
            </p>
            <p>
              <a href="/openapi/all.json" download>
                下载全量 OpenAPI（按阶段分组）
              </a>{' '}
              ·{' '}
              <a href="/api-guide" target="_blank" rel="noreferrer">
                Apifox 导入指引与调用顺序
              </a>
            </p>
            {records.apiPhases
              .filter(
                (phase) =>
                  (apiPhase === 'all' || String(phase.number) === apiPhase) &&
                  apis.some((a) => a.phase === phase.number),
              )
              .map((phase) => (
                <section key={phase.id}>
                  <h2>
                    {phase.label} · 新增 {phase.count} 个接口
                  </h2>
                  <p>{phase.description}</p>
                  <p>
                    <a href={phase.openapiUrl} download>
                      下载本期 OpenAPI
                    </a>{' '}
                    ·{' '}
                    <a href={phase.openapiUrl} target="_blank" rel="noreferrer">
                      打开导入 URL
                    </a>
                  </p>
                  {apis
                    .filter((a) => a.phase === phase.number)
                    .map((a) => (
                      <section className={styles.entity} key={a.method + a.path}>
                        <div className={styles.apiTitle}>
                          <span className={a.method === 'GET' ? styles.get : styles.post}>
                            {a.method}
                          </span>
                          <code>{a.path}</code>
                        </div>
                        <h3>{a.title}</h3>
                        <dl>
                          <dt>认证与校验</dt>
                          <dd>{a.auth}</dd>
                          <dt>请求内容</dt>
                          <dd>
                            <code>{a.request}</code>
                          </dd>
                          <dt>返回值</dt>
                          <dd>{a.response}</dd>
                        </dl>
                      </section>
                    ))}
                </section>
              ))}
            {!apis.length && <p role="status">没有匹配的接口。</p>}
            <h2>统一响应</h2>
            <Code
              text={
                '// 成功\n{ "data": { "...": "业务内容" }, "requestId": "请求标识" }\n\n// 失败\n{ "error": { "code": "错误码", "message": "错误说明" }, "requestId": "请求标识" }'
              }
            />
            <p>
              注册昵称为 2–40 字，密码为 12–128
              个字符；邮箱统一去空白、转小写。注册会同时创建账号、个人空间与会话，失败时整体回滚。退出登录成功为
              204，无响应体。登录成功返回 accessToken、tokenType、expiresIn（31536000 秒，即 365
              天）和 user；auth/me 只返回
              user，不续期。旧令牌保持原有效期，需要重新登录获取一年期令牌。前端 token
              保存在当前标签页 sessionStorage，关闭标签页后需重新登录。
            </p>
            <p>
              源码：<code>{records.apiSource}</code>。该目录用于阅读，不提供带真实凭证的在线试调用。
            </p>
          </>
        )}
        {active === 'startup' && (
          <>
            <h2>环境准备</h2>
            <p>
              需要 Node.js 22.12.0 或更高的兼容版本、pnpm 10.0.0、已启动的 Docker Desktop 和 Docker
              Compose。先确认：
            </p>
            <Code text={'node --version\npnpm --version\ndocker info\ndocker compose version'} />
            <h2>首次启动</h2>
            <p>
              先进入项目根目录。初始化会生成本机专属的随机口令，不要把 .env.example 的 REPLACE
              当成密码。
            </p>
            <p>如果尚未安装 pnpm，在安装 Node.js 后执行：</p>
            <Code text="npm install --global pnpm@10.0.0" />
            <Code text={firstStart} />
            <div className={styles.rows}>
              <div>
                <strong>setup:env</strong>
                <p>生成本机 .env；已有文件缺少 JWT_SECRET 时补充随机密钥，保留已有口令。</p>
              </div>
              <div>
                <strong>infra:up / db:check / db:migrate</strong>
                <p>
                  启动数据库容器、检查数据库连接和实体映射、应用已提交的迁移。首次拉取镜像需要网络。
                </p>
              </div>
              <div>
                <strong>db:seed / dev</strong>
                <p>
                  创建管理员和默认空间，然后同时启动 Web、API、Worker。重复 seed
                  不覆盖已有密码和权限。
                </p>
              </div>
            </div>
            <h2>日常开发</h2>
            <Code text={dailyStart} />
            <p>
              保持 pnpm dev
              所在终端运行。它会先清理本项目旧进程，再启动或复用数据库依赖、刷新接口目录，最后启动
              Web、API、Worker。代码更新后若依赖或数据库模型变化，再执行
              install、check、migrate；通常不必每天重复初始化。
            </p>
            <h2>打开页面与登录</h2>
            <p>
              <a href="http://localhost:4300" target="_blank" rel="noreferrer">
                打开本地工作台
              </a>
              。当前使用 Passport Local/JWT 认证；接口不再校验 Origin。
            </p>
            <p>
              管理员账号、密码分别查看本机根目录 .env 的 ADMIN_EMAIL、ADMIN_PASSWORD；数据库密码是
              POSTGRES_PASSWORD，两者不同。也可以直接使用页面的“创建账号”注册。
            </p>
            <h2>停止与再次启动</h2>
            <Code
              text={
                '# 在运行 pnpm dev 的终端按 Ctrl+C，或另开终端执行\npnpm dev:stop\n\n# 可选：停止本项目数据库容器（保留数据卷）\npnpm infra:down\n\n# 下次恢复：自动清理旧进程并启动依赖\npnpm dev'
              }
            />
            <p>
              不要额外添加删除数据卷的参数。修改 .env
              内的数据库密码不会自动修改已初始化数据库的密码，seed 也不会重置已有应用账号密码。
            </p>
            <h2>检查服务是否正常</h2>
            <Code
              text={
                'curl http://127.0.0.1:4301/api/v1/health/ready\n\ndocker compose --env-file .env -f infra/compose.dev.yml ps'
              }
            />
            <p>
              预期返回 status 为 ready，postgres、qdrant、worker 均为 true；缺少 Worker 也会返回
              503。
            </p>
            <h2>常见问题</h2>
            <p>
              若启动停在 infra:up：现在会先检查 Docker 引擎（10 秒超时），再执行 Compose（180
              秒超时，每 10 秒提示进度）。docker info 也卡住时，检查并重启 Docker Desktop 后重新运行
              pnpm dev；重启会中断其他项目容器。超时不会删除数据卷，但容器可能部分启动。
            </p>
            <div className={styles.rows}>
              <div>
                <strong>DataGrip 提示密码错误</strong>
                <p>
                  先确认端口是 55432，用户与库名为 zhiliu；本机 5432
                  可能属于另一个项目。密码从当前项目 .env 查看。
                </p>
              </div>
              <div>
                <strong>端口占用 / EADDRINUSE</strong>
                <p>
                  pnpm dev 会先停止本项目的旧服务，也可单独执行 pnpm
                  dev:stop。若其他项目占用端口，清理命令会中止并提示进程，不会自动终止它。清理脚本支持
                  macOS/Linux，需要 ps 和 lsof。
                </p>
              </div>
              <div>
                <strong>登录返回 401 / JWT_SECRET 缺失</strong>
                <p>
                  先执行 pnpm setup:env 确保根目录 .env 含 JWT_SECRET，再重新运行 pnpm dev。Turbo 的
                  globalPassThroughEnv 必须包含 JWT_SECRET。Apifox 受保护接口携带 Authorization:
                  Bearer 加完整令牌；登录 Body 使用 email/password。
                </p>
              </div>
              <div>
                <strong>Qdrant 镜像下载失败</strong>
                <p>
                  当前使用官方 GHCR 镜像 ghcr.io/qdrant/qdrant/qdrant:v1.16.2；检查到 GHCR
                  的网络连接后再执行 infra:up。当前开发配置使用 linux/amd64，Apple Silicon
                  通过兼容模式运行。
                </p>
              </div>
              <div>
                <strong>TypeORM 连接或实体映射失败</strong>
                <p>
                  若启动出现 Reflect.getMetadata / PrimaryColumn 错误，确认 API/Worker 的 dev 命令是
                  tsx watch --tsconfig ../../tsconfig.json src/main.ts，并从根目录执行 pnpm dev。
                </p>
                <p>
                  确认 install、infra:up 和 db:check 已执行，并使用本项目的 Node/pnpm
                  版本。不要复制其他机器的 node_modules。
                </p>
              </div>
            </div>
            <h2>交付前检查</h2>
            <Code
              text={
                'pnpm typecheck\npnpm test\npnpm test:jwt\npnpm build\n\n# 依赖服务运行后，在临时端口验证完整 API\npnpm test:api\n\n# 验证旧进程清理（使用临时测试进程）\nnode --test scripts/stop-dev.test.mjs scripts/infra-up.test.mjs'
              }
            />
            <p>
              注册测试会创建并清理测试账号，连续运行可能触发每分钟 10 次的注册限速。test:persistence
              会重启本项目 PostgreSQL，只在可以接受短暂中断时手动运行。
            </p>
          </>
        )}
        {active === 'architecture' && (
          <>
            <h2>Monorepo 分工</h2>
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>目录</th>
                    <th>职责</th>
                    <th>当前状态</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['apps/web', '页面、登录注册、工作台、开发记录', '已实现基础页面'],
                    [
                      'apps/api',
                      '统一业务接口、JWT 认证与权限检查',
                      `${records.apis.length} 个已编写端点，迁移执行情况以本机数据库为准`,
                    ],
                    ['apps/worker', '独立后台处理进程', '本期只有心跳'],
                    ['packages/database', '唯一数据库模型、迁移和初始化', '已实现'],
                    ['packages/security', '密码摘要、令牌随机值与摘要', '已实现'],
                    ['packages/config', '服务端环境变量校验', '已实现'],
                    ['packages/contracts', '前后端共享类型', '已实现基础类型'],
                  ].map((x) => (
                    <tr key={x[0]}>
                      {x.map((c, i) => (
                        <td key={i}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h2>请求和数据流</h2>
            <Code
              text={
                '浏览器 → Web 同源代理 → NestJS API → PostgreSQL\n                               ↘ Qdrant 连接检查\n后台 Worker → PostgreSQL 心跳记录'
              }
            />
            <p>
              数据库使用独立持久化卷。前端不能直接访问数据库或签名密钥；请求通过 Authorization 携带
              JWT，数据库只存令牌摘要，注销后立即撤销。
            </p>
            <h2>后续扩展</h2>
            <p>
              后续增加工作流协议、执行引擎、模型接入、知识库处理、Qdrant
              检索、任务队列与版本发布。当前不将未实现的模块目录计入已完成能力。
            </p>
          </>
        )}
        {active === 'progress' && (
          <>
            <h2>第一期 · 工程与数据基础</h2>
            <span className={styles.status}>功能与接口已验证 · 浏览器视觉待验</span>
            <div className={styles.rows}>
              <div>
                <strong>cb44208 · 初始化</strong>
                <p>Monorepo、PostgreSQL/Qdrant、迁移、管理员、登录、空间权限和 Worker 心跳。</p>
              </div>
              <div>
                <strong>76f9a70 · 注册闭环</strong>
                <p>
                  注册 → 创建个人空间 → 自动登录 → 注销 → 再次登录。重复邮箱与并发回滚检查通过。
                </p>
              </div>
              <div>
                <strong>当前更新 · 开发记录网页</strong>
                <p>
                  左侧栏目导航，数据库字段目录、已实现接口、首次/日常启动与架构说明。数据库与接口目录由源码生成。
                </p>
              </div>
            </div>
            <h2>后续阶段</h2>
            <ol className={styles.roadmap}>
              <li>第二期：应用管理与工作流编辑。</li>
              <li>第三期：流程执行、分支与调试事件。</li>
              <li>第四期：模型调用与知识库入库检索。</li>
              <li>第五期：发布版本与开放 API（已实现，验收见第五期记录）。</li>
              <li>第六期：部署、恢复与完整验收。</li>
            </ol>
            <h2>更新记录的方法</h2>
            <p>
              每期继续保留独立在线页面和仓库记录，网页作为日常阅读入口。修改数据库模型或控制器后，根目录运行
              pnpm dev / pnpm build 会自动刷新数据库和接口目录，也可单独执行：
            </p>
            <Code text="pnpm docs:generate" />
            <p>
              <a
                href="https://chatgpt.com/space/page_5c58ed5b8f148191a1ea059d368ee4dd"
                target="_blank"
                rel="noreferrer"
              >
                在线项目总览
              </a>{' '}
              ·{' '}
              <a
                href="https://chatgpt.com/space/page_285b0a1f74fc81919db6c1f0b5684393"
                target="_blank"
                rel="noreferrer"
              >
                第一期在线记录
              </a>
            </p>
          </>
        )}
        <footer className={styles.footer}>
          代码与运行结果是最终依据 · 页面不展示本机密码、API Key 或业务数据
        </footer>
      </main>
    </div>
  )
}
