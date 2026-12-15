# 第五期：应用发布与调用

日期：2026-12-08。OpenAI 验收暂缓；本期以 DeepSeek 为实际调用目标。以下为当前实现，实际验证结果在文末单列，不把 fixture 当作真实供应商生成。

## 需求与验收

管理员在编辑器保存草稿 → 发布与 API → 发布已保存修订号 → 成员打开使用页面 → 输入 → 提交 → 查看结果和自己的历史。管理员可签发固定版本 API Key，业务系统异步提交并查询结果；可撤销或停止发布。

发布管理 `/w/{workspaceId}/apps/{appId}/publish`；成员使用 `/w/{workspaceId}/apps/{appId}/use`。两页需要登录 JWT。外部业务 API 使用独立应用密钥，不接受 JWT。网页沿用 Tailwind / shadcn 和现有明暗主题。

验收标准：修改草稿不影响已发布流程，v2 发布不改变已有 API Key 的 v1 绑定；非成员 404；viewer 可运行但不可发布、签发或撤销；新密钥支持管理员按需再次查看，旧哈希密钥无法恢复；停用和限流不会静默绕过。没有匿名公共分享、付费套餐、知识库、对话记忆、工具执行或 OpenAI 真实验收。

## 页面与接口对照图

2026-12-08 按 `publication-manager.tsx`、`published-app.tsx`、工作台入口与 publications Controller 核对。图中编号对应 Apifox 截图的接口顺序，覆盖第五期全部 12 个接口；这是入口示意图，不是运行验收截图。

![第五期页面操作与 API 对照图](/diagrams/phase-05-api-page-map.png)

| 入口 | 页面 / 发起位置 | 使用的流程 | 认证与记录 |
|---|---|---|---|
| 发布与 API | 应用卡片「发布与 API」，或编辑器同名按钮；`/w/{workspaceId}/apps/{appId}/publish` | 管理已保存草稿的发布版本、签发固定版本密钥；此页不创建运行 | 登录 JWT；发布与密钥管理限 owner/admin |
| 成员应用运行 | 应用卡片「使用应用 ↗」；`/w/{workspaceId}/apps/{appId}/use` | 打开页面加载当前发布版本，填写输入后点击「提交运行」 | 登录 JWT；`source=published`；页面显示本人最近 20 条成员运行 |
| 外部业务运行 | Apifox、curl 或外部业务后端；`/api/v1/invoke/apps/{appId}/runs` | 使用 API Key 固定绑定的发布版本；POST 创建任务，GET 查询结果 | 应用 API Key；`source=api`；查询必须使用创建任务的同一把 Key |
| 草稿测试运行（第三期对照） | 编辑器 `/w/{workspaceId}/apps/{appId}/workflow` →「测试运行」 | 当前已保存草稿 rN；调用第三期 `/runs` 等接口，不计入第五期 12 个接口 | 登录 JWT；`source=draft` |

管理页打开或刷新时读取发布版本及管理员密钥列表；点击发布、停止发布、签发或撤销分别调用对应写接口。成员使用页打开时读取输入输出定义和本人历史，提交后自动轮询单次运行结果。「业务调用方式」只展示、复制命令，不在网页内发送外部业务运行请求。

同一把有效 Key 可以创建多次运行，每次得到独立 runId。发布 v2 不会把原来绑定 v1 的 Key 自动改成 v2。POST 返回 202 表示任务已接受，需查询到 `status=succeeded` 后读取 `output`。

## 架构与目录

新增 NestJS publications feature module，Controller 负责路由/校验/响应；PublicationsService 负责发布、权限、固定版本调用和事务；AppKeyGuard 校验高熵应用令牌。沿用 Passport JWT，不修改 main.ts。RunsModule 导出 RunsService，共享模型与输入校验、最多 5 个排队/执行任务的上限以及持久化队列。Worker 不需要另一套执行引擎。

管理请求 → JWT Guard → Zod Pipe → Service → TypeORM 事务 → App 行锁 → 发布快照或签发密钥。成员/API 调用 → 选择已发布快照 → 共用 enqueue → WorkflowRun → 现有 Worker → 持久结果。应用密钥调用在 App 锁之后获取密钥行锁，避免并发计数、撤销和创建任务互相覆盖。

