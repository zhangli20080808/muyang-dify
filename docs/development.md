# 本地开发与故障排查

更新：2026-12-06。命令均在仓库根目录执行。

## 环境与首次初始化

使用 Node.js >=22.12.0、pnpm 10.0.0；macOS/Linux 需要 ps、lsof，Docker Desktop/Engine 与 Compose 需可用。

```sh
pnpm install --frozen-lockfile
pnpm setup:env
pnpm infra:up
pnpm db:check
pnpm db:migrate
pnpm db:seed
pnpm dev
```

setup:env 创建本机随机口令。已有 .env 缺少 JWT_SECRET 时只补充独立随机签名密钥，保留原有配置。db:seed 创建管理员和默认空间，重复执行不会重置已有密码和权限。管理员凭证使用 .env 中 ADMIN_EMAIL/ADMIN_PASSWORD，数据库使用 POSTGRES_PASSWORD；不要混用或提交 .env。

## 日常启动和停止

```sh
pnpm dev
```

执行顺序：dev:stop 清理本项目旧 Web/API/Worker、监听子进程及 Turbo 后台进程 → infra:up 启动或复用数据库依赖 → docs:generate 刷新数据库/API 目录 → dotenv 加载根目录 .env → Turbo 启动 Web、API、Worker。日常无需额外运行 infra:up，也不自动重复迁移或 seed。

```sh
# 单独停止应用进程，保留数据库容器
pnpm dev:stop

# 可选：停止项目数据库容器并保留持久化数据
pnpm infra:down

# 再次启动，包括恢复数据库依赖
pnpm dev
```

也可在启动终端按 Ctrl+C。清理只终止确认属于当前项目的进程，并保护当前命令的祖先进程；若其他项目占用应用端口，则提示进程并中止启动。不会按端口盲目终止其他项目。PostgreSQL、Qdrant 的端口冲突需检查 Compose 输出；不要误关其他容器。

修改依赖后执行 install；修改数据库模型后按已提交迁移执行 check/migrate。修改 .env 后重新运行 pnpm dev，旧进程不会自动重新加载环境。

## 端口和健康检查

| 服务       | 默认地址/端口                          |
| ---------- | -------------------------------------- |
| Web        | http://localhost:4300                  |
| API        | http://127.0.0.1:4301，API_PORT 可配置 |
| PostgreSQL | 127.0.0.1:55432，库名/用户 zhiliu      |
| Qdrant     | 127.0.0.1:56333                        |
| Worker     | 无 HTTP 端口，通过数据库心跳检查       |

开发记录：http://localhost:4300/development。浏览器和 Apifox 可通过 Web 的 /api/v1 代理访问 API。

```sh
curl http://127.0.0.1:4301/api/v1/health/live
curl http://127.0.0.1:4301/api/v1/health/ready
docker compose --env-file .env -f infra/compose.dev.yml ps
```

live 返回 200 表示 API 已启动；ready 只有 postgres、qdrant、worker 均为 true 才返回 200，否则返回 503 degraded。若修改 API_PORT，相应替换检查地址。

## 认证调试

1. POST http://localhost:4300/api/v1/auth/login，JSON Body 为 email、password。
2. 从成功响应 data.accessToken 取得完整令牌。
3. 受保护接口添加 Authorization: Bearer 加空格及完整令牌；Apifox 也可直接选择 Auth → Bearer Token 并仅填令牌。
4. GET /api/v1/auth/me，无 Params/Body，返回 data.user，不签发新 token。
5. POST /api/v1/auth/logout，无 Body，成功为 204 No Content，无响应体；同一令牌再次访问受保护接口返回 401。

Passport Local 验证邮箱密码，JWT 策略校验签名、有效期、issuer/audience 和数据库撤销状态。新令牌有效期为 365 天（31536000 秒）；此前令牌的到期时间不会自动延长，需要重新登录获取新令牌。不需要旧 Cookie、Origin、自定义 token 请求头或 CSRF。前端 token 存在当前标签页 sessionStorage，关闭标签页后需重新登录；一年有效期不等于跨标签页/关闭浏览器永久保存登录。

## 常见问题

