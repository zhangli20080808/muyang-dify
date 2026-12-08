# 织流 AI

目标：可私有化部署的 AI 应用与工作流平台。

当前状态：第一期基础功能和接口验证通过，浏览器视觉验收待完成。应用编辑、执行与知识库按后续阶段开发；实际验证结果见第一期记录。

- [本地启动与故障排查](docs/development.md)
- [当前版本架构](docs/architecture.md)
- [当前版本 API 基线](docs/api-design.md)
- [备选方案分析与分支计划](docs/alternatives/legacy-project.md)
- [原始补充截图](docs/references/legacy-project/manifest.json)

当前版采用 Web、API、Worker 三个入口，PostgreSQL 保存业务与任务数据，Qdrant 保存向量索引。原资料中的 LangChain/LangGraph 集中式引擎方案作为后续独立分支的备选设计。

## 本地启动与开发记录

项目运行后打开 [开发记录网页](http://localhost:4300/development)。左侧提供数据库与表、API 接口、本地启动、架构和开发过程导航；工作台入口也可在新标签打开该页面。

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

API 按 NestJS 业务模块组织，认证使用 Passport Local/JWT；登录使用 email/password，后续接口使用 Bearer token。新 JWT 有效期为 365 天（31536000 秒），注销立即撤销；`auth/me` 返回 user，`auth/logout` 成功为 204，无响应体。前端使用当前标签页 sessionStorage，关闭标签页后重新登录。详见 [API 约定](apps/api/README.md) 与 [接口说明](docs/api-design.md)。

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


## 前端 UI 与组件规范（2026-12-07）

前端已接入 Tailwind CSS v4 与 shadcn/ui（Radix），使用 Dify 式浅色工作台。组件源码位于 apps/web/src/components/ui；主题位于 apps/web/src/app/globals.css。拉取依赖变更后执行 pnpm install --frozen-lockfile，启动命令保持 pnpm dev。

工作台、登录注册、节点编辑与测试运行、开发文档均统一升级；编辑器右侧通过“节点配置 / 测试运行”切换。UI 本轮没有新增业务接口或表。记录见 [UI 升级](docs/phases/03-ui-upgrade.md)，网页入口 /development#ui 与 /development/ui-upgrade。


## 外观主题（2026-12-07）

点击品牌旁或工作台／编辑器顶部的太阳、月亮或显示器按钮，可选择浅色、深色或跟随系统；默认跟随系统，浏览器会记住选择。详见 docs/phases/03-ui-upgrade.md。依赖更新后执行 pnpm install --frozen-lockfile，日常启动命令不变。


## 第四期模型服务管理（2026-12-07）

工作台新增“模型服务”：管理员可配置连接、测试连接、启停；节点下拉选择模型。已新增 ModelConnection 表和 4 个接口，截至四期全量 27 个接口、11 张表（当前数量见第五期）。升级步骤：pnpm install --frozen-lockfile → pnpm setup:env → pnpm db:migrate；随后由使用者重启一次 API 与 Worker 加载 MODEL_ENCRYPTION_KEY。日常修改连接无需重启。不要更换或提交加密主密钥。详见 docs/phases/04-model-management.md，网页 /development/phase-4；Apifox 增量 /openapi/phase-04.json。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL_* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

## 第五期：发布与业务调用（2026-12-08）

已实现不可变发布快照、空间成员使用页、固定版本应用 API Key、数据库原子限流和撤销。当前为 13 张业务表、39 个接口；第五期新增 12 个，Apifox 导入 `/openapi/phase-05.json`，前期接口仍沿用。新表 WorkflowRelease、AppApiKey；App 增加 publishedReleaseId，WorkflowRun 增加 releaseId/apiKeyId/source。增量迁移保留数据，不重新 seed。

操作：`pnpm install --frozen-lockfile` → `pnpm db:migrate` → 由使用者重启 API/Worker/前端。工作台或编辑器进入“发布与 API”，发布已保存草稿；空间成员通过 `/w/{workspaceId}/apps/{appId}/use` 使用；管理员签发应用 Key 后业务系统 POST `/api/v1/invoke/apps/{appId}/runs`，再 GET 同路径 `/{runId}` 查询。成员页使用 JWT，业务接口使用独立应用 Key，不接受 JWT。

本期先用已有 DeepSeek，OpenAI 验收暂缓。发布只冻结流程定义，不冻结服务端模型凭据。停止发布/归档阻止新调用，已经接受的任务继续执行。API Key 默认 90 天、20 次成功创建/分钟，可撤销且明文仅签发时显示一次。成员页展示本人历史，管理权限与更多限制见 [第五期记录](docs/phases/05-publications.md)（网页 `/development/phase-5`）。测试 `pnpm test:publications` 默认不调用模型；`LIVE_PUBLISH_TEST=true pnpm test:publications` 会真实调用 DeepSeek。验证结论以阶段记录为准。

## 模型标识与连接排查（2026-12-08）

OpenAI 网页预设更新为 `gpt-6.1-sol`（Responses），对应本机 Codex 默认配置且在此 API 项目模型目录可见；不能把本机默认配置视为当前会话实际路由证明。原 gpt-5.3-codex 是此前选定的接入目标，不是协议限制，也不保证与 Codex 客户端相同。客户端登录额度与 API 项目额度需分别核对，改模型不能修复余额不足；本轮未调用 OpenAI 生成。

DeepSeek 当前官方标识 `deepseek-flash`、地址 `https://api.deepseek.com`。默认空间网页连接失败原因为其密钥与已验证可用的本机环境密钥不同，供应商 GET /models 返回 401 authentication_error。已从现有服务端凭据重新加密写入该连接，原值不回显；模型名无需修改。Chat Completions 适配器现在将供应商 401 映射为 MODEL_AUTHENTICATION_FAILED，页面提示检查密钥，而非笼统连接失败。数据库连接的密钥和目录更新无需重启，错误提示代码需由使用者加载新版 API/前端；不启停用户服务。

官方参考：[DeepSeek 首次调用与模型标识](https://api-docs.deepseek.com/)、[Codex 认证](https://developers.openai.com/codex/auth/)。修复后的实际验证结果见四期记录。