快照冻结流程定义、schemaVersion 和来源修订号；连接只保存 ID，服务端模型凭据、环境配置和供应商模型行为不冻结。排队后的连接停用仍可能使任务失败，不承诺模型层面的完全可重现。改名只改变应用显示名称。

## 本期新增库表

本期新增 2 张表，并给 3 张已有的表加了列；业务表合计 13 张。迁移文件是 `packages/database/src/migrations/Publications1796800000000.ts`，建表、加列、建触发器都在同一个迁移事务里完成，不重置数据，`synchronize` 保持 false。

| 表 | 用途 |
| --- | --- |
| `WorkflowRelease` | 发布版本：发布那一刻的流程定义快照，永不修改 |
| `AppApiKey` | 应用调用密钥：绑定一个发布版本，带有效期和限流计数 |

### `WorkflowRelease`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 发布版本标识；签发密钥、成员运行时用它指认“哪一版” | 主键 |
| `workspaceId` | TEXT | 属于哪个空间 | 非空；外键 → `Workspace.id`，删除时 CASCADE |
| `appId` | TEXT | 属于哪个应用 | 非空；外键 → `App.id`，删除时 CASCADE |
| `version` | INTEGER | 应用内的版本号，从 1 递增 | 非空；必须大于 0；与 appId 组成唯一索引 `WorkflowRelease_app_version_key` |
| `sourceRevision` | INTEGER | 发布时草稿的修订号 | 非空 |
| `schemaVersion` | INTEGER | 流程协议版本 | 非空 |
| `definition` | JSONB | 发布那一刻复制的流程定义。数据库触发器 `WorkflowRelease_immutable` 拒绝任何修改 | 非空 |
| `createdById` | TEXT | 谁发布的 | 非空；外键 → `User.id` |
| `createdAt` | TIMESTAMP(3) | 发布时间 | 非空；默认 NOW() |

### `AppApiKey`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 密钥记录标识 | 主键 |
| `workspaceId` | TEXT | 属于哪个空间 | 非空；外键 → `Workspace.id`，删除时 CASCADE |
| `appId` | TEXT | 属于哪个应用 | 非空；外键 → `App.id`，删除时 CASCADE；索引 `AppApiKey_app_idx` |
| `releaseId` | TEXT | 固定绑定的发布版本；发布新版本不会改动它 | 非空；外键 → `WorkflowRelease.id` |
| `name` | TEXT | 密钥名称，例如“业务系统” | 非空 |
| `tokenHash` | TEXT | 密钥的 SHA-256 摘要，鉴权时只比对它 | 非空；唯一索引 `AppApiKey_tokenHash_key` |
| `prefix` | TEXT | 密钥开头的 12 个字符，列表里用来辨认是哪一把 | 非空 |
| `createdById` | TEXT | 签发人。签发人失去管理员身份后，这把密钥随之失效 | 非空；外键 → `User.id` |
| `rateLimitPerMinute` | INTEGER | 每分钟最多创建多少个运行 | 非空；1 到 60 |
| `windowStart` | TIMESTAMP(3) | 当前计数窗口的起始分钟 | 可空 |
| `windowCount` | INTEGER | 当前窗口内已创建的运行数 | 非空；默认 0 |
| `lastUsedAt` | TIMESTAMP(3) | 最近一次成功创建运行的时间 | 可空 |
| `expiresAt` | TIMESTAMP(3) | 过期时间 | 非空 |
| `revokedAt` | TIMESTAMP(3) | 撤销时间；为 NULL 表示没有撤销 | 可空 |
| `createdAt` | TIMESTAMP(3) | 签发时间 | 非空；默认 NOW() |

### 已有表的结构变更

