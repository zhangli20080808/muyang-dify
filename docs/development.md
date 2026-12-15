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

Passport Local 验证邮箱密码，JWT 策略校验签名、有效期、issuer/audience 和数据库撤销状态。新令牌有效期为 365 天（31536000 秒）；此前令牌的到期时间不会自动延长，需要重新登录获取新令牌。不需要旧 Cookie、Origin、自定义 token 请求头或 CSRF。前端 token 存在当前标签页 sessionStorage，关闭标签页后需重新登录；一年有效期不等于跨标签页/关闭浏览器永久保存登录。未登录或登录失效时访问 `/w/...` 空间页面会跳到登录页，登录后返回原页面；`next` 只接受站内 `/w/` 路径，其他地址会被忽略。

## 常见问题

- JWT_SECRET 缺失：执行 pnpm setup:env，确认根目录 .env 有该变量，turbo.json 的 globalPassThroughEnv 也包含 JWT_SECRET；重新运行 pnpm dev。仅在 .env 添加变量而未允许 Turbo 透传，会导致 API/Worker 收不到配置。
- 401：检查 Bearer 格式、令牌是否已注销或过期；登录使用 email/password，错误码 INVALID_CREDENTIALS 表示账号密码不匹配。页面上遇到 401 会跳到登录页，登录后回到原页面。新标签页不带当前标签页的登录态，曾导致从新标签页打开知识库时报 401；站内入口（如编辑器知识节点里的「管理知识库」）已统一为同标签页跳转。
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

2026-12-07 启动修复：MODEL\_\* 需要经 Turbo 显式透传给 API/Worker。已修复 turbo.json 并通过独立端口实际验证。更新后请在项目根目录重新运行 pnpm dev，不能只依赖 tsx 自动重载；编辑器“刷新记录”会同时更新模型配置状态。配置回归命令：pnpm test:model-env。

## 按阶段导入 Apifox（2026-12-07）

开发记录 `/development#api` 已按引入阶段分组：一期新增 8 个、二期新增 9 个、三期新增 6 个。阶段文件仅包含本期新增接口，不重复前期接口。首次可导入全量文件，后续按阶段增量导入。

- 一期：`http://localhost:4300/openapi/phase-01.json`（认证、工作空间、健康检查）。
- 二期：`http://localhost:4300/openapi/phase-02.json`（应用、草稿、校验）。
- 三期：`http://localhost:4300/openapi/phase-03.json`（模型、运行、取消、SSE）。
- 全量：`http://localhost:4300/openapi/all.json`。

文件下载位于 apps/web/public/openapi；逐期清单位于 docs/api；操作指引 `/api-guide`。执行 `pnpm docs:generate` 更新目录、Markdown 清单与 OpenAPI，执行 `pnpm test:openapi` 检查路由覆盖、分期唯一性、引用、认证和关键契约。请求 Schema 从 API Zod 定义转换，业务图校验/权限仍以服务端为准；导入文件中没有真实 JWT、模型密钥或账号密码。

Apifox 导入后先用一期登录获取 accessToken 并配置 Bearer JWT。草稿 PUT 使用读草稿响应的 ETag 原样填 If-Match；运行 POST 使用最新 revision；SSE 使用 Bearer JWT 和 after 游标。URL 已带 /api/v1，不能再把 /api/v1 重复添加到服务地址。当前没有在 Apifox 客户端实际执行导入验收。

### Apifox 模型两列映射

Apifox 的“中文名”读取 JSON Schema 的 title，“说明”读取 description，两者必须同时存在。components.schemas 中的顶层模型、嵌套 properties、数组条目及联合类型分支均由生成器补齐。手写响应由 api-catalog.mjs 的字段说明表及 documented/obj 统一输出；Zod 字段先用 describe 提供说明，converted() 再按说明中第一个中文逗号/冒号/分号前的短语截取最多 8 字作为 title，不合适时使用 Schema名.属性名 映射兜底。显式中文名为 2–8 个汉字的名词短语，无句号。引用字段使用 allOf 包装，避免 OpenAPI 3.0 忽略 $ref 相邻的说明。

