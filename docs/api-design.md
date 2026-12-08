# 当前版本 API 设计基线

更新：2026-12-06。当前已实现基础认证、工作空间读取和健康检查；应用、工作流、知识库、开放 API 等仍是设计。以下明确区分当前契约与后续规划。

## 当前已实现接口

| 方法 | 路径                    | 成功响应                                              |
| ---- | ----------------------- | ----------------------------------------------------- |
| GET  | /api/v1/health/live     | 200，data.status=alive                                |
| GET  | /api/v1/health/ready    | 200 ready；未就绪为 503 degraded                      |
| POST | /api/v1/auth/login      | 200，data={ user, accessToken, tokenType, expiresIn } |
| POST | /api/v1/auth/register   | 201，同上并创建个人工作空间                           |
| GET  | /api/v1/auth/me         | 200，data={ user }，不签发新令牌                      |
| POST | /api/v1/auth/logout     | 204，无响应体，当前 JWT 立即失效                      |
| GET  | /api/v1/workspaces      | 200，data 为当前用户的空间数组                        |
| GET  | /api/v1/workspaces/{id} | 200，data 为当前用户可访问的空间；非成员 404          |

除 logout 外，当前成功响应为 { data, requestId }，错误为 { error: { code, message }, requestId }；当前空间列表尚不分页。认证参数和一年有效期见文末“JWT 调试约定”。

## 后续设计范围

以下通用分页、ETag、幂等键、开放 API 与资源管理约定是后续规划，不代表当前基础接口已经实现。

## 通用规则

控制台 `/api/v1` 使用 NestJS `@nestjs/jwt` 签发的 Bearer JWT；开放 `/open/v1` 使用绑定应用的 Bearer API Key。全部资源在服务端校验工作空间归属，前端传入 workspaceId 不构成授权。

W 下文代表 `/api/v1/workspaces/{workspaceId}`。

单资源返回 `{data, requestId}`；列表返回 `{data, page:{nextCursor,hasMore},requestId}`。错误返回 `{error:{code,message,details?},requestId}`。时间为 UTC ISO 8601。limit 默认 20，最大 100；游标绑定排序和查询条件。

创建返回 201，后台任务提交返回 202，删除成功返回 204。草稿读取返回 ETag，保存必须携带 If-Match，过期返回 412；缺失前置条件返回 428。对无法访问的跨空间资源返回 404。

运行与发布支持 Idempotency-Key：作用域绑定主体、路径和请求摘要；相同键相同内容返回原资源，不同内容返回 409。保留时间及过期后语义在实现文档中明确。

## 身份与工作空间

| 方法         | 路径                  | 用途                             |
| ------------ | --------------------- | -------------------------------- |
| POST         | /api/v1/auth/register | 注册并自动登录，创建个人工作空间 |
| POST         | /api/v1/auth/login    | 登录                             |
| POST         | /api/v1/auth/logout   | 撤销当前 JWT                     |
| GET          | /api/v1/auth/me       | 当前身份                         |
| GET/POST     | /api/v1/workspaces    | 列表、创建                       |
| GET          | W/members             | 成员列表                         |
| PATCH/DELETE | W/members/{userId}    | 修改角色、移除                   |

角色 owner/admin/editor/viewer；初始化管理员走本地初始化脚本。现已包含邮箱密码注册；注册自动创建个人工作空间并签发 JWT。邮箱验证、邮件邀请和密码找回尚未实现。

## 应用、草稿和发布

| 方法             | 路径                                         | 用途              |
| ---------------- | -------------------------------------------- | ----------------- |
| GET/POST         | W/apps                                       | 列表、创建        |
| GET/PATCH/DELETE | W/apps/{appId}                               | 详情、修改、归档  |
| GET/PUT          | W/apps/{appId}/workflow/draft                | 读取/保存，乐观锁 |
| POST             | W/apps/{appId}/workflow/validate             | 校验给定定义      |
| GET              | W/apps/{appId}/workflow/versions             | 不可变版本列表    |
| GET              | W/apps/{appId}/workflow/versions/{versionId} | 版本详情          |
| POST/GET         | W/apps/{appId}/releases                      | 发布、历史        |
| DELETE           | W/apps/{appId}/release                       | 停止新公开调用    |