| 表 | 列 | 变更 | 说明 |
| --- | --- | --- | --- |
| `App` | `publishedReleaseId` | 新增列，TEXT，可空 | 当前发布版本的 ID；停止发布时改回 NULL。外键 → `WorkflowRelease.id` |
| `WorkflowRun` | `conversationId` | 新增列，TEXT，可空 | 成员对话 UUID，和 createdAt 建联合索引 |
| `WorkflowRun` | `releaseId` | 新增列，TEXT，可空 | 这次运行使用的发布版本；草稿测试运行为 NULL。外键 → `WorkflowRelease.id` |
| `WorkflowRun` | `apiKeyId` | 新增列，TEXT，可空 | 业务系统通过哪把密钥创建的运行；其他来源为 NULL。外键 → `AppApiKey.id` |
| `WorkflowRun` | `source` | 新增列，TEXT，非空 | 运行来源：`draft` 草稿测试、`published` 成员使用页、`api` 业务接口。默认 `draft`，CHECK 约束只允许这三个值；旧记录自动按草稿测试处理 |
| `AppApiKey` | `encryptedToken` | 新增列，TEXT，可空 | 密钥本身的加密副本，供管理员“查看密钥”。2026-12-09 由迁移 `AppKeyReveal1797100000000` 追加 |

`WorkflowRun` 加列后多了索引 `WorkflowRun_published_user_idx`（appId、createdById、source、createdAt），用于“某人在某个应用里、某种来源的运行历史”这类查询。`revision` 的含义没变，仍是来源草稿的修订号；要区分“草稿还是已发布”看 `source`，要知道“哪一版”看 `releaseId`。

### 这一期新出现的词

| 词 | 含义 | 在本项目里 |
| --- | --- | --- |
| 数据库触发器 | 某张表发生指定操作时，由数据库自动执行的一段程序。不经过应用代码，直接写 SQL 也会触发。 | 对 `WorkflowRelease` 执行 UPDATE 就报错 |
| 摘要与加密副本 | 摘要不可逆，只能用来比对；加密副本可以用主密钥还原。 | 鉴权比对 `tokenHash`，查看密钥解密 `encryptedToken` |
| 固定窗口限流 | 把时间切成整分钟，每一分钟单独计数。进入下一分钟计数从 0 重新开始，所以分钟交界处可能出现短时间内的翻倍。 | `windowStart` 与 `windowCount` |
| 锁顺序 | 一个操作要锁多行时，所有代码按同一顺序加锁，两个事务才不会互相等待。 | 先锁 `App` 行，再锁 `AppApiKey` 行 |

### 实现细节：发布、签发、调用各写了什么

| 步骤 | 代码 | 对表做了什么 |
| --- | --- | --- |
| 发布 | `PublicationsService.publish` | 事务里锁住 `App` 行，读取草稿并核对修订号；把草稿定义复制成一行 `WorkflowRelease`，version 取该应用现有最大值加 1；把 `App.publishedReleaseId` 指向它 |
| 停止发布 | `unpublish` | 只把 `App.publishedReleaseId` 改成 NULL。`WorkflowRelease` 行不删除，已签发的密钥记录也保留 |
| 签发密钥 | `createKey` | 生成 `zlk_` 开头的随机密钥，在同一行里写入 `tokenHash`（鉴权用）、`prefix`（辨认用）和 `encryptedToken`（查看用）。密钥明文只在签发响应和管理员“查看密钥”时返回 |
| 业务调用 | `authenticate`、`invoke` | 对请求头里的密钥算摘要，查 `AppApiKey`；确认未撤销、未过期、签发人仍是管理员。然后锁 `App` 行、再锁密钥行，用数据库时间算出当前分钟，`windowCount` 没超限才插入一行 `WorkflowRun`（source 为 api），并把计数加 1 |
| 查询结果 | `invocation` | 只查 `apiKeyId` 等于当前密钥的运行，看不到别人用别的密钥创建的运行 |
| 查看密钥 | `revealKey` | 仅 owner、admin 可用，解密 `encryptedToken` 后返回。2026-12-09 之前签发的密钥没有这一列，返回 409 KEY_NOT_RECOVERABLE |

发布是“复制一份存起来”，所以之后修改草稿不影响已发布的版本，已经签发的密钥也因为 `releaseId` 固定而继续运行旧版本。

归档阻止新的发布和调用；恢复后保留当前发布指针和历史。停止发布会阻止成员/API 新调用，API 结果查询也停止；已经接受的 Worker 任务继续执行，不自动取消。无硬删除入口；迁移回滚需先备份并人工处理版本历史。

发布在 App 行锁下分配递增版本，同一当前发布的来源修订号重复提交返回同一快照；草稿修订变化返回 412。停止后重新发布相同草稿仍可生成新发布号。发布读取服务端已保存版本，编辑器未保存内容不会被悄悄发布。

