# 第三期：真实工作流执行

记录日期：2026-12-07。状态：执行链路通过隔离测试，真实 DeepSeek 浏览器运行与历史恢复已验证；供应商取消、超时及运行中重启仍待验收。

## 需求与本次范围

已保存草稿 → 填写 Start 输入 → 创建不可变运行快照 → Worker 执行 → SSE 实时节点/文本事件 → 最终输出、错误与 Token 统计。
首批执行 Start、LLM、Condition、End；HTTP 和 Knowledge 仍可编辑保存，但包含这些节点的运行请求明确拒绝，不返回模拟结果。发布不在本批范围。

## 模型选择与配置

已确认采用 OpenAI 兼容接口，首个供应商为 DeepSeek。
2026-12-07 核对官方文档：https://api-docs.deepseek.com/ 与 https://api-docs.deepseek.com/api/create-chat-completion/。
默认基地址 https://api.deepseek.com，模型 deepseek-flash，调用 chat/completions，使用 max_tokens。
密钥仅从本机 .env 的 MODEL_API_KEY 读取；不会从流程节点读取密钥或任意 endpoint。不要将密钥放进提示词、代码、文档或聊天。已在聊天出现过的密钥应撤销后重新生成；本实现不复制该密钥。

| 环境变量 | 默认 / 用途 |
|---|---|
| MODEL_BASE_URL | https://api.deepseek.com，服务端可信配置 |
| MODEL_API_KEY | 无默认值；由使用者填入本机 .env |
| MODEL_IDS | deepseek-flash，逗号分隔允许的模型标识 |
| MODEL_TOKEN_PARAMETER | max_tokens；其他兼容服务可设 max_completion_tokens |
| MODEL_DISABLE_THINKING | true；DeepSeek 使用 thinking.type=disabled，其他不支持 thinking 字段的兼容服务应设 false |
| MODEL_TIMEOUT_MS | 60000，每次模型请求超时，上限 180000 |
| MODEL_MAX_TOKENS | 2048，生成 Token 上限，配置上限 8192 |

不自动枚举供应商账号，不把服务地址或密钥返回前端。配置变化后由使用者重启 API 和 Worker；本次未启停用户服务。
`pnpm model:check` 发送固定的连通性测试提示词，最多生成 16 Token；缺少密钥时明确退出，不伪造成功。

## 架构与目录

- packages/workflow-engine：纯协议执行、输入校验、变量解析、条件分支、模型网关、取消和安全错误码。
- apps/api/src/runs：运行创建、列表/详情、取消、模型标识目录和 SSE。
- apps/worker/src/workflow-runner.ts：PostgreSQL 持久队列与任务执行。Worker 每 5 秒检查一次队列，每个进程同时执行一个任务。
- 编辑器 run-panel.tsx：输入表单、只读历史、取消、SSE 重连、逐步文本输出与 Token 统计。

执行时复制定义，运行固定 revision。条件分支只激活所选出口；汇合节点等待所有前驱完成或跳过，有活动入口即执行。没有活动入口的节点标记 skipped，不删除共享后代。
引用必须能在当前运行的上游输出中找到，缺失或类型错误会明确失败；条件使用固定运算符，不执行 eval。

## 本期新增库表

本期新增 3 张表，没有给前两期的表加列。迁移文件是 `packages/database/src/migrations/Execution1796590000000.ts`，只建表和索引，不重置已有数据。

| 表 | 用途 |
| --- | --- |
| `WorkflowRun` | 一次运行一条记录：任务状态、流程快照、输入输出 |
| `WorkflowNodeRun` | 这次运行里每个节点的状态、输出和用量 |
| `WorkflowRunEvent` | 运行过程中产生的事件，按序号保存，供页面实时显示和断线补看 |

五期给 `WorkflowRun` 追加了 `releaseId`、`apiKeyId`、`source` 三列，见[第五期记录](05-publications.md)的“已有表的结构变更”。

