# 第五期：应用发布与调用

日期：2026-12-08。OpenAI 验收暂缓；本期以 DeepSeek 为实际调用目标。以下为当前实现，实际验证结果在文末单列，不把 fixture 当作真实供应商生成。

## 需求与验收

管理员在编辑器保存草稿 → 发布与 API → 发布已保存修订号 → 成员打开使用页面 → 输入 → 提交 → 查看结果和自己的历史。管理员可签发固定版本 API Key，业务系统异步提交并查询结果；可撤销或停止发布。

发布管理 `/w/{workspaceId}/apps/{appId}/publish`；成员使用 `/w/{workspaceId}/apps/{appId}/use`。两页需要登录 JWT。外部业务 API 使用独立应用密钥，不接受 JWT。网页沿用 Tailwind / shadcn 和现有明暗主题。

验收标准：修改草稿不影响已发布流程，v2 发布不改变已有 API Key 的 v1 绑定；非成员 404；viewer 可运行但不可发布、签发或撤销；密钥只在创建时显示一次；停用和限流不会静默绕过。没有匿名公共分享、付费套餐、知识库、对话记忆、工具执行或 OpenAI 真实验收。

## 架构与目录

新增 NestJS publications feature module，Controller 负责路由/校验/响应；PublicationsService 负责发布、权限、固定版本调用和事务；AppKeyGuard 校验高熵应用令牌。沿用 Passport JWT，不修改 main.ts。RunsModule 导出 RunsService，共享模型与输入校验、最多 5 个排队/执行任务的上限以及持久化队列。Worker 不需要另一套执行引擎。

管理请求 → JWT Guard → Zod Pipe → Service → TypeORM 事务 → App 行锁 → 发布快照或签发密钥。成员/API 调用 → 选择已发布快照 → 共用 enqueue → WorkflowRun → 现有 Worker → 持久结果。应用密钥调用在 App 锁之后获取密钥行锁，避免并发计数、撤销和创建任务互相覆盖。

快照冻结流程定义、schemaVersion 和来源修订号；连接只保存 ID，服务端模型凭据、环境配置和供应商模型行为不冻结。排队后的连接停用仍可能使任务失败，不承诺模型层面的完全可重现。改名只改变应用显示名称。

## 数据库

本期新增两张表，业务表合计 13 张；增加字段、不重置数据，synchronize=false。迁移 Publications1796800000000 在同一迁移事务创建结构。

| 模型 | 字段 / 索引 / 约束 |
|---|---|
| WorkflowRelease | id；workspaceId→Workspace；appId→App；version 正整数；sourceRevision；schemaVersion；definition JSONB；createdById→User；createdAt。UNIQUE(appId, version)。数据库 BEFORE UPDATE 触发器拒绝修改快照，无编辑/删除版本 API。 |
| AppApiKey | id；workspaceId→Workspace；appId→App；releaseId→WorkflowRelease；name；tokenHash（SHA-256，select:false，唯一）；prefix；createdById→User；rateLimitPerMinute（1–60）；windowStart；windowCount；lastUsedAt；expiresAt；revokedAt；createdAt。appId 索引。 |
| App 增量 | publishedReleaseId→WorkflowRelease，可空；停止发布时置空，不删除历史快照。 |
| WorkflowRun 增量 | releaseId、apiKeyId 可空外键；source=draft/published/api，旧记录默认 draft。索引(appId, createdById, source, createdAt)。revision 仍为来源草稿修订号，发布身份以 releaseId 追踪。 |

归档阻止新的发布和调用；恢复后保留当前发布指针和历史。停止发布会阻止成员/API 新调用，API 结果查询也停止；已经接受的 Worker 任务继续执行，不自动取消。无硬删除入口；迁移回滚需先备份并人工处理版本历史。

发布在 App 行锁下分配递增版本，同一当前发布的来源修订号重复提交返回同一快照；草稿修订变化返回 412。停止后重新发布相同草稿仍可生成新发布号。发布读取服务端已保存版本，编辑器未保存内容不会被悄悄发布。

## 接口与 Apifox

第五期新增 **12 个接口**，全量 **39 个**。`W=/api/v1/workspaces/{workspaceId}/apps/{appId}`。前四期端点不重复计为新增。二期 App 响应追加 publishedReleaseId，三期 Run 响应追加 releaseId/apiKeyId/source；如需刷新旧端点的响应 Schema，可重新导入 phase-02/phase-03 或全量文件。可导入 `/openapi/phase-05.json`，全量 `/openapi/all.json`。生成来源是 Controller、DTO/Zod 与 scripts/api-catalog.mjs，运行 `pnpm docs:generate`。