执行 node scripts/check-openapi-metadata.mjs 会检查全量文件的 title/description 和参数说明缺失数为 0，并打印 Login、App 的完整 JSON；pnpm test:openapi 继续运行原有契约测试。该检查验证导出内容，不代表已在 Apifox 客户端完成实际导入；导入后两列的显示请以客户端结果为准。

2026-12-07 补齐请求源头与参数说明：工作流节点、连线、输入输出、引用及节点配置均在 Zod 源字段使用 describe；查询字段的 describe 放在 optional/default 之后。查询参数同时设置参数级 description，路径参数说明给出空间、应用、运行标识的获取方式。手写响应的标量使用工厂返回独立对象，字段中文名/说明由 documented/obj 合并，不污染跨字段复用的类型。修改仅涉及元数据，不调整校验、枚举、必填、默认值或可空规则；生成物仍仅通过 pnpm docs:generate 更新。

## 前端样式与组件维护（2026-12-07）

依赖由 pnpm-lock.yaml 锁定，更新依赖后执行 pnpm install --frozen-lockfile。Tailwind CSS v4 通过 apps/web/postcss.config.mjs 接入，shadcn/ui 的 Radix 组件源码在 apps/web/src/components/ui；主题与基础样式在 globals.css，业务 CSS 按页面隔离。不要重新初始化 Next.js 工程或用全局 button/aside/header 规则覆盖所有组件。组件更新须审阅本地差异，保留中文无障碍标签及现有主题。

启动仍为 pnpm dev；进入应用编辑器后在右侧“测试运行”标签执行已保存草稿，窄屏从“配置”打开抽屉。组件及实测记录见 docs/phases/03-ui-upgrade.md、网页 /development/ui-upgrade。生产构建验证应使用隔离目录，避免占用正在运行服务的 .next。

## 浅色与深色主题（2026-12-07）

主题使用 next-themes，入口位于品牌旁和工作台／编辑器顶部。默认跟随系统，偏好保存在本浏览器 zhiliu-theme，不进入数据库。样式变量见 globals.css；新增组件须使用语义颜色，避免写死白底黑字。XYFlow 随 resolvedTheme 切换，不能为了换肤重新安装草稿或重置编辑状态。升级依赖后执行 pnpm install --frozen-lockfile，启动仍为 pnpm dev。

### 页面操作反馈（2026-12-07）

业务按钮操作使用顶部居中的全局消息显示结果，失败同时保留页内错误。手动保存会提示进行中，自动保存成功仅更新保存状态，执行任务入队与执行完成分别提示。消息组件规范见 apps/web/src/components/ui/README.md，开发记录网页 /development/ui-upgrade 同步展示本轮说明。

## 模型连接与首次升级（2026-12-07）

先执行 pnpm install --frozen-lockfile、pnpm setup:env、pnpm db:migrate，保留原数据。新增 MODEL_ENCRYPTION_KEY 仅写本机 .env，API/Worker 都需重启一次加载。工作台进入“模型服务”，添加连接并测试，在节点选择连接与模型。MODEL_ALLOWED_HOSTS 默认 api.deepseek.com,api.openai.com，新增其他域名由部署者批准并重启；仅 HTTPS，不支持本地 HTTP。主密钥需私下备份，改变后原连接不能解密。测试 pnpm test:models 默认离线；LIVE_MODEL_TEST=true pnpm test:models 会真实调用供应商并产生少量费用。配置更新后 pnpm test:model-env 检查透传。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL\_\* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

## 第五期：发布与业务调用（2026-12-08）

已实现不可变发布快照、空间成员使用页、固定版本应用 API Key、数据库原子限流和撤销。第五期原有 13 张业务表、12 个接口；新增密钥查看后第五期共 13 个接口，全仓数量见生成目录。Apifox 导入 `/openapi/phase-05.json`，前期接口仍沿用。新表 WorkflowRelease、AppApiKey；App 增加 publishedReleaseId，WorkflowRun 增加 releaseId/apiKeyId/source。增量迁移保留数据，不重新 seed。