### `WorkflowRun`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 运行标识；创建运行接口返回的就是它 | 主键 |
| `workspaceId` | TEXT | 属于哪个空间 | 非空；外键 → `Workspace.id`，删除时 CASCADE |
| `appId` | TEXT | 属于哪个应用 | 非空；外键 → `App.id`，删除时 CASCADE |
| `createdById` | TEXT | 谁发起的运行 | 非空；外键 → `User.id` |
| `revision` | INTEGER | 创建时草稿的修订号 | 非空 |
| `definition` | JSONB | 创建时复制的一份流程定义；之后改草稿不影响这次运行 | 非空 |
| `inputs` | JSONB | 开始节点的输入值 | 非空 |
| `output` | JSONB | 结束节点的输出；没有成功完成时为 NULL | 可空 |
| `status` | TEXT | 状态：queued 排队中、running 执行中、succeeded 成功、failed 失败、cancelled 已取消 | 非空；默认 `queued` |
| `errorCode` | TEXT | 失败时的错误码，例如 `WORKER_LOST`、`RUN_TIMEOUT`；不含供应商返回的正文 | 可空 |
| `cancelRequested` | BOOLEAN | 有人请求取消时为 true | 非空；默认 false |
| `lastSequence` | INTEGER | 已写入的最后一条事件序号 | 非空；默认 0 |
| `workerId` | TEXT | 哪个 Worker 领取了这次运行 | 可空 |
| `leaseExpiresAt` | TIMESTAMP(3) | 租约到期时间；超过它仍是 running，说明领取它的 Worker 已经失联 | 可空 |
| `startedAt` | TIMESTAMP(3) | Worker 领取的时间 | 可空 |
| `finishedAt` | TIMESTAMP(3) | 结束时间 | 可空 |
| `createdAt` | TIMESTAMP(3) | 创建时间 | 非空；默认当前时间 |

两个索引服务于两类查询：`WorkflowRun_app_created_idx`（appId、createdAt）用于列出某个应用的运行历史；`WorkflowRun_queue_idx`（status、createdAt）用于 Worker 找排队最早的待执行任务。

### `WorkflowNodeRun`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `runId` | TEXT | 属于哪次运行 | 复合主键的一部分；外键 → `WorkflowRun.id`，删除时 CASCADE |
| `nodeId` | TEXT | 节点在流程里的 id，例如 `start`、`llm` | 复合主键的一部分 |
| `status` | TEXT | 节点状态：running、succeeded、failed、skipped（没有输入、被跳过） | 非空 |
| `output` | JSONB | 节点的输出内容 | 可空 |
| `usage` | JSONB | 模型用量，例如 inputTokens、outputTokens | 可空 |
| `errorCode` | TEXT | 节点失败时的错误码 | 可空 |
| `startedAt` | TIMESTAMP(3) | 开始时间 | 可空 |
| `finishedAt` | TIMESTAMP(3) | 结束时间 | 可空 |

一次运行里每个节点最多一行，所以 `runId` 加 `nodeId` 合起来做主键。节点反复产出内容时更新同一行，不新增行。

### `WorkflowRunEvent`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `runId` | TEXT | 属于哪次运行 | 复合主键的一部分；外键 → `WorkflowRun.id`，删除时 CASCADE |
| `sequence` | INTEGER | 事件序号，从 1 开始递增 | 复合主键的一部分 |
| `payload` | JSONB | 事件内容：nodeId、status，以及文本片段、输出或用量 | 非空 |
| `createdAt` | TIMESTAMP(3) | 写入时间 | 非空；默认当前时间 |

### 这一期新出现的词