| 方法 | 路径 | 输入和结果 |
|---|---|---|
| GET | W/releases | 最近 50 个版本摘要与 publishedReleaseId；无节点配置 |
| POST | W/releases | `{revision}` → 201 发布摘要；来源修订变化 412 |
| GET | W/published | 当前应用名称、版本、输入/输出字段；未发布 404 |
| DELETE | W/published | 停止发布，204 |
| POST | W/published/runs | `{releaseId,inputs}` → 202；当前版本已换 412 |
| GET | W/published/runs | 本人最近 20 条成员应用运行 |
| GET | W/published/runs/{runId} | 本人运行状态、输入、输出、错误、时间；不返回流程定义 |
| GET | W/api-keys | 管理员最近 100 条密钥摘要 |
| POST | W/api-keys | `{name,releaseId,expiresInDays?,rateLimitPerMinute?}` → 201，原值 apiKey 只出现一次 |
| DELETE | W/api-keys/{keyId} | 撤销，204 |
| POST | /api/v1/invoke/apps/{appId}/runs | 应用 Key；`{inputs}` → 202 任务，不接受 releaseId、模型或流程覆盖 |
| GET | /api/v1/invoke/apps/{appId}/runs/{runId} | 应用 Key；仅查询此密钥创建的任务 |

响应沿用 `{data,requestId}`，204 无响应体；错误 `{error:{code,message},requestId}`。未登录/密钥错误 401，成员权限不足 403，空间或资源不符 404，输入/流程不合法 400，归档/停止/模型不可用 409，修订或当前发布版本变化 412，队列满或密钥限流 429。

请求示例：先 POST W/releases `{"revision":2}`，取得 data.id；POST W/api-keys `{"name":"业务系统","releaseId":"实际版本ID","expiresInDays":90,"rateLimitPerMinute":20}`。仅签发时私下保存 data.apiKey，然后：

```sh
curl -X POST http://127.0.0.1:4301/api/v1/invoke/apps/APP_ID/runs \
  -H "Authorization: Bearer $APP_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"inputs":{"query":"请用三句话介绍工作流"}}'

curl http://127.0.0.1:4301/api/v1/invoke/apps/APP_ID/runs/RUN_ID \
  -H "Authorization: Bearer $APP_API_KEY"
```

创建返回 queued，定期 GET 直到 succeeded/failed/cancelled；succeeded 时读取 output。网络错误不应直接盲目重发 POST，本版没有 Idempotency-Key；GET 不消耗创建配额，但本版没有独立的全局查询流量限制。业务 API 暂不提供 SSE/取消端点；管理界面仍复用三期监控与取消。

## 前端与权限

工作台卡片和编辑器新增“发布与 API”入口。管理页分“发布版本”和“API Key 与调用”标签：显示服务端已保存修订号，发布与停止均需页面确认；新密钥直接显示完整明文并自动换行，可复制或隐藏，刷新无法找回。不会写入 localStorage、文档或日志。第五期接口统一 Cache-Control: no-store，避免缓存密钥或个人结果。

成员使用页按 Start 字段生成文本/数字/布尔表单，保留 false 和 0，跳过未填选填值，服务端重复校验。提交后每秒查询所选运行，终态停止轮询；切换、卸载时取消旧请求，避免旧响应覆盖新选择。失败不自动重提 POST；版本变化保留输入，明确提示先保存输入再重新加载。窄屏单列，桌面输入/结果双列。

owner/admin 可发布、停止、管理密钥；editor/viewer 可读版本、使用成员页。非成员资源隐藏为 404。成员使用端点仅能读自己的历史；原三期管理端点 owner/admin/editor 可排查运行，viewer 对其他人的成员/API 运行返回 404，原草稿只读行为保留。

应用密钥由 32 个随机字节生成，数据库仅存 SHA-256 摘要与识别前缀。默认有效期 90 天，可选 1–365 天；默认每分钟创建 20 个任务，可选 1–60。固定 UTC 分钟窗口使用数据库时间和行锁，多个 API 进程共享计数，只有成功创建任务才计数，边界分钟可出现突发。此限额不是供应商 Token/费用预算。密钥撤销、过期或签发者失去 owner/admin 身份后拒绝新请求；无法读取其他密钥的运行。

## 启动与操作

1. 运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，不必重新 seed。
2. 由使用者手动重启 API、Worker 和前端，加载新增结构与代码。开发代理配置未改，不要求新增服务。
3. 首先选用已有 DeepSeek 环境模型或网页连接，不需要 OpenAI 余额。
4. 编辑器保存可执行的 Start→LLM→End 流程，管理员发布。
5. 成员通过使用页输入并运行；业务系统用固定版本 API Key 调用。

独立开发记录 `/development/phase-5`，开发总页左侧新增第五期。命令 `pnpm test:publications` 使用随机隔离 schema、随机本地 API 端口和 fixture，不调用供应商，不启停用户服务；`LIVE_PUBLISH_TEST=true pnpm test:publications` 另加一次真实 DeepSeek 请求，可能产生少量费用。测试结束删除隔离 schema。真实密钥不写文档。

## 开发过程与验证