发布请求区分 `{source:"draft",revision}` 与 `{source:"version",versionId}`，草稿 revision 过期返回冲突。发布过程重新校验流程、连接和知识库访问。回滚创建新发布记录。

## 执行

| 方法     | 路径                              | 用途                    |
| -------- | --------------------------------- | ----------------------- |
| POST/GET | W/apps/{appId}/executions         | 提交、历史              |
| GET      | W/executions/{executionId}        | 状态、输出、用量        |
| GET      | W/executions/{executionId}/nodes  | 节点详情                |
| GET      | W/executions/{executionId}/events | SSE，Last-Event-ID 补读 |
| POST     | W/executions/{executionId}/cancel | 请求取消                |

控制台执行请求：`{source:{type:"draft",revision},inputs}` 或 `{source:{type:"version",versionId},inputs}`。提交时固定快照，202 返回 id、status、versionId（若有）、eventsUrl。

状态：queued/running/cancelling/succeeded/failed/cancelled；超时记录 failed 与 TIMEOUT 错误码。节点另有 pending/running/succeeded/failed/skipped/cancelled。

事件：execution.queued、execution.started、node.started、node.completed、node.skipped、node.failed、output.delta、execution.completed、execution.failed、execution.cancelled。事件包括递增 id、executionId、时间、nodeId（适用时）和载荷。未知未来事件应由客户端忽略并保留最终结果查询能力。

终态流补完后关闭；断开不取消；超过事件保留期返回 410，可查询最终执行结果。开放 API 使用 fetch 流读取以携带 Authorization，不把 API Key 放 URL。

## 知识与文件

| 方法             | 路径                                                    | 用途                         |
| ---------------- | ------------------------------------------------------- | ---------------------------- |
| GET/POST         | W/knowledge-bases                                       | 列表、创建                   |
| GET/PATCH/DELETE | W/knowledge-bases/{kbId}                                | 详情、修改、删除             |
| POST             | W/files                                                 | multipart 上传原文件         |
| GET              | W/files/{fileId}/content                                | 鉴权下载                     |
| GET/POST         | W/knowledge-bases/{kbId}/documents                      | 列表、从 fileId 创建入库任务 |
| GET/DELETE       | W/knowledge-bases/{kbId}/documents/{documentId}         | 状态、删除                   |
| POST             | W/knowledge-bases/{kbId}/documents/{documentId}/reindex | 重建索引                     |
| GET              | W/knowledge-bases/{kbId}/documents/{documentId}/chunks  | 分段预览                     |
| POST             | W/knowledge-bases/{kbId}/search                         | 检索测试                     |

search 请求 `{query,topK,scoreThreshold?}`；返回 chunkId、documentId、content、source、score、embeddingProfileId。score 是相关性度量，不标为概率。检索范围由服务端注入，客户端不能提交任意 Qdrant filter 或 collection。

文档状态区分 uploaded/queued/parsing/embedding/indexing/ready/failed/deleting。已有有效代次时，重建状态独立于可检索状态。切换嵌入模型属于索引重建，不作为普通无副作用 PATCH。

## 模型与密钥

| 方法         | 路径                                      | 用途       |
| ------------ | ----------------------------------------- | ---------- |
| GET/POST     | W/model-connections                       | 列表、创建 |
| PATCH/DELETE | W/model-connections/{connectionId}        | 修改、停用 |
| POST         | W/model-connections/{connectionId}/test   | 连接测试   |
| GET          | W/model-connections/{connectionId}/models | 模型列表   |
| GET/POST     | W/apps/{appId}/api-keys                   | 列表、签发 |
| DELETE       | W/apps/{appId}/api-keys/{keyId}           | 撤销       |