| 词 | 含义 | 在本项目里 |
| --- | --- | --- |
| 任务队列 | 不在网页请求里直接执行耗时工作，而是先把任务记成一行，由后台进程来取。 | `WorkflowRun` 里 status 为 queued 的行就是排队中的任务 |
| 领取 | Worker 用一条“更新并返回”的语句把一行 queued 改成 running，改成功的才算拿到这个任务。 | `WorkflowRunner.runOnce` |
| FOR UPDATE SKIP LOCKED | 领取时锁住选中的行，并且跳过已被别人锁住的行。多个 Worker 同时领取时各拿各的，不会拿到同一行，也不用互相等待。 | 领取语句里的子查询 |
| 租约 | 领取时写入的到期时间。到期后任务仍是 running，说明领取者已经失联，别的 Worker 可以把它标记为失败。本期不自动重跑，因为重跑会再次调用模型。 | `WorkflowRun.leaseExpiresAt` |
| 快照 | 创建运行时复制并保存的那份流程定义。之后草稿怎么改，这次运行都按快照执行。 | `WorkflowRun.definition` |
| SSE | Server-Sent Events。服务器通过一个持续打开的 HTTP 连接，不断向浏览器推送文本事件。 | `/runs/{runId}/events` 接口 |
| 事件序号与回放 | 每条事件带递增序号并保存到数据库。浏览器断线后带上“最后收到的序号”重新连接，服务器把之后的事件补发出来。 | `WorkflowRunEvent.sequence`、接口参数 `after` |

### 实现细节：一次运行在各表里留下什么

| 步骤 | 谁在做 | 对表做了什么 |
| --- | --- | --- |
| 1 创建 | API `RunsService.create` | 开启事务，锁住 `App` 行并确认未归档；读取 `WorkflowDraft`，修订号必须与请求一致，否则返回 412 |
| 2 检查 | API `checkDefinition`、`validateInputs` | 确认流程可执行、节点里的模型和知识库可用、输入符合开始节点的字段定义 |
| 3 限额 | API `enqueue` | 数 `WorkflowRun` 里该应用处于 queued 或 running 的行数，达到 5 行返回 429 |
| 4 入队 | API | 插入一行 `WorkflowRun`：status 为 queued，复制 definition 和 inputs。接口返回 202 和运行 id，此时模型还没被调用 |
| 5 领取 | Worker `WorkflowRunner.runOnce` | 先把租约已过期的 running 行标记为 failed（错误码 WORKER_LOST）；再用 SKIP LOCKED 认领最早的一行 queued，改成 running，写入 workerId、startedAt 和 5 分钟后的 leaseExpiresAt |
| 6 执行 | Worker `executeWorkflow` | 按快照逐个节点执行，每产生一个事件调用一次 `record` |
| 7 记录事件 | Worker `record` | 开启事务，锁住 `WorkflowRun` 行并确认仍是本 Worker 的 running 任务；lastSequence 加 1；插入一行 `WorkflowRunEvent`；新增或更新该节点在 `WorkflowNodeRun` 里的那一行 |
| 8 取消 | API `RunsService.cancel`，Worker | API 把 cancelRequested 设为 true；还在排队的直接改成 cancelled。执行中的由 Worker 每 500 毫秒查一次这一行，发现后中止模型请求 |
| 9 结束 | Worker | 以“id 相同、workerId 相同、仍是 running”为条件，把 status 改成 succeeded、failed 或 cancelled，并写入 output 和 finishedAt |

第 9 步的条件是为了防止已经失联的旧 Worker 在恢复后把结果写回来：它的 workerId 对不上，或者状态已经不是 running，更新就不会生效。单次运行超过 3 分钟会被中止，错误码为 RUN_TIMEOUT。

浏览器查看运行时打开 SSE 接口，服务器每 500 毫秒读取一次 `WorkflowRunEvent` 里序号大于游标的行并推送；每批也会确认登录会话仍然有效。运行结束且事件全部发完后发送 complete 事件并关闭连接。

运行状态 queued / running / succeeded / failed / cancelled。运行快照与输入输出是空间内业务数据，仅成员可读。错误日志不存供应商响应正文、密钥或思考内容。
领取任务使用 FOR UPDATE SKIP LOCKED，防止多 Worker 重复领取。应用行锁串行检查并限制每个应用最多 5 个排队/执行中的任务。单次运行限时 3 分钟。
Worker 领取后设置 5 分钟租约；进程丢失后由后续 Worker 轮询标记 WORKER_LOST，明确失败，不自动重新调用模型。排队取消立即生效，运行中取消轮询间隔 500ms，并通过 AbortSignal 中止模型传输。
暂未提供运行清理与历史保留期限配置；历史包含业务内容，部署前需按实际数据要求制定留存策略。

## API