按“数据与快照 → 模块化 API 与 Guard → 发布/成员页面 → 权限和并发测试 → 文档生成”实现。
- `pnpm db:migrate`：用户数据库增量迁移成功，保留已有记录；不重新 seed。
- `pnpm typecheck`：10 个包通过。
- `pnpm test:publications`：隔离 schema 下通过不可变发布触发器、并发重复发布、草稿隔离、viewer 使用、个人历史、412 版本冲突、密钥散列/仅一次原值、版本绑定、并发创建限流、撤销、过期、停止/归档和签发者降权；API→Worker→结果 fixture 成功。
- `LIVE_PUBLISH_TEST=true pnpm test:publications`：在上述验收之外，真实 DeepSeek 的已发布应用创建→Worker→结果 succeeded，通过；不输出密钥或模型正文，测试 schema 已清理。本轮未调用 OpenAI。
- `pnpm test:workflows`、`pnpm test:execution`：原草稿与执行/事件回放/取消/Worker 丢失恢复回归通过；`pnpm test:jwt` 2 项通过；`pnpm test:engine` 21 项通过（Responses 仅离线 fixture）。
- `pnpm test:openapi`：4 项通过，39 个端点逐期不重叠，JWT 与 AppApiKeyAuth 分离、发布条件和请求 Schema 存在。
- 隔离临时目录执行 `next build --webpack`，编译、TypeScript、页面生成通过；包含 publish/use 和 phase-5 路由。未占用用户 .next 或端口。
- 浏览器控制初始化 15 秒超时，本轮未做点击、移动端布局、键盘、刷新后的历史恢复验收，不能将类型检查/构建等同于页面验收。没有启停用户手动管理的服务。

### 应用 API Key 业务调用实测（2026-12-08）

使用用户签发的应用密钥，对本机 API 的已发布应用提交 `{"inputs":{"query":"你好"}}`。POST /api/v1/invoke/apps/{appId}/runs 返回 HTTP 202、source=api、status=queued；使用相同密钥查询返回的任务 ID，GET 返回 HTTP 200、status=succeeded、output 为 `{"answer":"Hello."}`、errorCode=null。任务从创建到完成约 1.53 秒，执行约 0.64 秒。确认本次鉴权、异步执行和结果读取正常；未测试限流、过期和撤销，不将本次调用推断为所有模型可用。测试没有启停服务，密钥原值未写入仓库或记录。

## 操作反馈补充（2026-12-08）

模型服务的测试/保存/启停新增 Sonner 进行中→成功或失败提示，测试按钮显示旋转图标和“测试中”，结果保留在对应卡片，ok:false 使用错误提示；请求期间阻止重复提交，表单禁用。编辑与预设也有确认提示。发布/密钥操作、复制密钥和成员运行提交/完成增加提示，提交与执行成功分开。后续异步按钮遵循 AGENTS.md 的反馈约定。只改前端反馈，不改变接口或自动重复调用模型。

验证：全仓 typecheck 10 包通过；本轮不发起真实模型请求。页面点击验收未执行，不能以类型检查代替浏览器验收。

## 用户应用业务 API 实测（2026-12-08）

使用用户指定应用 cmxbn4k6p00032wh4tn8fme0d 的最新签发应用密钥，对正在运行的 4301 API 实际调用，不启停服务、不改草稿或发布版本。密钥只用于请求，不写文档；临时诊断脚本已删除。绑定 v1 / 来源 r56。

POST invoke/apps/{appId}/runs 返回 202 queued，运行 ID d523701f-139e-4cad-a953-605999559077；同一密钥 GET 对应运行返回 200 succeeded，output.answer 有真实文本，errorCode=null，source=api。结果保留在用户数据库，未删除该运行。终端原截图同时出现 INVALID_API_KEY 与 command not found: -H，URL 行缺少续行符使请求头未传入；正确发送 Authorization 后认证及执行均通过。

## 密钥显示调整（2026-12-08）

按用户要求，新签发的应用 API Key 在页面直接显示完整值，不再用密码框圆点遮挡；对应列表卡片在本次页面内也显示完整值。刷新或主动隐藏后不再可读。旧记录仅有 SHA-256 摘要，无法恢复，列表明确标注“密钥前缀”而不是用圆点暗示存在可展开的完整值；如未保存原值，需要重新签发。没有新增明文持久化或 localStorage 存储。

## API 执行命令与概念说明（2026-12-08）

发布页“API Key 与调用 → 业务调用方式”增加终端命令区域：macOS zsh 隐藏输入已保存的 Key、单行创建命令、填写 data.id 后生成的查询命令，每条支持复制反馈。不把完整密钥嵌入命令示例，不自动执行。query 示例需与发布版 Start 字段匹配。

打开管理页不产生 Key；保存生成草稿修订号 rN，发布生成快照 vN，点击签发才生成随机 Key。一份版本可签发多把密钥，一把密钥可重复创建多次运行，每次运行产生新的 runId。修改输入、流程版本或模型生成波动可能影响内容；更换同版本 Key 本身不改变流程。旧 Key 固定旧发布版，新发布不自动迁移旧 Key。编辑器运行下拉列表增加来源标签，区分草稿调试、成员使用和 API 调用。