## 接口与 Apifox

第五期原有 12 个接口，2026-12-09 新增管理员查看密钥接口后共 **13 个**；全量以生成目录为准。`W=/api/v1/workspaces/{workspaceId}/apps/{appId}`。前四期端点不重复计为新增。二期 App 响应追加 publishedReleaseId，三期 Run 响应追加 releaseId/apiKeyId/source；如需刷新旧端点的响应 Schema，可重新导入 phase-02/phase-03 或全量文件。可导入 `/openapi/phase-05.json`，全量 `/openapi/all.json`。生成来源是 Controller、DTO/Zod 与 scripts/api-catalog.mjs，运行 `pnpm docs:generate`。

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
| POST | W/api-keys/{keyId}/reveal | 管理员查看新密钥；200 返回 apiKey；旧哈希密钥409 |
| POST | W/api-keys | `{name,releaseId,expiresInDays?,rateLimitPerMinute?}` → 201，返回 apiKey；新密钥支持管理员再次查看 |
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

工作台卡片和编辑器新增“发布与 API”入口。管理页分“发布版本”和“API Key 与调用”标签：显示服务端已保存修订号，发布与停止均需页面确认；新密钥直接显示完整明文并自动换行，可复制或隐藏，刷新后可通过管理员“查看密钥”重新获取。不会写入 localStorage、文档或日志。第五期接口统一 Cache-Control: no-store，避免缓存密钥或个人结果。

成员使用页按 Start 字段生成文本/数字/布尔表单，保留 false 和 0，跳过未填选填值，服务端重复校验。提交后每秒查询所选运行，终态停止轮询；切换、卸载时取消旧请求，避免旧响应覆盖新选择。失败不自动重提 POST；版本变化保留输入，明确提示先保存输入再重新加载。窄屏单列，桌面输入/结果双列。

owner/admin 可发布、停止、管理密钥；editor/viewer 可读版本、使用成员页。非成员资源隐藏为 404。成员使用端点仅能读自己的历史；原三期管理端点 owner/admin/editor 可排查运行，viewer 对其他人的成员/API 运行返回 404，原草稿只读行为保留。

应用密钥由 32 个随机字节生成，数据库保存 SHA-256 摘要与识别前缀，新密钥另存加密副本 encryptedToken（select:false），仅管理员查看接口解密。默认有效期 90 天，可选 1–365 天；默认每分钟创建 20 个任务，可选 1–60。固定 UTC 分钟窗口使用数据库时间和行锁，多个 API 进程共享计数，只有成功创建任务才计数，边界分钟可出现突发。此限额不是供应商 Token/费用预算。密钥撤销、过期或签发者失去 owner/admin 身份后拒绝新请求；无法读取其他密钥的运行。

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

## 用户页面发布 v2 演示（2026-12-08）

通过用户当前 Chrome 页面操作第二期验收示例，保留 Start→LLM→End 和 DeepSeek 模型，只将系统提示词调整为“自然、简洁的美式英语，保留原意，只输出译文，不解释，不添加额外内容”。页面观察到未保存→自动保存完成；发布管理页显示草稿 r57、当前 v1（来源 r56）。点击发布 r57 并确认后，页面出现“发布成功”Toast，当前 v2 / 来源 r57，旧 v1 / 来源 r56 保留。v2 ID 11b62f10-91b4-4254-a89c-f76ef51c7fa8。此次没有添加节点、签发/撤销 Key，也没有发起模型运行。浏览器停留在发布版本列表。

## 2026-12-09：应用 API Key 再次查看

“发布与 API → API Key 与调用”的密钥卡片新增“查看密钥”，查看后可复制或隐藏。一个应用仍可签发多把 Key，各自绑定发布版本、有效期和限额。新密钥在 AppApiKey.encryptedToken 保存 AES-256-GCM 密文，使用现有 MODEL_ENCRYPTION_KEY，认证仍只比对 tokenHash；列表不返回明文、密文或散列。不要更换或丢失加密主密钥。

新增 `POST /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId}/reveal`：登录 JWT 且 owner/admin；200 返回 `{data:{apiKey},requestId}`，Cache-Control: no-store。旧记录仅有哈希时返回409 KEY_NOT_RECOVERABLE，不自动替换或撤销旧 Key；已过期或撤销返回409 KEY_INACTIVE；解密失败503。跨空间404，普通成员403。前端不保存到 localStorage。