W=/api/v1/workspaces/{workspaceId}，A=W/apps/{appId}，全部复用 Bearer JWT。

| 方法 | 路径 | 请求 / 响应 |
|---|---|---|
| GET | W/models | {configured,models}；仅返回本地配置状态与允许的模型标识，不宣称供应商可用 |
| POST | A/runs | {revision,inputs}；202 运行记录；按当前已保存 revision 创建快照 |
| GET | A/runs | 最近 20 次运行摘要，创建时间和 ID 降序 |
| GET | A/runs/{runId} | 运行快照、输入输出、节点执行与错误 |
| POST | A/runs/{runId}/cancel | 200 当前运行状态，已结束任务保持原状态 |
| GET | A/runs/{runId}/events?after=0 | SSE，node / complete / auth_error / error 事件；id 为递增 sequence，断线后按 after 回放 |

写操作限 owner/admin/editor，viewer 可查看历史与事件，非成员/资源归属错误返回 404；成员只读写入返回 403。
其他错误：400 输入或配置错误 / UNSUPPORTED_NODE；409 APP_ARCHIVED / MODEL_NOT_CONFIGURED；412 REVISION_CONFLICT；429 RUN_LIMIT。
SSE 每批检查空间权限和会话是否仍有效，退出登录后停止推送；连接关闭后清理循环。事件写库与序号递增在同一事务中完成。模型文本聚合后推送，保留最后完整输出；不发送 reasoning_content。

## 前端流程

编辑器右侧展开“测试运行与调试记录”。先保存草稿，按 Start 类型输入参数，创建任务。
未配置密钥会显示明确提示；模型节点必须填允许列表内的标识。运行结果按实际状态显示，未调用模型时无模拟成功结果。
查看最近 20 条记录、节点状态、逐步生成内容与 Token 用量；SSE 中断后可重新连接，运行继续在 Worker 执行；切换记录或离开页面会中止客户端流读取。

## 验证证据

- 引擎/网关 10 项测试通过：输入类型、不可变快照、true/false 分支与共享汇合、取消、错误正文隔离、未知节点、网关白名单、本地 HTTP 通信、SSE 文本与 usage 拼接。
- TypeORM 增量迁移已应用，已有账号和工作空间保留。
- 隔离 schema 集成检查通过：草稿修订约束、输入、真实数据库持久化、两个 Worker 仅一次领取、运行快照、角色/空间隔离、SSE 回放、运行中与排队取消、丢失 Worker 恢复。测试响应为 fixture，不代表 DeepSeek 真实生成。
- 全仓类型检查：9 个包通过。
- 浏览器工具本次连续超时，页面运行链路未验收。
- 新 MODEL_API_KEY 尚需本机配置；不使用已暴露的聊天密钥。因此尚未完成真实 DeepSeek 连通性验收。

命令：pnpm test:engine；pnpm test:execution；pnpm model:check。
集成检查创建随机 PostgreSQL schema，并在 finally 删除该测试 schema，不重启数据库，不删除用户业务空间。测试 API 监听随机独立端口。

## 后续验收

新密钥配置后先运行 model:check，再用新应用配置 deepseek-flash，完成创建运行、真实生成、流式显示、取消、刷新查看历史及服务重启检查。三期完成前保持此记录的未验收项可见。

收尾回归：pnpm test:workflows、pnpm test:api、pnpm test:jwt 均通过；API 与 Worker 的 tsup 构建通过。pnpm model:check 实际退出码 2，原因是本机 MODEL_API_KEY 尚未配置，没有调用 DeepSeek；需配置新密钥后继续真实服务验收。


## DeepSeek 本机配置与真实连通检查（2026-12-07）

已按用户明确授权，将用户提供的密钥配置到本机 .env 的 MODEL_API_KEY；原有数据库、认证等设置已保留。.env 被 Git 忽略且未跟踪，文件权限为 600，密钥未写入代码、文档或提交。

`pnpm model:check` 已真实调用 DeepSeek 并成功收到文本响应；本次供应商返回 inputTokens=13、outputTokens=1。此结果只证明模型服务连通，不等同于浏览器 → 运行 API → Worker → SSE 的完整链路已验收。此前“尚未配置密钥”的记录属于本次配置之前的历史状态。