- JWT_SECRET 缺失：执行 pnpm setup:env，确认根目录 .env 有该变量，turbo.json 的 globalPassThroughEnv 也包含 JWT_SECRET；重新运行 pnpm dev。仅在 .env 添加变量而未允许 Turbo 透传，会导致 API/Worker 收不到配置。
- 401：检查 Bearer 格式、令牌是否已注销或过期；登录使用 email/password，错误码 INVALID_CREDENTIALS 表示账号密码不匹配。
- EADDRINUSE：pnpm dev 会自动清理本项目旧进程；若仍提示其他进程占用，核对归属后手动处理。
- DataGrip 密码错误：确认使用本项目 55432 端口。修改 .env 不会改变已经初始化的数据库密码；seed 也不重置应用账号密码。
- Qdrant 拉取失败：检查到 ghcr.io 的网络；项目开发镜像使用 linux/amd64，在 Apple Silicon 兼容运行。
- TypeORM 连接或实体映射失败：执行 install、db:check，不复制其他机器的 node_modules。

## 验证与文档

```sh
pnpm typecheck
pnpm test
pnpm test:jwt
pnpm build

# 依赖服务启动后，在临时端口验证实际 API/数据库链路
pnpm test:api

# 临时测试进程，不影响正在运行的开发服务
node --test scripts/stop-dev.test.mjs scripts/infra-up.test.mjs

pnpm docs:generate
```

JWT 测试使用 Nest TestingModule 验证 Passport 的真实 HTTP 鉴权链路；API 集成测试创建并清理专属账号和空间。test:integration/test:registration 可单独针对已启动 API 执行；test:persistence 会重启 PostgreSQL，仅在允许短暂中断时手动运行。

启动、认证和接口改动必须同步更新本指南、README、API 说明、相关阶段记录和开发网页；规则见 [项目约定](../AGENTS.md)。

## 第二期开发进度（2026-12-06）

已编写 Apps/Workflows NestJS 模块、共享工作流协议、App 与 WorkflowDraft 增量迁移。新增 9 个接口，采用现有 Bearer JWT 和空间角色校验，草稿保存使用 If-Match 防止覆盖。已接入应用工作台与 XYFlow 编辑器；增量迁移已应用，接口集成检查通过。详见 [第二期记录](phases/02-apps-workflow-editor.md)。

数据库启动后执行 `pnpm db:check`、`pnpm db:migrate`；协议测试 `pnpm test:workflow-schema`，临时端口 API 集成检查 `pnpm test:workflows`。不需要重新 seed，不会重置现有账号。开发记录网页新增第二期入口，表与接口由源码生成。

启动依赖时 `pnpm infra:up` 会先检查 Docker 引擎（10 秒超时），再执行 Compose up -d（最多等待 180 秒，每 10 秒提示进度）。截图若停在 infra:up，先检查 Docker Desktop 和 `docker info`；引擎无响应需重启 Docker Desktop 后再次执行 `pnpm dev`，重启会暂时中断其他项目容器。Compose 超时只终止等待命令，容器可能部分启动，不删除容器或数据卷。命令完成不代表全部依赖健康，继续通过 health/ready 检查。

前端访问 `/` 创建应用后进入 `/w/{workspaceId}/apps/{appId}/workflow`。支持自动/手动保存、校验、撤销重做、只读、失败重试及冲突保全。已在浏览器验证创建、配置、保存和刷新恢复；窄屏与异常浏览器交互待人工验收。本期不执行流程。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

## 开发装饰器配置

API 和 Worker 的开发脚本固定使用 `tsx watch --tsconfig ../../tsconfig.json src/main.ts`，让共享实体按根配置的 experimentalDecorators 编译。不要省略配置路径，也不要把 watch 放在 --tsconfig 参数后，否则可能按新版装饰器编译或把 watch 当作文件，导致启动失败。验证启动必须实际执行根目录 pnpm dev，同时检查 Web、API 和 Worker，不能只以根目录集成测试或生产构建替代。

2026-12-06 提交验收补充：TypeORM 版本的类型、认证回归及二期 API 检查已重新通过。浏览器已确认窄屏无横向溢出、Cmd+S、412 本地保留及离开确认；断网、401 恢复与确认加载远端后的最终结果尚未验收。三期真实执行目前仅为方案草案，详见 docs/phases/03-workflow-execution-plan.md。

2026-12-07：二期登录失效恢复、双编辑器冲突、JSON 保全、确认加载远端和保存传输中断重试已在浏览器完成。加载远端改为页面确认弹窗。临时验收代理见 tests/manual/transport-proxy.mjs（fail / recover / quit），不启停主服务；详见二期阶段记录。可进入三期设计，尚未调用真实模型。