模型凭证加密存储，不返回原文；API Key 只存摘要、首次签发返回原文。连接地址执行出站策略，本地模型通过显式配置放行。

## 开放接口

| 方法 | 路径                                     | 用途             |
| ---- | ---------------------------------------- | ---------------- |
| POST | /open/v1/apps/{appId}/executions         | 当前发布版本运行 |
| GET  | /open/v1/executions/{executionId}        | 查询自己的执行   |
| GET  | /open/v1/executions/{executionId}/events | 订阅自己的事件   |
| POST | /open/v1/executions/{executionId}/cancel | 取消自己的执行   |

开放请求仅接受 `{inputs}`，不能指定草稿或任意版本。Key 既绑定应用，也需校验其执行权限；执行查询绑定发起 Key 或经授权的调用主体，不能因同属应用就默认互读。撤销 Key 后停止新的受保护请求。

聊天应用的 conversation/message 端点和 OpenAI 兼容层在完成基础执行契约后细化，不提前声明兼容。

## 合同维护与验收

contracts 是唯一请求/响应模型来源；实现时生成 OpenAPI 和 api-client，CI 检查漂移。上述 Markdown 是设计说明，尚非生成的 OpenAPI。

接口验收至少覆盖：跨空间资源、角色不足、重复提交、旧草稿覆盖、并发发布、Key 撤销、非法文件、入库失败、索引切换、取消竞态、SSE 断线补读与过期。

## JWT 调试约定

登录与注册成功响应的 data 包含 user、accessToken、tokenType（Bearer）和 expiresIn（31536000 秒）。所有受保护接口携带 `Authorization: Bearer <accessToken>`；不再接受旧 Cookie 或自定义 token 请求头，也不需要 Origin/CSRF。`GET /api/v1/auth/me` 无请求体，返回当前 user。

JWT 使用独立 JWT_SECRET、HS256、issuer=zhiliu-api、audience=zhiliu-client；验证签名和有效期后检查数据库令牌摘要记录。保留数据库撤销状态以保证 POST /api/v1/auth/logout 后立即失效。有效期 1 年（365 天），目前不提供刷新令牌，过期重新登录。前端存储于当前标签页 sessionStorage。旧 Session 实现基线为提交 0d3c6a7。

认证实现使用 NestJS Passport Local/JWT 策略。LocalStrategy 的账号字段为 email，不使用 username；接口路径和响应格式保持不变。登录经限速和输入校验后才执行密码验证；JWT 经签名和有效期验证后继续检查数据库撤销状态。具体结构见 apps/api/README.md。

## 第二期开发进度（2026-12-06）

已编写 Apps/Workflows NestJS 模块、共享工作流协议、App 与 WorkflowDraft 增量迁移。新增 9 个接口，采用现有 Bearer JWT 和空间角色校验，草稿保存使用 If-Match 防止覆盖。已接入应用工作台与 XYFlow 编辑器；增量迁移已应用，接口集成检查通过。详见 [第二期记录](phases/02-apps-workflow-editor.md)。

数据库启动后执行 `pnpm db:check`、`pnpm db:migrate`；协议测试 `pnpm test:workflow-schema`，临时端口 API 集成检查 `pnpm test:workflows`。不需要重新 seed，不会重置现有账号。开发记录网页新增第二期入口，表与接口由源码生成。

前端访问 `/` 创建应用后进入 `/w/{workspaceId}/apps/{appId}/workflow`。支持自动/手动保存、校验、撤销重做、只读、失败重试及冲突保全。已在浏览器验证创建、配置、保存和刷新恢复；窄屏与异常浏览器交互待人工验收。本期不执行流程。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