现有 API 与 Worker 进程在启动时读取环境变量，需使用者重新启动后加载新 .env；本次没有启停用户管理的服务。重新启动后，在大模型节点填写 deepseek-flash，先保存，再从测试运行面板输入 Start 参数进行完整运行验收。


## 修复：重启后模型密钥仍未生效（2026-12-07）

原因：根目录 dotenv 已加载 .env，但 Turborepo 严格环境过滤没有声明 MODEL_*，API/Worker 子进程收不到模型配置。仅 pnpm model:check 直连成功不能证明 pnpm dev 启动链路正常。

修复：turbo.json 为 @zhiliu/api#dev 和 @zhiliu/worker#dev 显式声明 passThroughEnv: ["MODEL_*"]，前端任务不透传模型密钥。原有数据库/JWT 配置保持不变，不改成宽松模式。

验证：node --test scripts/model-env.test.mjs 通过，检查配置包声明的全部模型变量；在独立 4319 端口经 dotenv → turbo → API 启动并登录，模型目录实际返回 configured=true、deepseek-flash。临时进程已关闭，未启停用户 4300/4301 服务。

操作：停止旧的根目录开发命令，在项目根目录重新运行 pnpm dev。必须重新启动 Turbo 启动器；仅 tsx 自动重载或只刷新网页仍继承旧环境。随后在编辑器点击“刷新记录”，现在会同时刷新模型配置状态，也可整页刷新。


## 本阶段 API 与 Apifox 导入（2026-12-07）

本期新增接口见 [分期清单](../api/phase-03.md)。仅导入本期增量：`http://localhost:4300/openapi/phase-03.json`。全量文件为 `/openapi/all.json`，已按阶段分组。操作说明见 `/api-guide`，开发记录的 API 页可筛选阶段。所有文件由 `pnpm docs:generate` 生成，不包含真实凭据。


## 浏览器真实运行已验证（2026-12-07）

修复 Turbo 模型变量透传并按用户授权重新启动开发服务后，浏览器中“DeepSeek 运行演示”应用成功创建运行（r2，运行标识前缀 d19f8c7a）。输入为“第一次使用 AI 工作流，应该怎样开始？”。开始、大模型、结束节点均显示成功，DeepSeek 返回三条中文建议，供应商上报 inputTokens=34、outputTokens=43。刷新编辑器后选择历史记录，仍能查看相同最终输出和节点结果。

这完成了真实服务的浏览器 → API → Worker → DeepSeek → 事件/最终输出及历史持久化成功链路。此前浏览器超时和未加载密钥的记录属于历史尝试。取消、隔离、事件回放已有集成测试；真实供应商取消/超时与服务重启途中恢复尚未浏览器验收，不能将成功链路等同于所有生产场景验收。


## 模型接入现状与下一步（2026-12-07）

目前通过服务端环境配置接入一个 OpenAI 兼容服务，Worker 已真实调用 DeepSeek。编辑器模型字段已移除二期遗留的“资源尚未接入”提示；可用标识见测试运行面板。当前没有供应商管理网页、模型下拉选择及页面连接测试。下一步建议补齐模型管理闭环：空间内连接配置、服务端凭据加密与脱敏、连接测试、模型目录和节点选择；这部分为后续设计，尚未实现。


## UI 升级后的运行入口（2026-12-07）

编辑器右侧改为“节点配置 / 测试运行”标签，移动端通过“配置”或顶部“测试运行”打开抽屉；不再使用下方 details 折叠区。UI 改造后的真实运行与历史恢复验证见 [前端 UI 升级记录](03-ui-upgrade.md)，与此前成功链路分别记载。

模块学习目录新增应用、草稿、运行、模型、发布、空间和健康检查入口，按架构、NestJS、数据、API 和验证组织。表与接口来自生成目录，详细接口契约见 OpenAPI。

模块学习页的源码步骤由生成器从 Service 提取，API 请求模板与响应结构依据 OpenAPI 生成，示意值需要替换，不能作为实际调用结果。
