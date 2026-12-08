# 当前版本架构基线

更新：2026-12-06。第一期工程基础、注册登录、工作空间与健康检查已实现；下文工作流、知识库等仍为后续设计，不代表已经实现。

## 当前已实现结构

API 使用 NestJS feature modules：auth、workspaces、health；公共层提供异常过滤器、请求中间件、Zod Pipe 和配置/数据库依赖注入。Passport LocalStrategy 验证邮箱密码，JwtStrategy 验证 Bearer JWT，认证结果放在 req.user。JWT 新令牌有效期为 365 天（31536000 秒）；Session 表保存令牌摘要与失效时间，保证注销即时撤销。前端在当前标签页 sessionStorage 保存令牌，不使用 Cookie/CSRF。详细接口见 [API 设计](api-design.md)。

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

详细协议、字段、接口和已通过/未验收项见 docs/phases/03-workflow-execution.md，网页 /development/phase-3。当前真实 DeepSeek 调用和浏览器运行全链路仍未验收，不能将 fixture 成功当成真实生成成功。


## 前端界面层（2026-12-07）

apps/web 使用 Tailwind CSS v4 + shadcn/ui Radix 组件，基础组件位于 src/components/ui，当前只有一个前端消费者，不额外拆共享 UI 包。业务页面组合基础组件，XYFlow 仍负责画布；执行、自动保存队列及协议独立于展示组件。桌面编辑器 Tabs 保持运行面板挂载，移动端通过 Sheet 访问配置。此轮沿用现有 API 和数据库契约。


## 前端主题状态（2026-12-07）

根布局的 next-themes Provider 管理浅色、深色、系统三种设备偏好。切换入口是共享 ThemeToggle；基础组件与业务样式使用统一语义变量。画布读取实际解析主题，不将主题写入 Definition、运行快照或用户会话；此轮不新增接口及数据库字段。


## 模型连接与执行适配（2026-12-07）

新增 packages/model-providers 为 API 和 Worker 提供 AES-256-GCM 凭据及按空间解析的模型网关；database 注册 ModelConnection 与增量迁移。LLM config.connectionId 可选，旧配置走环境变量，新连接按执行时状态读取，禁用或不存在立即失败，不回退。设置页路由 /w/{workspaceId}/models，节点下拉保存连接 ID 和模型，不传入密钥。运行快照固定流程定义，不固定连接配置版本，排队后修改连接会影响执行时配置。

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
