# 当前版本架构基线

更新：2026-12-10。基础认证、工作流编辑与执行、模型连接、发布 API 及本地知识库已实现；早期设计段落保留作历史背景，实际能力与验收见各阶段记录。下一版在现有系统内自建类似火山截图的知识库产品能力，复用本地入库、检索和工作流引擎，详见[知识库最小闭环方案](knowledge-mvp-design.md)，不将方案当成已实现能力。

新人可从[登录全链路样板](../apps/api/src/auth/README.md#架构设计)入手，网页入口为 `/development#auth-login`。

## 系统架构图

```mermaid
flowchart LR
  Browser[浏览器] --> Web[Web 页面和 API 代理]
  Web --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  Worker[Worker] --> PG
  Worker --> Qdrant[(Qdrant)]
  Worker --> Models[嵌入和生成模型]
```

API 将业务与任务状态写入 PostgreSQL，Worker 读取任务并执行工作流或文档入库。文档原文和切片正文存 PostgreSQL，Qdrant 存向量索引。开发文档网页的架构栏目展示对应的主题自适应图。

## 当前已实现结构

API 使用 NestJS feature modules：auth、workspaces、health、apps、workflows、runs、models、publications、knowledge；公共层提供异常过滤器、请求中间件、Zod Pipe 和配置/数据库依赖注入。Passport LocalStrategy 验证邮箱密码，JwtStrategy 验证 Bearer JWT，认证结果放在 req.user。JWT 新令牌有效期为 365 天（31536000 秒）；Session 表保存令牌摘要与失效时间，保证注销即时撤销。前端在当前标签页 sessionStorage 保存令牌，不使用 Cookie/CSRF。详细接口见 [API 设计](api-design.md)。

日常 `pnpm dev` 先清理本项目旧进程，再启动或复用数据库、刷新文档目录并启动 Web/API/Worker；单独清理使用 `pnpm dev:stop`。配置中 JWT_SECRET 必须经过 Turbo globalPassThroughEnv 传递。完整步骤见 [开发指南](development.md)。

## 产品范围

应用工作台、可视化工作流、六类节点、模型连接、知识库上传与检索、调试事件、版本发布、API Key、执行历史。UI 参考此前生成的工作台、知识库和流程画布三张效果图。

首版使用 PostgreSQL + Qdrant。此前 pgvector 建议已被这项选择替代。LangChain/LangGraph 集中式 ai-engine 作为备选方案，不混入当前版。

## 进程与代码布局

```text
apps/
  web/                 Next.js 控制台
  api/                 NestJS 统一业务 API
  worker/              工作流、文档入库及清理任务
packages/
  contracts/           请求、响应、错误和事件契约
  application/         API 和 Worker 共享业务用例
  workflow-schema/     带 schemaVersion 的工作流协议和校验
  workflow-engine/     图调度、上下文、变量、执行器、事件
  model-providers/     Ollama、OpenAI-compatible 模型与嵌入适配
  knowledge/           解析、切分、检索协调、引用
  vector-store/        向量存储接口及 Qdrant 适配
  database/            唯一 TypeORM 实体、迁移、仓储
  jobs/                pg-boss 队列、任务定义和 outbox 投递
  storage/             本地文件存储及对象存储接口
  security/            凭证加密、Key 摘要、出站请求策略
  observability/       结构化日志、请求和运行关联
  api-client/          从接口契约生成客户端
  ui/                  通用界面组件
  config/              环境变量校验
  tooling/             TypeScript、Lint 等共享配置
infra/
  docker/
  gateway/
  compose.dev.yml
  compose.prod.yml
tests/
  integration/
  e2e/
  fixtures/
docs/
  alternatives/
  references/
```

Web 只依赖浏览器可用的 UI、协议、契约和客户端；API/Worker 依赖业务服务。引擎通过模型、检索、事件接口工作，不直接依赖数据库、Web 框架或文件系统。包依赖必须无环。

## 数据库与访问层

当前使用 PostgreSQL + TypeORM 0.3，NestJS 通过 @nestjs/typeorm 的 TypeOrmModule 管理 API 连接生命周期，Repository 和 DataSource 通过依赖注入使用。Worker 单独创建和关闭连接。packages/database/src/entities.ts 是唯一实体来源；迁移、初始化和连接配置也集中在该包。数据库是 PostgreSQL，TypeORM 是访问层，Qdrant 仍负责向量存储。

从 Prisma 迁移后，原表名、TEXT 主键、外键、索引及数据继续保留。新记录使用 UUID 字符串作为 TEXT 主键，既有 cuid 值不改变。事务、CAS 修订号、空间权限与 JWT 撤销契约保持不变。自动同步 synchronize 和自动运行迁移 migrationsRun 均关闭；显式运行 pnpm db:migrate。已有数据库由基线迁移接管，空数据库执行同样的建表 SQL；部分存在的旧表会中止迁移。数据库目录由实体元数据生成，不再读取 Prisma schema。

### ORM 选型记录

原实现使用 Prisma schema + Client；现根据项目统一采用 NestJS 模块、装饰器和 Repository 风格的要求迁移到 TypeORM。两者都可访问 PostgreSQL，选择不代表数据库发生更换，也不预设性能更优。后续变更修改 Entity 并编写 TypeORM MigrationInterface 迁移，通过 QueryRunner 执行，不能用 synchronize 自动改线上表。

参考：[NestJS TypeORM](https://docs.nestjs.com/data/typeorm)。迁移操作见 [开发指南](development.md)。

## 存储职责

- PostgreSQL：用户、会话、工作空间、应用、草稿、不可变流程版本、发布、执行、节点运行、事件、会话消息、文档、分段原文、模型连接、API Key 摘要、outbox、审计。
- Qdrant：分段向量及 workspaceId、knowledgeBaseId、documentId、chunkId、generation 等元数据。默认以知识库索引配置/代次定位集合，避免不同模型或维度混入同一向量空间。集合名称由服务端生成。
- 文件存储：原始上传文件；数据库保存文件定位和校验和。数据库、文件、有效向量索引都要有恢复策略；向量可从原文重建，但备份恢复后需对齐索引状态。

## 工作流语义

Start、LLM、HTTP、Condition、Knowledge、End 六类节点。发布前校验结构、环、可达性、开始结束约束、端口、类型与变量依赖。

运行时按边的未决/激活/非激活状态推进节点。分支合流不能通过无条件删除未选子树实现。协议区分普通全部依赖和分支合流；不能读取被跳过路径的必需输出。

草稿采用乐观锁。发布创建不可变版本，运行固化定义与配置修订引用；密钥不写快照。撤销 Key、成员权限和停用连接等安全控制仍按实时状态检查。运行日志记录版本、模型标识、配置修订与实际用量；外部模型版本变化可能使结果不可逐字复现。

## 长任务和事件

执行记录与 outbox 同事务写入，投递器可靠投递，消费者处理重复投递。任务记录包括租约、心跳、超时和尝试次数。只读且幂等任务可重试；外部写请求结果未知时不盲目重放。

SSE 从持久化事件序号补读，token 分片合并批量存储，避免逐 token 数据库写入。连接断开不取消任务。取消使用独立请求和协作式中止信号；任务进终态后不再被旧 Worker 回写为运行中。

## 知识库入库

上传 → 校验 → 保存原文 → 创建文档和任务 → 解析 → 带来源切分 → 嵌入 → 分批写入新向量代次 → 确认写入 → 提交有效代次。

PostgreSQL 为权限与有效版本的事实来源。检索必须附加工作空间/知识库约束，并按数据库有效代次和删除状态复核候选，必要时有界补查。重建失败保留旧代次。删除立即停止召回，物理向量清理由任务完成；过期任务写入的向量不得重新激活。

首版完成向量召回、来源引用和检索测试；关键词召回、RRF、重排作为独立后续能力，不用占位实现冒充完整功能。

## 质量与阶段

1. Monorepo、配置、PostgreSQL/Qdrant 持久化、数据库迁移、管理员初始化。
2. 工作流协议、引擎与分支合流测试；API 契约与权限基础。
3. 工作台和编辑器，保存/重开/撤销重做，运行与事件。
4. 真实模型和知识库入库检索，错误、重试、删除。
5. 发布、API Key、开放调用、执行历史和端到端验收。

完成标准包括：重启后数据保留，跨空间访问被拒绝，草稿不影响已发布版本，发布定义可追溯，分支合流正确，断流补读，取消/超时终态正确，文档失败与重建不会污染有效索引。

未发布、未部署、未测试的能力不能在交付中标为完成。备选分支计划见 alternatives/legacy-project.md。

## 第二期开发进度（2026-12-06）

已编写 Apps/Workflows NestJS 模块、共享工作流协议、App 与 WorkflowDraft 增量迁移。新增 9 个接口，采用现有 Bearer JWT 和空间角色校验，草稿保存使用 If-Match 防止覆盖。已接入应用工作台与 XYFlow 编辑器；增量迁移已应用，接口集成检查通过。详见 [第二期记录](phases/02-apps-workflow-editor.md)。

数据库启动后执行 `pnpm db:check`、`pnpm db:migrate`；协议测试 `pnpm test:workflow-schema`，临时端口 API 集成检查 `pnpm test:workflows`。不需要重新 seed，不会重置现有账号。开发记录网页新增第二期入口，表与接口由源码生成。

前端访问 `/` 创建应用后进入 `/w/{workspaceId}/apps/{appId}/workflow`。支持自动/手动保存、校验、撤销重做、只读、失败重试及冲突保全。已在浏览器验证创建、配置、保存和刷新恢复；窄屏与异常浏览器交互待人工验收。本期不执行流程。

开发运行约束：API 与 Worker 的 tsx watch 显式指定根 tsconfig，保留 experimentalDecorators；共享 TypeORM 实体使用明确的列类型，依赖注入使用显式 token，避免依赖转译器自动生成类型元数据。详见 [开发指南](development.md)。

2026-12-06 提交验收补充：TypeORM 版本的类型、认证回归及二期 API 检查已重新通过。浏览器已确认窄屏无横向溢出、Cmd+S、412 本地保留及离开确认；断网、401 恢复与确认加载远端后的最终结果尚未验收。三期真实执行目前仅为方案草案，详见 docs/phases/03-workflow-execution-plan.md。

2026-12-07：二期登录失效恢复、双编辑器冲突、JSON 保全、确认加载远端和保存传输中断重试已在浏览器完成。加载远端改为页面确认弹窗。临时验收代理见 tests/manual/transport-proxy.mjs（fail / recover / quit），不启停主服务；详见二期阶段记录。可进入三期设计，尚未调用真实模型。

## 第三期执行链路（2026-12-07）

已增加独立执行引擎、WorkflowRun/WorkflowNodeRun/WorkflowRunEvent 三表、运行 API、Worker 队列和编辑器测试运行面板。支持开始/大模型/条件/结束节点、不可变快照、SSE 文本与节点事件、取消、历史记录和 Token 用量。HTTP、Knowledge 执行及发布尚未接入。

首个服务采用 DeepSeek，服务端默认 MODEL_BASE_URL=https://api.deepseek.com、MODEL_IDS=deepseek-flash。请将新密钥仅放本机 .env 的 MODEL_API_KEY，不提交、不发聊天。配置后由使用者重启 API 与 Worker；数据库只需 pnpm db:migrate，不必重新 seed。pnpm model:check 是实际服务连通检查，未配置时明确退出；pnpm test:engine 和 pnpm test:execution 使用测试服务验证内部链路。

详细协议、字段、接口和已通过/未验收项见 docs/phases/03-workflow-execution.md，网页 /development/phase-3。2026-12-07 已验证真实 DeepSeek 浏览器运行及刷新后历史恢复；真实供应商取消、超时和运行中重启仍待验收。

## 前端界面层（2026-12-07）

apps/web 使用 Tailwind CSS v4 + shadcn/ui Radix 组件，基础组件位于 src/components/ui，当前只有一个前端消费者，不额外拆共享 UI 包。业务页面组合基础组件，XYFlow 仍负责画布；执行、自动保存队列及协议独立于展示组件。桌面编辑器 Tabs 保持运行面板挂载，移动端通过 Sheet 访问配置。此轮沿用现有 API 和数据库契约。

2026-12-10 补充：工作台与知识库页面共用 `components/workspace` 的外壳（侧栏、顶栏、移动端抽屉），「构建」分组依次为模型服务、知识库、应用工作台、开发记录。登录令牌按标签页保存：页面请求遇到 401 时跳转登录并携带 `/?next=站内 /w/ 路径`，登录后回到原页；`next` 只接受站内路径，站内入口不再用新标签页打开。知识库页面按 `components/knowledge` 的 `list/`、`detail/` 组织，说明见[知识库页面模块](../apps/web/src/components/knowledge/README.md)。

## 前端主题状态（2026-12-07）

根布局的 next-themes Provider 管理浅色、深色、系统三种设备偏好。切换入口是共享 ThemeToggle；基础组件与业务样式使用统一语义变量。画布读取实际解析主题，不将主题写入 Definition、运行快照或用户会话；此轮不新增接口及数据库字段。

## 模型连接与执行适配（2026-12-07）

新增 packages/model-providers 为 API 和 Worker 提供 AES-256-GCM 凭据及按空间解析的模型网关；database 注册 ModelConnection 与增量迁移。LLM config.connectionId 可选，旧配置走环境变量，新连接按执行时状态读取，禁用或不存在立即失败，不回退。设置页路由 /w/{workspaceId}/models，节点下拉保存连接 ID 和模型，不传入密钥。运行快照固定流程定义，不固定连接配置版本，排队后修改连接会影响执行时配置。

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

## 2026-12-09：应用 API Key 再次查看

“发布与 API → API Key 与调用”的密钥卡片新增“查看密钥”，查看后可复制或隐藏。一个应用仍可签发多把 Key，各自绑定发布版本、有效期和限额。新密钥在 AppApiKey.encryptedToken 保存 AES-256-GCM 密文，使用现有 MODEL_ENCRYPTION_KEY，认证仍只比对 tokenHash；列表不返回明文、密文或散列。不要更换或丢失加密主密钥。

新增 `POST /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId}/reveal`：登录 JWT 且 owner/admin；200 返回 `{data:{apiKey},requestId}`，Cache-Control: no-store。旧记录仅有哈希时返回409 KEY_NOT_RECOVERABLE，不自动替换或撤销旧 Key；已过期或撤销返回409 KEY_INACTIVE；解密失败503。跨空间404，普通成员403。前端不保存到 localStorage。

先执行 `pnpm db:migrate` 增加可空 encryptedToken 列，再由使用者重启 API 加载代码；不重置数据、不自动启动或停止服务。历史 Key 继续正常鉴权，但无法恢复原值，需要重新签发并手动更新业务系统。

本地生成更新（2026-12-09）：服务端 OLLAMA_CHAT_MODELS=qwen3.5:0.8b 允许 Qwen 进入模型目录。API/Worker 重启加载环境后，大模型节点可选择“本地 Ollama · qwen3.5:0.8b”，无需云 Key；本地 chat 目前整段返回，嵌入仍用知识库原模型。Qwen 的真实知识库→发布→API Key→结果链路通过。两条 OpenAI 连接均复测额度不足、且无活动引用，已按用户要求删除；DeepSeek、智谱和本地文件保留。完整过程见第四/六期记录及开发记录网页。

第六期第一批复用既有 PostgreSQL 文档和切片表。列表按文档当前有效索引代次统计切片数，切片详情在同一数据库快照中读取有效代次及分页数据。原文接口按空间、库和文档校验成员身份，读取内容以纯文本展示。索引重新生效后，旧分页游标返回 409。

## 前端功能目录

`apps/web/src/app` 放路由入口，`components` 按业务组织。工作流下的 `canvas/` 放画布和节点库，`controls/` 放编辑器工具栏和弹窗，`draft/` 管草稿保存、快捷键和历史，`inspector/` 放配置区和六类节点表单，`execution/` 放测试运行及事件流。知识库按 `list/`、`detail/` 和 `detail/documents/` 组织。工作空间外壳与身份读取放在 `components/workspace`。开发记录栏目在 `app/development/sections`，阅读组件在 `app/development/reader`。完整映射见[前端 UI 记录](phases/03-ui-upgrade.md)。

模块学习目录新增应用、草稿、运行、模型、发布、空间和健康检查入口，按架构、NestJS、数据、API 和验证组织。表与接口来自生成目录，详细接口契约见 OpenAPI。


## 章节学习笔记（2026-12-13）

学习页每章可按登录用户保存多条笔记，包含名称和正文；支持查看、编辑和删除。执行 `pnpm db:migrate` 后重启 API 和 Web。笔记仅本人可访问，迁移和接口细节见 `apps/api/src/learning-notes/README.md`。前两个学习阶段已补充章节解释、示例和实践任务。

## 2026-12-15 · 项目练习与应用交付

先执行 `pnpm db:migrate`，再重启 Web、API、Worker。Study1797300000000 增加 LearningProgress 与 WorkflowRun.conversationId。学习页通过 GET /api/v1/learning/progress、PUT /api/v1/learning/progress/:chapter 和 GET /api/v1/learning/notes?search= 保存状态与查询本人笔记，详情见 apps/api/src/learning-notes/README.md。

创建应用时可选 template 为 chat、knowledge 或 tool。配置模型并测试，知识问答需另选知识库，图书工具使用固定示例目录并额外调用一次模型。发布后单一文本 query 输入、含文本 answer 输出的应用默认打开对话，也可切回表单。成员 POST published/runs 可附 UUID conversationId，GET 同路径可按此字段查询最近 100 轮，默认最近 20 次运行。Worker 只读取同用户、空间、应用、版本、会话内最近六轮成功问答。使用新版本需开启新会话。来源列表为检索命中，需核对回答中的编号。

执行 `pnpm test:publications` 和 `pnpm test:knowledge` 可使用本地测试服务验证链路。单机部署与评测见仓库 docs/deployment.md。DISABLE_REGISTRATION=true 让 API 拒绝注册并返回 403，NEXT_PUBLIC_DISABLE_REGISTRATION=true 在构建时隐藏注册入口，默认均关闭限制。应用模型评测需显式提供 EVAL_URL、EVAL_APP_ID 和 EVAL_APP_KEY，`node scripts/evaluate.mjs --list` 仅列题。