操作：`pnpm install --frozen-lockfile` → `pnpm db:migrate` → 由使用者重启 API/Worker/前端。工作台或编辑器进入“发布与 API”，发布已保存草稿；空间成员通过 `/w/{workspaceId}/apps/{appId}/use` 使用；管理员签发应用 Key 后业务系统 POST `/api/v1/invoke/apps/{appId}/runs`，再 GET 同路径 `/{runId}` 查询。成员页使用 JWT，业务接口使用独立应用 Key，不接受 JWT。

本期先用已有 DeepSeek，OpenAI 验收暂缓。发布只冻结流程定义，不冻结服务端模型凭据。停止发布/归档阻止新调用，已经接受的任务继续执行。API Key 默认 90 天、20 次成功创建/分钟，可撤销；新密钥支持管理员再次查看，历史仅哈希密钥无法恢复。成员页展示本人历史，管理权限与更多限制见 [第五期记录](phases/05-publications.md)（网页 `/development/phase-5`）。测试 `pnpm test:publications` 默认不调用模型；`LIVE_PUBLISH_TEST=true pnpm test:publications` 会真实调用 DeepSeek。验证结论以阶段记录为准。

## 模型标识与连接排查（2026-12-08）

OpenAI 网页预设更新为 `gpt-6.1-sol`（Responses），对应本机 Codex 默认配置且在此 API 项目模型目录可见；不能把本机默认配置视为当前会话实际路由证明。原 gpt-5.3-codex 是此前选定的接入目标，不是协议限制，也不保证与 Codex 客户端相同。客户端登录额度与 API 项目额度需分别核对，改模型不能修复余额不足；本轮未调用 OpenAI 生成。

DeepSeek 当前官方标识 `deepseek-flash`、地址 `https://api.deepseek.com`。默认空间网页连接失败原因为其密钥与已验证可用的本机环境密钥不同，供应商 GET /models 返回 401 authentication_error。已从现有服务端凭据重新加密写入该连接，原值不回显；模型名无需修改。Chat Completions 适配器现在将供应商 401 映射为 MODEL_AUTHENTICATION_FAILED，页面提示检查密钥，而非笼统连接失败。数据库连接的密钥和目录更新无需重启，错误提示代码需由使用者加载新版 API/前端；不启停用户服务。