## 第三期执行链路（2026-12-07）

已增加独立执行引擎、WorkflowRun/WorkflowNodeRun/WorkflowRunEvent 三表、运行 API、Worker 队列和编辑器测试运行面板。支持开始/大模型/条件/结束节点、不可变快照、SSE 文本与节点事件、取消、历史记录和 Token 用量。HTTP、Knowledge 执行及发布尚未接入。

首个服务采用 DeepSeek，服务端默认 MODEL_BASE_URL=https://api.deepseek.com、MODEL_IDS=deepseek-flash。请将新密钥仅放本机 .env 的 MODEL_API_KEY，不提交、不发聊天。配置后由使用者重启 API 与 Worker；数据库只需 pnpm db:migrate，不必重新 seed。pnpm model:check 是实际服务连通检查，未配置时明确退出；pnpm test:engine 和 pnpm test:execution 使用测试服务验证内部链路。

详细协议、字段、接口和已通过/未验收项见 docs/phases/03-workflow-execution.md，网页 /development/phase-3。当前真实 DeepSeek 调用和浏览器运行全链路仍未验收，不能将 fixture 成功当成真实生成成功。

2026-12-07 模型配置更新：DeepSeek 密钥已仅写入本机 .env；pnpm model:check 真实连通成功（输入 13 Token、输出 1 Token）。现有 API/Worker 需由使用者重新启动加载配置，浏览器完整运行链路仍待验收。详情见三期记录；不要提交或展示 .env。

2026-12-07 启动修复：MODEL_* 需要经 Turbo 显式透传给 API/Worker。已修复 turbo.json 并通过独立端口实际验证。更新后请在项目根目录重新运行 pnpm dev，不能只依赖 tsx 自动重载；编辑器“刷新记录”会同时更新模型配置状态。配置回归命令：pnpm test:model-env。


## 按阶段导入 Apifox（2026-12-07）

开发记录 `/development#api` 已按引入阶段分组：一期新增 8 个、二期新增 9 个、三期新增 6 个。阶段文件仅包含本期新增接口，不重复前期接口。首次可导入全量文件，后续按阶段增量导入。

- 一期：`http://localhost:4300/openapi/phase-01.json`（认证、工作空间、健康检查）。
- 二期：`http://localhost:4300/openapi/phase-02.json`（应用、草稿、校验）。
- 三期：`http://localhost:4300/openapi/phase-03.json`（模型、运行、取消、SSE）。
- 全量：`http://localhost:4300/openapi/all.json`。

文件下载位于 apps/web/public/openapi；逐期清单位于 docs/api；操作指引 `/api-guide`。执行 `pnpm docs:generate` 更新目录、Markdown 清单与 OpenAPI，执行 `pnpm test:openapi` 检查路由覆盖、分期唯一性、引用、认证和关键契约。请求 Schema 从 API Zod 定义转换，业务图校验/权限仍以服务端为准；导入文件中没有真实 JWT、模型密钥或账号密码。

Apifox 导入后先用一期登录获取 accessToken 并配置 Bearer JWT。草稿 PUT 使用读草稿响应的 ETag 原样填 If-Match；运行 POST 使用最新 revision；SSE 使用 Bearer JWT 和 after 游标。URL 已带 /api/v1，不能再把 /api/v1 重复添加到服务地址。当前没有在 Apifox 客户端实际执行导入验收。


## 前端样式与组件维护（2026-12-07）

依赖由 pnpm-lock.yaml 锁定，更新依赖后执行 pnpm install --frozen-lockfile。Tailwind CSS v4 通过 apps/web/postcss.config.mjs 接入，shadcn/ui 的 Radix 组件源码在 apps/web/src/components/ui；主题与基础样式在 globals.css，业务 CSS 按页面隔离。不要重新初始化 Next.js 工程或用全局 button/aside/header 规则覆盖所有组件。组件更新须审阅本地差异，保留中文无障碍标签及现有主题。

启动仍为 pnpm dev；进入应用编辑器后在右侧“测试运行”标签执行已保存草稿，窄屏从“配置”打开抽屉。组件及实测记录见 docs/phases/03-ui-upgrade.md、网页 /development/ui-upgrade。生产构建验证应使用隔离目录，避免占用正在运行服务的 .next。