先执行 `pnpm db:migrate` 增加可空 encryptedToken 列，再由使用者重启 API 加载代码；不重置数据、不自动启动或停止服务。历史 Key 继续正常鉴权，但无法恢复原值，需要重新签发并手动更新业务系统。

本次验证（2026-12-09）：`pnpm typecheck` 全仓 11 个任务通过；`pnpm test:publications` 隔离数据库集成通过，新增管理员再次查看、viewer/editor 拒绝、跨空间404、应用 Key 不接受、列表不泄漏原值、密文非明文、旧记录409、撤销/过期409；`pnpm test:openapi` 5项通过，当前共47个端点，第五期13个。未执行用户数据库迁移，未重启用户服务，未进行本次浏览器交互验收。

## 2026-12-09：清理运行与应用密钥

经使用者确认，先将当前数据库 schema 全部表的数据导出为本机 `.local/backups/2026-12-09T14-32-41-065Z/database-data.json.gz`，解压读取并核对各表记录数后，在同一数据库事务内清空 WorkflowRunEvent（195条）、WorkflowNodeRun（57条）、WorkflowRun（19条）、AppApiKey（10条）。清理后四表均为0，其余表记录数未变化。未启动或停止服务。

备份为 gzip 压缩 JSON 数据快照，含各表记录、数量和格式说明，不是 pg_dump，不包含表结构、外部向量库或上传文件。恢复须使用匹配的迁移结构并按外键依赖处理，由维护者执行；校验值和本次清理摘要位于备份同目录。备份目录权限700，文件600，已由 `.local/` 规则排除 Git。不要把备份上传或提交到仓库，需保留原本机加密主密钥以恢复使用加密凭据。旧应用 API Key 已删除，后续调用需重新签发；发布版本不需要重新创建。

### 同日补充：清空发布版本

使用者随后要求从头发布。另行备份当前全部表的数据至 `.local/backups/2026-12-09T14-36-38-542Z/database-data.json.gz`，校验后在事务内将 App.publishedReleaseId 置空，删除 WorkflowRelease 的3条记录。10份应用及10份工作流草稿保留，运行和密钥表仍为空；未启停服务。下次发布按现有版本分配规则从v1开始，草稿修订号保持不变。此快照位于运行及密钥清理之后；需要恢复清理前运行和密钥时应使用上一份备份。

学习材料：两次清理实际执行的 DELETE、解除发布引用的 UPDATE、锁表、事务、备份查询及外键顺序，见仓库根目录 `TypeORM学习笔记.md` 第八节。本次仅整理文档，没有再次执行数据库清理。

## 2026-12-15 · 项目练习与应用交付

先执行 `pnpm db:migrate`，再重启 Web、API、Worker。Study1797300000000 增加 LearningProgress 与 WorkflowRun.conversationId。学习页通过 GET /api/v1/learning/progress、PUT /api/v1/learning/progress/:chapter 和 GET /api/v1/learning/notes?search= 保存状态与查询本人笔记，详情见 apps/api/src/learning-notes/README.md。

创建应用时可选 template 为 chat、knowledge 或 tool。配置模型并测试，知识问答需另选知识库，图书工具使用固定示例目录并额外调用一次模型。发布后单一文本 query 输入、含文本 answer 输出的应用默认打开对话，也可切回表单。成员 POST published/runs 可附 UUID conversationId，GET 同路径可按此字段查询最近 100 轮，默认最近 20 次运行。Worker 只读取同用户、空间、应用、版本、会话内最近六轮成功问答。使用新版本需开启新会话。来源列表为检索命中，需核对回答中的编号。

执行 `pnpm test:publications` 和 `pnpm test:knowledge` 可使用本地测试服务验证链路。单机部署与评测见仓库 docs/deployment.md。DISABLE_REGISTRATION=true 让 API 拒绝注册并返回 403，NEXT_PUBLIC_DISABLE_REGISTRATION=true 在构建时隐藏注册入口，默认均关闭限制。应用模型评测需显式提供 EVAL_URL、EVAL_APP_ID 和 EVAL_APP_KEY，`node scripts/evaluate.mjs --list` 仅列题。