官方参考：[DeepSeek 首次调用与模型标识](https://api-docs.deepseek.com/)、[Codex 认证](https://developers.openai.com/codex/auth/)。修复后的实际验证结果见四期记录。

## 第六期知识库（2026-12-08）

新增 KnowledgeModule、共享 packages/knowledge 与显式 TypeORM 迁移，原文持久化 PostgreSQL、向量存 Qdrant。执行 pnpm db:migrate 后 API/Worker 加载新代码；工作台知识库支持 TXT/Markdown 上传、状态、失败重试、重建、删除和检索。工作流知识节点输出 content/sources/count，可接大模型、结束并通过原发布 API 调用。配置、权限、接口、限制和验收详见 docs/phases/06-knowledge.md，网页 /development/phase-6；OpenAPI 由脚本生成 phase-06.json。

### 本地嵌入模式（2026-12-08）

知识库支持 provider=ollama：本地 embeddinggemma / 768 维，DeepSeek 生成答案、Qdrant 检索，无需 OpenAI 余额。服务端 OLLAMA_BASE_URL 默认 http://127.0.0.1:11434。首次执行 pnpm embedding:serve 与 pnpm embedding:pull；也可 pnpm embedding:up 启动可选 Docker 服务。新增显式迁移后执行 pnpm db:migrate，重启 API / Worker。默认 pnpm dev 不负责启动原生 Ollama。完整配置、操作和验收见 docs/phases/06-knowledge.md 与 /development/phase-6。

2026-12-09 验收更新：本地 Ollama embeddinggemma（768 维）+ Qdrant + DeepSeek 已通过真实上传、语义检索、发布、应用 API Key 调用与结果/来源返回的闭环测试。首次真实运行失败，完整重跑通过；细节及局限见第六期记录 docs/phases/06-knowledge.md（网页 /development/phase-6）。原生 Ollama 需在独立终端用 pnpm embedding:serve 启动，当前本机已运行、模型已下载，勿重复启动。

2026-12-09：模型服务新增智谱标准 API 预设与 open.bigmodel.cn 域名许可。用户 Lite Coding 包月不能直接充当本项目业务调用额度，需标准 API 凭据；本轮最小请求返回 401，未保存无效连接、未通过真实生成验收。详见 docs/phases/04-model-management.md 与 /development/phase-4。

智谱验收更新（2026-12-09，新完整凭据）：通用 API glm-5.3 已实际返回“连接成功”，项目 ModelsService.test 同样 ok=true（约 4.4 秒）。默认空间已有加密保存的“智谱 GLM”连接，工作流可从目录选择；预设禁用思考开关须关闭（不发送 disabled）。此前 401 为旧凭据历史结果，当前连接已通过模型服务验收，尚未单独验收智谱发布工作流端到端调用；详情见 docs/phases/04-model-management.md。

Ollama 标准安装迁移：安装并启动官方 macOS App 后，pnpm embedding:serve 优先识别官方 App / 系统 CLI；服务已运行时不会重复启动。确认能识别原 embeddinggemma 模型并检索成功后，可删除旧 ~/Library/Caches/zhiliu/ollama-0.13.5 工具目录，保留 ~/.ollama/models。详见第六期记录。

2026-12-09：官方 Ollama App 0.40.21 迁移完成，原 embeddinggemma 与模型数据保留；本地嵌入及 Qdrant 检索实测通过，旧 0.13.5 CLI 缓存已清理。App 启动后项目可直接使用，无需重复启动服务，也无需连接截图中的其他应用集成。

浏览器验收更新（2026-12-09）：已通过 Chrome 页面上传并检索虚构产品资料，搭建 Start→Knowledge→DeepSeek→End，用户示例应用草稿 r68 真实运行成功，返回三年保修说明与来源。测试资料和运行历史保留；未发布草稿，现有 API Key 版本绑定不变。完整记录见第六期文档及 /development/phase-6。

## 2026-12-09：应用 API Key 再次查看

“发布与 API → API Key 与调用”的密钥卡片新增“查看密钥”，查看后可复制或隐藏。一个应用仍可签发多把 Key，各自绑定发布版本、有效期和限额。新密钥在 AppApiKey.encryptedToken 保存 AES-256-GCM 密文，使用现有 MODEL_ENCRYPTION_KEY，认证仍只比对 tokenHash；列表不返回明文、密文或散列。不要更换或丢失加密主密钥。

新增 `POST /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId}/reveal`：登录 JWT 且 owner/admin；200 返回 `{data:{apiKey},requestId}`，Cache-Control: no-store。旧记录仅有哈希时返回409 KEY_NOT_RECOVERABLE，不自动替换或撤销旧 Key；已过期或撤销返回409 KEY_INACTIVE；解密失败503。跨空间404，普通成员403。前端不保存到 localStorage。

先执行 `pnpm db:migrate` 增加可空 encryptedToken 列，再由使用者重启 API 加载代码；不重置数据、不自动启动或停止服务。历史 Key 继续正常鉴权，但无法恢复原值，需要重新签发并手动更新业务系统。

## 2026-12-09：清理运行与应用密钥

经使用者确认，先将当前数据库 schema 全部表的数据导出为本机 `.local/backups/2026-12-09T14-32-41-065Z/database-data.json.gz`，解压读取并核对各表记录数后，在同一数据库事务内清空 WorkflowRunEvent（195条）、WorkflowNodeRun（57条）、WorkflowRun（19条）、AppApiKey（10条）。清理后四表均为0，其余表记录数未变化。未启动或停止服务。

备份为 gzip 压缩 JSON 数据快照，含各表记录、数量和格式说明，不是 pg_dump，不包含表结构、外部向量库或上传文件。恢复须使用匹配的迁移结构并按外键依赖处理，由维护者执行；校验值和本次清理摘要位于备份同目录。备份目录权限700，文件600，已由 `.local/` 规则排除 Git。不要把备份上传或提交到仓库，需保留原本机加密主密钥以恢复使用加密凭据。旧应用 API Key 已删除，后续调用需重新签发；发布版本不需要重新创建。

### 同日补充：清空发布版本

使用者随后要求从头发布。另行备份当前全部表的数据至 `.local/backups/2026-12-09T14-36-38-542Z/database-data.json.gz`，校验后在事务内将 App.publishedReleaseId 置空，删除 WorkflowRelease 的3条记录。10份应用及10份工作流草稿保留，运行和密钥表仍为空；未启停服务。下次发布按现有版本分配规则从v1开始，草稿修订号保持不变。此快照位于运行及密钥清理之后；需要恢复清理前运行和密钥时应使用上一份备份。

本地生成更新（2026-12-09）：服务端 OLLAMA_CHAT_MODELS=qwen3.5:0.8b 允许 Qwen 进入模型目录。API/Worker 重启加载环境后，大模型节点可选择“本地 Ollama · qwen3.5:0.8b”，无需云 Key；本地 chat 目前整段返回，嵌入仍用知识库原模型。Qwen 的真实知识库→发布→API Key→结果链路通过。两条 OpenAI 连接均复测额度不足、且无活动引用，已按用户要求删除；DeepSeek、智谱和本地文件保留。完整过程见第四/六期记录及开发记录网页。

学习材料：两次清理实际执行的 DELETE、解除发布引用的 UPDATE、锁表、事务、备份查询及外键顺序，见仓库根目录 `TypeORM学习笔记.md` 第八节。本次仅整理文档，没有再次执行数据库清理。

## 知识库整理与后续方案（2026-12-10）

当前页面为 `/w/:workspaceId/knowledge` 列表和 `/w/:workspaceId/knowledge/:knowledgeBaseId` 详情，详情提供文档、召回测试和只读设置。文档列表里可查看原文和分页切片，排队或入库中的文档会自动刷新状态。见[知识库最小闭环方案](knowledge-mvp-design.md)。方案由生成器与第六期记录一起展示在 `/development/phase-6`，修改源文档后执行 `pnpm docs:generate`，不要手改生成 JSON。本次未增加启动命令、服务或供应商凭证要求。

入口在侧栏「构建」分组（2026-12-10）：模型服务、知识库、应用工作台、开发记录共用 `components/workspace` 的外壳。创建知识库成功后直接进入详情页；地址里的知识库不属于当前空间或已被移除时，只显示说明和「返回知识库列表」。页面的调用链和排查见[知识库页面模块](../apps/web/src/components/knowledge/README.md)。

## 按功能定位前端代码

从 `apps/web/src/app` 的路由找到功能入口，再进入 `components/workbench`、`workflow`、`knowledge`、`model-settings`、`publication-manager` 或 `published-app`。在功能下按子目录查找。例如 `workflow/draft` 放自动保存与历史，`workflow/execution` 放运行状态，`knowledge/detail/documents` 放原文、切片和入库状态。开发记录内容来自 `app/development/sections` 中的栏目组件与各期 Markdown。目录对应关系见[前端 UI 记录](phases/03-ui-upgrade.md)。

## 按模块学习（2026-12-11）

从 [模块学习索引](http://localhost:4300/development#module-learning) 进入用户登录、知识库和知识库页面。登录样板按架构设计、NestJS 实现、数据库设计、API 设计和动手验证展开，源文件为 [认证模块 README](../apps/api/src/auth/README.md)。网页左侧按主题定位，右侧目录跟随阅读位置，窄屏用折叠菜单。修改模块 README 后运行 `pnpm docs:generate`。

## 开发文档快捷查找

在 `/development` 按 `⌘K`（Windows/Linux 为 `Ctrl+K`）查模块、章节、数据表字段、API 路径或已索引的错误码。窄屏可从顶栏打开导航抽屉；主题可选浅色、深色或跟随系统。

[用户登录学习页](http://localhost:4300/development#auth-login) 提供时序图、源码步骤、表关系、接口示例和终端验证。仓库内的纯文本版本仍在 [认证模块 README](../apps/api/src/auth/README.md)。改动认证方法或目录说明后运行 `pnpm docs:generate`，从源码重新提取代码片段、错误位置和目录数据。

## 知识库学习样板

知识库模块的网页版现在沿用登录样板的五章结构，逐步查看文件入库、检索、数据和接口。 [知识库学习页](http://localhost:4300/development#knowledge-learning)

模块学习目录新增应用、草稿、运行、模型、发布、空间和健康检查入口，按架构、NestJS、数据、API 和验证组织。表与接口来自生成目录，详细接口契约见 OpenAPI。

模块学习页的源码步骤由生成器从 Service 提取，API 请求模板与响应结构依据 OpenAPI 生成，示意值需要替换，不能作为实际调用结果。

系统架构图见 [架构设计](http://localhost:4300/development#architecture)，数据与调用关系见仓库架构说明。


## 项目实战学习（2026-12-15）

从工作台「全栈学习」进入 /learn，按 10 个专题学习 77 节。/learn#11-01 从首页开始，/learn#review 回顾待复习章节，/learn#notes 搜索本人笔记。源码节选来自 scripts/generate-development-docs.mjs，调整源码后运行 `pnpm docs:generate`。

本地开发登录页支持从 `apps/web/.env.local` 的 `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` 预填密码，修改后需重启 Web 开发服务；该值会暴露给浏览器，仅用于本机开发，生产环境不读取。该文件不提交版本库。


## 章节学习笔记（2026-12-13）

学习页每章可按登录用户保存多条笔记，包含名称和正文；支持查看、编辑和删除。执行 `pnpm db:migrate` 后重启 API 和 Web。笔记仅本人可访问，迁移和接口细节见 `apps/api/src/learning-notes/README.md`。前两个学习阶段已补充章节解释、示例和实践任务。


## AI 学习交互练习（2026-12-13）

历史版本提供本地模拟实验。当前页面直接在织流练习，调用模型时可能产生费用。提示词与对话历史各有一组编程练习，分别编辑 `exercises/01-model-basics/prompt-exercise.mjs` 和 `exercises/02-chat-basics/messages-exercise.mjs`，运行对应目录 README 中的 `node --test` 命令。练习初始实现故意不完整，测试初次失败属于预期；完成后应通过。

## 2026-12-15 · 项目练习与应用交付

先执行 `pnpm db:migrate`，再重启 Web、API、Worker。Study1797300000000 增加 LearningProgress 与 WorkflowRun.conversationId。学习页通过 GET /api/v1/learning/progress、PUT /api/v1/learning/progress/:chapter 和 GET /api/v1/learning/notes?search= 保存状态与查询本人笔记，详情见 apps/api/src/learning-notes/README.md。

创建应用时可选 template 为 chat、knowledge 或 tool。配置模型并测试，知识问答需另选知识库，图书工具使用固定示例目录并额外调用一次模型。发布后单一文本 query 输入、含文本 answer 输出的应用默认打开对话，也可切回表单。成员 POST published/runs 可附 UUID conversationId，GET 同路径可按此字段查询最近 100 轮，默认最近 20 次运行。Worker 只读取同用户、空间、应用、版本、会话内最近六轮成功问答。使用新版本需开启新会话。来源列表为检索命中，需核对回答中的编号。

执行 `pnpm test:publications` 和 `pnpm test:knowledge` 可使用本地测试服务验证链路。单机部署与评测见仓库 docs/deployment.md。DISABLE_REGISTRATION=true 让 API 拒绝注册并返回 403，NEXT_PUBLIC_DISABLE_REGISTRATION=true 在构建时隐藏注册入口，默认均关闭限制。应用模型评测需显式提供 EVAL_URL、EVAL_APP_ID 和 EVAL_APP_KEY，`node scripts/evaluate.mjs --list` 仅列题。

## 工作流状态管理（2026-12-15）

Web 直接依赖 Zustand 5.1.0。更新依赖后运行 `pnpm install --frozen-lockfile` 和 `pnpm docs:generate`。进入 /learn#14-01 练习，或在 /development#editor-state 阅读模块说明。编辑器来源为 apps/web/src/components/workflow/README.md，入口按工作空间及应用隔离状态。画布松手提交位置，提示词连续输入与滑杆按操作分组，历史最多 50 步。

验证命令为 `pnpm exec tsx --test apps/web/src/components/workflow/draft/state.test.ts apps/web/src/components/workflow/store/editor-store.test.ts`。进度和笔记支持 14-01 至 14-06，部署需同步更新 API 和 Web，无新迁移。