## 浅色与深色主题（2026-12-07）

主题使用 next-themes，入口位于品牌旁和工作台／编辑器顶部。默认跟随系统，偏好保存在本浏览器 zhiliu-theme，不进入数据库。样式变量见 globals.css；新增组件须使用语义颜色，避免写死白底黑字。XYFlow 随 resolvedTheme 切换，不能为了换肤重新安装草稿或重置编辑状态。升级依赖后执行 pnpm install --frozen-lockfile，启动仍为 pnpm dev。


## 模型连接与首次升级（2026-12-07）

先执行 pnpm install --frozen-lockfile、pnpm setup:env、pnpm db:migrate，保留原数据。新增 MODEL_ENCRYPTION_KEY 仅写本机 .env，API/Worker 都需重启一次加载。工作台进入“模型服务”，添加连接并测试，在节点选择连接与模型。MODEL_ALLOWED_HOSTS 默认 api.deepseek.com,api.openai.com，新增其他域名由部署者批准并重启；仅 HTTPS，不支持本地 HTTP。主密钥需私下备份，改变后原连接不能解密。测试 pnpm test:models 默认离线；LIVE_MODEL_TEST=true pnpm test:models 会真实调用供应商并产生少量费用。配置更新后 pnpm test:model-env 检查透传。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL_* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

## 第五期：发布与业务调用（2026-12-08）

已实现不可变发布快照、空间成员使用页、固定版本应用 API Key、数据库原子限流和撤销。当前为 13 张业务表、39 个接口；第五期新增 12 个，Apifox 导入 `/openapi/phase-05.json`，前期接口仍沿用。新表 WorkflowRelease、AppApiKey；App 增加 publishedReleaseId，WorkflowRun 增加 releaseId/apiKeyId/source。增量迁移保留数据，不重新 seed。

操作：`pnpm install --frozen-lockfile` → `pnpm db:migrate` → 由使用者重启 API/Worker/前端。工作台或编辑器进入“发布与 API”，发布已保存草稿；空间成员通过 `/w/{workspaceId}/apps/{appId}/use` 使用；管理员签发应用 Key 后业务系统 POST `/api/v1/invoke/apps/{appId}/runs`，再 GET 同路径 `/{runId}` 查询。成员页使用 JWT，业务接口使用独立应用 Key，不接受 JWT。

本期先用已有 DeepSeek，OpenAI 验收暂缓。发布只冻结流程定义，不冻结服务端模型凭据。停止发布/归档阻止新调用，已经接受的任务继续执行。API Key 默认 90 天、20 次成功创建/分钟，可撤销且明文仅签发时显示一次。成员页展示本人历史，管理权限与更多限制见 [第五期记录](phases/05-publications.md)（网页 `/development/phase-5`）。测试 `pnpm test:publications` 默认不调用模型；`LIVE_PUBLISH_TEST=true pnpm test:publications` 会真实调用 DeepSeek。验证结论以阶段记录为准。

## 模型标识与连接排查（2026-12-08）

OpenAI 网页预设更新为 `gpt-6.1-sol`（Responses），对应本机 Codex 默认配置且在此 API 项目模型目录可见；不能把本机默认配置视为当前会话实际路由证明。原 gpt-5.3-codex 是此前选定的接入目标，不是协议限制，也不保证与 Codex 客户端相同。客户端登录额度与 API 项目额度需分别核对，改模型不能修复余额不足；本轮未调用 OpenAI 生成。

DeepSeek 当前官方标识 `deepseek-flash`、地址 `https://api.deepseek.com`。默认空间网页连接失败原因为其密钥与已验证可用的本机环境密钥不同，供应商 GET /models 返回 401 authentication_error。已从现有服务端凭据重新加密写入该连接，原值不回显；模型名无需修改。Chat Completions 适配器现在将供应商 401 映射为 MODEL_AUTHENTICATION_FAILED，页面提示检查密钥，而非笼统连接失败。数据库连接的密钥和目录更新无需重启，错误提示代码需由使用者加载新版 API/前端；不启停用户服务。

官方参考：[DeepSeek 首次调用与模型标识](https://api-docs.deepseek.com/)、[Codex 认证](https://developers.openai.com/codex/auth/)。修复后的实际验证结果见四期记录。
