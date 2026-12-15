# 织流 AI

目标：可私有化部署的 AI 应用与工作流平台。

当前状态（2026-12-10）：基础认证、应用编辑与执行、模型连接、发布调用及本地知识库链路已实现；具体测试范围与历史验收见各阶段记录。第六期第一批已补齐文档原文查看、有效切片分页和入库状态。

- [本地启动与故障排查](docs/development.md)
- [从用户登录读懂一个模块](apps/api/src/auth/README.md) · [网页阅读](http://localhost:4300/development#auth-login)
- [当前版本架构](docs/architecture.md)
- [前端目录索引](docs/phases/03-ui-upgrade.md#前端目录索引)
- [自建知识库现状评估与最小闭环方案](docs/knowledge-mvp-design.md)（开发记录网页第六期同步展示）
- [当前版本 API 基线](docs/api-design.md)
- [备选方案分析与分支计划](docs/alternatives/legacy-project.md)
- [原始补充截图](docs/references/legacy-project/manifest.json)

当前版采用 Web、API、Worker 三个入口，PostgreSQL 保存业务与任务数据，Qdrant 保存向量索引。原资料中的 LangChain/LangGraph 集中式引擎方案作为后续独立分支的备选设计。

## 本地启动与开发记录

项目运行后打开 [开发记录网页](http://localhost:4300/development)。按 `⌘K` 或 `Ctrl+K` 可搜索模块、数据表字段、API 与错误码。左侧按开始使用、模块学习、技术参考和阶段记录分组；工作台入口也可在新标签打开该页面。

```sh
# 首次启动，在项目根目录执行
pnpm install --frozen-lockfile
pnpm setup:env
pnpm infra:up
pnpm db:check
pnpm db:migrate
pnpm db:seed
pnpm dev
```

已初始化后日常执行 `pnpm dev` 即可：先停止本项目残留的 Web、API、Worker 和开发监听进程，再启动或复用数据库依赖，最后执行开发启动命令。也可以单独执行 `pnpm dev:stop` 清理开发服务。清理支持 macOS/Linux，需要 `ps` 和 `lsof`；API 端口读取 `.env` 中的 `API_PORT`（默认 4301），Web 使用 4300。若端口由其他项目占用，会中止启动并提示占用进程，不会自动终止该进程。源码生成的数据库/API 目录会在根目录 dev/build 前刷新，也可运行 `pnpm docs:generate`。网页不展示 .env 中的口令。

### 按期记录

- [第一期 工程与数据基础](docs/phases/01-foundation.md)
- [在线开发总览](https://chatgpt.com/space/page_5c58ed5b8f148191a1ea059d368ee4dd)

启动步骤和账号读取方式见第一期记录。环境变量和本地管理员口令仅保存在被 Git 忽略的 `.env` 中。

## 当前认证与文档维护

API 按 NestJS 业务模块组织，认证使用 Passport Local/JWT；登录使用 email/password，后续接口使用 Bearer token。新 JWT 有效期为 365 天（31536000 秒），注销立即撤销；`auth/me` 返回 user，`auth/logout` 成功为 204，无响应体。前端使用当前标签页 sessionStorage，关闭标签页后重新登录；未登录或登录失效时访问 `/w/...` 空间页面会跳到登录页，登录后返回原页面（`/?next=` 只接受站内 `/w/` 路径），站内入口一律同标签页跳转。详见 [API 约定](apps/api/README.md) 与 [接口说明](docs/api-design.md)。

任何涉及启动命令、配置、接口、认证、数据模型或操作步骤的实现变更，都必须同步更新对应文档和开发记录网页；生成内容先修改生成器，再执行 `pnpm docs:generate`。完整规则见 [AGENTS.md](AGENTS.md)。

## 第二期开发进度（2026-12-06）

已编写 Apps/Workflows NestJS 模块、共享工作流协议、App 与 WorkflowDraft 增量迁移。新增 9 个接口，采用现有 Bearer JWT 和空间角色校验，草稿保存使用 If-Match 防止覆盖。已接入应用工作台与 XYFlow 编辑器；增量迁移已应用，接口集成检查通过。详见 [第二期记录](docs/phases/02-apps-workflow-editor.md)。

数据库启动后执行 `pnpm db:check`、`pnpm db:migrate`；协议测试 `pnpm test:workflow-schema`，临时端口 API 集成检查 `pnpm test:workflows`。不需要重新 seed，不会重置现有账号。开发记录网页新增第二期入口，表与接口由源码生成。

启动依赖时 `pnpm infra:up` 会先检查 Docker 引擎（10 秒超时），再执行 Compose up -d（最多等待 180 秒，每 10 秒提示进度）。截图若停在 infra:up，先检查 Docker Desktop 和 `docker info`；引擎无响应需重启 Docker Desktop 后再次执行 `pnpm dev`，重启会暂时中断其他项目容器。Compose 超时只终止等待命令，容器可能部分启动，不删除容器或数据卷。命令完成不代表全部依赖健康，继续通过 health/ready 检查。

前端访问 `/` 创建应用后进入 `/w/{workspaceId}/apps/{appId}/workflow`。支持自动/手动保存、校验、撤销重做、只读、失败重试及冲突保全。已在浏览器验证创建、配置、保存和刷新恢复；窄屏与异常浏览器交互待人工验收。本期不执行流程。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

API/Worker 的开发监听已显式指定根 TypeScript 配置，避免 TypeORM 装饰器在子目录启动时报错；完整排查见 [开发指南](docs/development.md)。

2026-12-06 提交验收补充：TypeORM 版本的类型、认证回归及二期 API 检查已重新通过。浏览器已确认窄屏无横向溢出、Cmd+S、412 本地保留及离开确认；断网、401 恢复与确认加载远端后的最终结果尚未验收。三期真实执行目前仅为方案草案，详见 docs/phases/03-workflow-execution-plan.md。

2026-12-07：二期登录失效恢复、双编辑器冲突、JSON 保全、确认加载远端和保存传输中断重试已在浏览器完成。加载远端改为页面确认弹窗。临时验收代理见 tests/manual/transport-proxy.mjs（fail / recover / quit），不启停主服务；详见二期阶段记录。可进入三期设计，尚未调用真实模型。

## 第三期执行链路（2026-12-07）

已增加独立执行引擎、WorkflowRun/WorkflowNodeRun/WorkflowRunEvent 三表、运行 API、Worker 队列和编辑器测试运行面板。支持开始/大模型/条件/结束节点、不可变快照、SSE 文本与节点事件、取消、历史记录和 Token 用量。HTTP、Knowledge 执行及发布尚未接入。

首个服务采用 DeepSeek，服务端默认 MODEL_BASE_URL=https://api.deepseek.com、MODEL_IDS=deepseek-flash。请将新密钥仅放本机 .env 的 MODEL_API_KEY，不提交、不发聊天。配置后由使用者重启 API 与 Worker；数据库只需 pnpm db:migrate，不必重新 seed。pnpm model:check 是实际服务连通检查，未配置时明确退出；pnpm test:engine 和 pnpm test:execution 使用测试服务验证内部链路。

详细协议、字段、接口和已通过/未验收项见 docs/phases/03-workflow-execution.md，网页 /development/phase-3。2026-12-07 已验证真实 DeepSeek 浏览器运行及刷新后历史恢复；真实供应商取消、超时和运行中重启仍待验收。

2026-12-07 模型配置更新：DeepSeek 密钥已仅写入本机 .env；pnpm model:check 真实连通成功（输入 13 Token、输出 1 Token）。随后已重启 API/Worker，并完成浏览器真实运行与历史恢复验收。详情见三期记录；不要提交或展示 .env。

2026-12-07 启动修复：MODEL\_\* 需要经 Turbo 显式透传给 API/Worker。已修复 turbo.json 并通过独立端口实际验证。更新后请在项目根目录重新运行 pnpm dev，不能只依赖 tsx 自动重载；编辑器“刷新记录”会同时更新模型配置状态。配置回归命令：pnpm test:model-env。

## 按阶段导入 Apifox（2026-12-07）

开发记录 `/development#api` 已按引入阶段分组：一期新增 8 个、二期新增 9 个、三期新增 6 个。阶段文件仅包含本期新增接口，不重复前期接口。首次可导入全量文件，后续按阶段增量导入。

- 一期：`http://localhost:4300/openapi/phase-01.json`（认证、工作空间、健康检查）。
- 二期：`http://localhost:4300/openapi/phase-02.json`（应用、草稿、校验）。
- 三期：`http://localhost:4300/openapi/phase-03.json`（模型、运行、取消、SSE）。
- 全量：`http://localhost:4300/openapi/all.json`。

文件下载位于 apps/web/public/openapi；逐期清单位于 docs/api；操作指引 `/api-guide`。执行 `pnpm docs:generate` 更新目录、Markdown 清单与 OpenAPI，执行 `pnpm test:openapi` 检查路由覆盖、分期唯一性、引用、认证和关键契约。请求 Schema 从 API Zod 定义转换，业务图校验/权限仍以服务端为准；导入文件中没有真实 JWT、模型密钥或账号密码。

Apifox 导入后先用一期登录获取 accessToken 并配置 Bearer JWT。草稿 PUT 使用读草稿响应的 ETag 原样填 If-Match；运行 POST 使用最新 revision；SSE 使用 Bearer JWT 和 after 游标。URL 已带 /api/v1，不能再把 /api/v1 重复添加到服务地址。当前没有在 Apifox 客户端实际执行导入验收。

## 前端 UI 与组件规范（2026-12-07）

前端已接入 Tailwind CSS v4 与 shadcn/ui（Radix），使用 Dify 式浅色工作台。组件源码位于 apps/web/src/components/ui；主题位于 apps/web/src/app/globals.css。拉取依赖变更后执行 pnpm install --frozen-lockfile，启动命令保持 pnpm dev。

工作台、登录注册、节点编辑与测试运行、开发文档均统一升级；编辑器右侧通过“节点配置 / 测试运行”切换。UI 本轮没有新增业务接口或表。记录见 [UI 升级](docs/phases/03-ui-upgrade.md)，网页入口 /development#ui 与 /development/ui-upgrade。

## 外观主题（2026-12-07）

点击品牌旁或工作台／编辑器顶部的太阳、月亮或显示器按钮，可选择浅色、深色或跟随系统；默认跟随系统，浏览器会记住选择。详见 docs/phases/03-ui-upgrade.md。依赖更新后执行 pnpm install --frozen-lockfile，日常启动命令不变。

页面业务操作现在统一显示成功或失败消息，手动保存显示进行中状态；完整交互约定和验证范围见 [界面升级记录](docs/phases/03-ui-upgrade.md)。

## 第四期模型服务管理（2026-12-07）

工作台新增“模型服务”：管理员可配置连接、测试连接、启停；节点下拉选择模型。已新增 ModelConnection 表和 4 个接口，截至四期全量 27 个接口、11 张表（当前数量见第五期）。升级步骤：pnpm install --frozen-lockfile → pnpm setup:env → pnpm db:migrate；随后由使用者重启一次 API 与 Worker 加载 MODEL_ENCRYPTION_KEY。日常修改连接无需重启。不要更换或提交加密主密钥。详见 docs/phases/04-model-management.md，网页 /development/phase-4；Apifox 增量 /openapi/phase-04.json。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL\_\* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

## 第五期：发布与业务调用（2026-12-08）

已实现不可变发布快照、空间成员使用页、固定版本应用 API Key、数据库原子限流和撤销。第五期原有 13 张业务表、12 个接口；新增密钥查看后第五期共 13 个接口，全仓数量见生成目录。Apifox 导入 `/openapi/phase-05.json`，前期接口仍沿用。新表 WorkflowRelease、AppApiKey；App 增加 publishedReleaseId，WorkflowRun 增加 releaseId/apiKeyId/source。增量迁移保留数据，不重新 seed。

操作：`pnpm install --frozen-lockfile` → `pnpm db:migrate` → 由使用者重启 API/Worker/前端。工作台或编辑器进入“发布与 API”，发布已保存草稿；空间成员通过 `/w/{workspaceId}/apps/{appId}/use` 使用；管理员签发应用 Key 后业务系统 POST `/api/v1/invoke/apps/{appId}/runs`，再 GET 同路径 `/{runId}` 查询。成员页使用 JWT，业务接口使用独立应用 Key，不接受 JWT。

本期先用已有 DeepSeek，OpenAI 验收暂缓。发布只冻结流程定义，不冻结服务端模型凭据。停止发布/归档阻止新调用，已经接受的任务继续执行。API Key 默认 90 天、20 次成功创建/分钟，可撤销；新密钥支持管理员再次查看，历史仅哈希密钥无法恢复。成员页展示本人历史，管理权限与更多限制见 [第五期记录](docs/phases/05-publications.md)（网页 `/development/phase-5`）。测试 `pnpm test:publications` 默认不调用模型；`LIVE_PUBLISH_TEST=true pnpm test:publications` 会真实调用 DeepSeek。验证结论以阶段记录为准。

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

2026-12-09 页面验收：Ollama→Qdrant→DeepSeek 知识库问答已通过浏览器实际创建、上传、检索、画布连接及运行验证。示例应用草稿 r68 返回带来源的正确答案，已发布版本未变；详情见 [第六期记录](docs/phases/06-knowledge.md)。

2026-12-10 页面整理：知识库是侧栏「构建」分组里的独立菜单（模型服务、知识库、应用工作台、开发记录），列表页 `/w/:workspaceId/knowledge` 与详情页 `/w/:workspaceId/knowledge/:knowledgeBaseId`（文档、召回测试、设置）分开；工作流知识检索节点可以直接下拉选择知识库。打开不存在的知识库只显示说明和返回列表的入口。详见 [第六期记录](docs/phases/06-knowledge.md)。

## 2026-12-09：应用 API Key 再次查看

“发布与 API → API Key 与调用”的密钥卡片新增“查看密钥”，查看后可复制或隐藏。一个应用仍可签发多把 Key，各自绑定发布版本、有效期和限额。新密钥在 AppApiKey.encryptedToken 保存 AES-256-GCM 密文，使用现有 MODEL_ENCRYPTION_KEY，认证仍只比对 tokenHash；列表不返回明文、密文或散列。不要更换或丢失加密主密钥。

新增 `POST /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId}/reveal`：登录 JWT 且 owner/admin；200 返回 `{data:{apiKey},requestId}`，Cache-Control: no-store。旧记录仅有哈希时返回409 KEY_NOT_RECOVERABLE，不自动替换或撤销旧 Key；已过期或撤销返回409 KEY_INACTIVE；解密失败503。跨空间404，普通成员403。前端不保存到 localStorage。

先执行 `pnpm db:migrate` 增加可空 encryptedToken 列，再由使用者重启 API 加载代码；不重置数据、不自动启动或停止服务。历史 Key 继续正常鉴权，但无法恢复原值，需要重新签发并手动更新业务系统。

本地生成更新（2026-12-09）：服务端 OLLAMA_CHAT_MODELS=qwen3.5:0.8b 允许 Qwen 进入模型目录。API/Worker 重启加载环境后，大模型节点可选择“本地 Ollama · qwen3.5:0.8b”，无需云 Key；本地 chat 目前整段返回，嵌入仍用知识库原模型。Qwen 的真实知识库→发布→API Key→结果链路通过。两条 OpenAI 连接均复测额度不足、且无活动引用，已按用户要求删除；DeepSeek、智谱和本地文件保留。完整过程见第四/六期记录及开发记录网页。

模块学习目录新增应用、草稿、运行、模型、发布、空间和健康检查入口，按架构、NestJS、数据、API 和验证组织。表与接口来自生成目录，详细接口契约见 OpenAPI。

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
