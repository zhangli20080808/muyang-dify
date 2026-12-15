import styles from '../records.module.css'

import { Code } from '../reader/code-block'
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

export function StartupSection() {
  return (
    <>
      <h2>环境准备</h2>
      <p>
        需要 Node.js 22.12.0 或更高的兼容版本、pnpm 10.0.0、已启动的 Docker Desktop 和 Docker
        Compose。先确认：
      </p>
      <Code text={'node --version\npnpm --version\ndocker info\ndocker compose version'} />
      <h2>首次启动</h2>
      <p>
        先进入项目根目录。初始化会生成本机专属的随机口令，不要把 .env.example 的 REPLACE 当成密码。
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
          <p>启动数据库容器、检查数据库连接和实体映射、应用已提交的迁移。首次拉取镜像需要网络。</p>
        </div>
        <div>
          <strong>db:seed / dev</strong>
          <p>
            创建管理员和默认空间，然后同时启动 Web、API、Worker。重复 seed 不覆盖已有密码和权限。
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
        从工作台进入全栈学习，按专题读源码并在当前项目验证。打开 <a href="/learn">学习页面</a>
        。在章节底部保存笔记或标记待复习。新建 AI
        对话、知识库问答或图书查询应用，配置后测试、发布，再从使用应用追问。上线前阅读
        docs/deployment.md。
      </p>
      <p>
        <a href="http://localhost:4300" target="_blank" rel="noreferrer">
          打开本地工作台
        </a>
        。当前使用 Passport Local/JWT 认证；接口不再校验 Origin。
      </p>
      <p>
        管理员账号、密码分别查看本机根目录 .env 的 ADMIN_EMAIL、ADMIN_PASSWORD；数据库密码是
        POSTGRES_PASSWORD，两者不同。也可以直接使用页面的“创建账号”注册。本地开发可在
        apps/web/.env.local 配置 NEXT_PUBLIC_DEV_LOGIN_PASSWORD 预填密码，修改后重启
        Web；该值会暴露给浏览器，生产环境不读取。
      </p>
      <h2>停止与再次启动</h2>
      <Code
        text={
          '# 在运行 pnpm dev 的终端按 Ctrl+C，或另开终端执行\npnpm dev:stop\n\n# 可选：停止本项目数据库容器（保留数据卷）\npnpm infra:down\n\n# 下次恢复：自动清理旧进程并启动依赖\npnpm dev'
        }
      />
      <p>
        不要额外添加删除数据卷的参数。修改 .env 内的数据库密码不会自动修改已初始化数据库的密码，seed
        也不会重置已有应用账号密码。
      </p>
      <h2>检查服务是否正常</h2>
      <Code
        text={
          'curl http://127.0.0.1:4301/api/v1/health/ready\n\ndocker compose --env-file .env -f infra/compose.dev.yml ps'
        }
      />
      <p>
        预期返回 status 为 ready，postgres、qdrant、worker 均为 true；缺少 Worker 也会返回 503。
      </p>
      <h2>常见问题</h2>
      <p>
        若启动停在 infra:up：现在会先检查 Docker 引擎（10 秒超时），再执行 Compose（180 秒超时，每
        10 秒提示进度）。docker info 也卡住时，检查并重启 Docker Desktop 后重新运行 pnpm
        dev；重启会中断其他项目容器。超时不会删除数据卷，但容器可能部分启动。
      </p>
      <div className={styles.rows}>
        <div>
          <strong>DataGrip 提示密码错误</strong>
          <p>
            先确认端口是 55432，用户与库名为 zhiliu；本机 5432 可能属于另一个项目。密码从当前项目
            .env 查看。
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
            globalPassThroughEnv 必须包含 JWT_SECRET。Apifox 受保护接口携带 Authorization: Bearer
            加完整令牌；登录 Body 使用 email/password。
          </p>
          <p>
            页面上遇到 401
            会跳到登录页，登录后回到原页面。新标签页没有当前标签页的登录态，从新标签页打开知识库曾因此报
            401；站内入口（如编辑器知识节点里的“管理知识库”）已统一为同标签页跳转。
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
            若启动出现 Reflect.getMetadata / PrimaryColumn 错误，确认 API/Worker 的 dev 命令是 tsx
            watch --tsconfig ../../tsconfig.json src/main.ts，并从根目录执行 pnpm dev。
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
  )
}