2026-12-06 提交验收补充：TypeORM 版本的类型、认证回归及二期 API 检查已重新通过。浏览器已确认窄屏无横向溢出、Cmd+S、412 本地保留及离开确认；断网、401 恢复与确认加载远端后的最终结果尚未验收。三期真实执行目前仅为方案草案，详见 docs/phases/03-workflow-execution-plan.md。


## 第三期执行链路（2026-12-07）

已增加独立执行引擎、WorkflowRun/WorkflowNodeRun/WorkflowRunEvent 三表、运行 API、Worker 队列和编辑器测试运行面板。支持开始/大模型/条件/结束节点、不可变快照、SSE 文本与节点事件、取消、历史记录和 Token 用量。HTTP、Knowledge 执行及发布尚未接入。

首个服务采用 DeepSeek，服务端默认 MODEL_BASE_URL=https://api.deepseek.com、MODEL_IDS=deepseek-flash。请将新密钥仅放本机 .env 的 MODEL_API_KEY，不提交、不发聊天。配置后由使用者重启 API 与 Worker；数据库只需 pnpm db:migrate，不必重新 seed。pnpm model:check 是实际服务连通检查，未配置时明确退出；pnpm test:engine 和 pnpm test:execution 使用测试服务验证内部链路。

详细协议、字段、接口和已通过/未验收项见 docs/phases/03-workflow-execution.md，网页 /development/phase-3。当前真实 DeepSeek 调用和浏览器运行全链路仍未验收，不能将 fixture 成功当成真实生成成功。


## 按阶段导入 Apifox（2026-12-07）

开发记录 `/development#api` 已按引入阶段分组：一期新增 8 个、二期新增 9 个、三期新增 6 个。阶段文件仅包含本期新增接口，不重复前期接口。首次可导入全量文件，后续按阶段增量导入。

- 一期：`http://localhost:4300/openapi/phase-01.json`（认证、工作空间、健康检查）。
- 二期：`http://localhost:4300/openapi/phase-02.json`（应用、草稿、校验）。
- 三期：`http://localhost:4300/openapi/phase-03.json`（模型、运行、取消、SSE）。
- 全量：`http://localhost:4300/openapi/all.json`。

文件下载位于 apps/web/public/openapi；逐期清单位于 docs/api；操作指引 `/api-guide`。执行 `pnpm docs:generate` 更新目录、Markdown 清单与 OpenAPI，执行 `pnpm test:openapi` 检查路由覆盖、分期唯一性、引用、认证和关键契约。请求 Schema 从 API Zod 定义转换，业务图校验/权限仍以服务端为准；导入文件中没有真实 JWT、模型密钥或账号密码。

Apifox 导入后先用一期登录获取 accessToken 并配置 Bearer JWT。草稿 PUT 使用读草稿响应的 ETag 原样填 If-Match；运行 POST 使用最新 revision；SSE 使用 Bearer JWT 和 after 游标。URL 已带 /api/v1，不能再把 /api/v1 重复添加到服务地址。当前没有在 Apifox 客户端实际执行导入验收。


## UI 升级与接口增量（2026-12-07）

本轮前端统一组件与页面布局，不新增业务 API，不调整 Bearer JWT、ETag/If-Match、revision 或 SSE 协议。Apifox 仍按一期 8、二期 9、三期 6 个端点导入；UI 记录入口 /development#ui。


## 四期模型连接接口（2026-12-07）

本期新增 4 个端点，详见 docs/api/phase-04.md 和 /openapi/phase-04.json。所有连接写入及测试需要 owner/admin，成员可列表读取。POST Body 为 name/baseUrl/apiKey/models 及可选 enabled/tokenParameter/disableThinking；PATCH 省略 apiKey 保留旧密钥，停用使用 enabled:false；测试 Body {model} 返回 {ok,model,durationMs,errorCode?}。列表/写入均不返回 apiKey/encryptedKey。三期 GET /workspaces/:workspaceId/models 扩展 legacyConfigured 与 connections，旧 configured/models 保留。测试不是流式业务运行，不保存生成文本。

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
