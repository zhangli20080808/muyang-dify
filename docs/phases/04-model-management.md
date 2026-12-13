# 四期：模型服务管理

日期：2026-12-07。核心模型管理闭环已实现并完成下列验收；尚未覆盖项目单独注明。

## 闭环与权限

工作台“模型服务” → 新增连接 → 真实测试 → 工作流节点下拉选择 → 保存并运行。owner/admin 管理，editor/viewer 可读取连接和目录，跨空间返回 404。沿用 Passport JWT。

## 本期新增库表

本期新增 1 张表；次日的 OpenAI 接入补充又给它加了 1 列。没有改动前三期的表。两个迁移文件都在 `packages/database/src/migrations/`：`Models1796600000000.ts` 建表，`Responses1796700000000.ts` 加列。两者都只做增量，不重置数据，`synchronize` 保持 false。

| 表 | 用途 |
| --- | --- |
| `ModelConnection` | 模型服务连接：地址、加密后的密钥、允许使用的模型和调用参数 |

### `ModelConnection`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 连接标识，程序生成 UUID | 主键 |
| `workspaceId` | TEXT | 属于哪个空间。节点配置里只保存连接 ID，不保存密钥 | 非空；外键 → `Workspace.id`，删除时 CASCADE；索引 `ModelConnection_workspaceId_idx` |
| `name` | TEXT | 连接名称，例如“DeepSeek”“智谱 GLM” | 非空 |
| `baseUrl` | TEXT | 供应商接口地址，只允许白名单内的 HTTPS 域名 | 非空 |
| `encryptedKey` | TEXT | 模型密钥的密文，格式为 `v1.初始向量.认证标签.密文`；普通查询不会读出这一列 | 非空 |
| `models` | JSONB | 这条连接允许使用的模型标识数组，由管理员填写，不自动发现 | 非空 |
| `enabled` | BOOLEAN | 是否启用；停用后节点不能再使用它 | 非空；默认 true |
| `tokenParameter` | TEXT | 供应商要求的输出长度参数名：`max_tokens` 或 `max_completion_tokens` | 非空；默认 `max_tokens` |
| `disableThinking` | BOOLEAN | 调用时是否附带“关闭思考过程”的参数 | 非空；默认 true |
| `createdAt` | TIMESTAMP(3) | 创建时间 | 非空；默认 NOW() |
| `updatedAt` | TIMESTAMP(3) | 最近修改时间 | 非空；默认 NOW()；由程序自动更新 |

### 已有表的结构变更

| 表 | 列 | 变更 | 说明 |
| --- | --- | --- | --- |
| `ModelConnection` | `apiProtocol` | 新增列，TEXT，非空 | 调用协议：`chat_completions` 或 `responses`，默认 `chat_completions`；CHECK 约束只允许这两个值。2026-12-08 为接入 OpenAI Responses 接口而加 |

### 这一期新出现的词

| 词 | 含义 | 在本项目里 |
| --- | --- | --- |
| 对称加密 | 用同一把密钥加密和解密。AES-256-GCM 是一种带防篡改能力的算法：密文被改过一个字节，解密就会失败。 | 模型密钥的保存 |
| 初始向量（IV） | 每次加密随机生成的一段数据，让同样的明文每次加密后得到不同的密文。 | 密文格式的第 2 段 |
| 绑定归属（AAD） | 加密时额外带上的上下文，解密时必须一致。这里绑定“空间 ID:连接 ID”，所以把密文复制到别的连接上也解不开。 | `encryptKey` 的第 3 个参数 |
| 主密钥 | 加密密钥用的那把钥匙，来自本机 `.env` 的 `MODEL_ENCRYPTION_KEY`。数据库单独泄露时密钥仍然安全；主密钥丢了，密文就再也解不开。 | 不进数据库，不进代码 |
| `select: false` | TypeORM 的列选项：默认查询不带这一列，需要时显式写 `addSelect` 才读出来。 | `encryptedKey` |
| 域名白名单 | 服务端只允许向清单里的域名发请求，防止把密钥带到任意地址。清单由部署者在 `MODEL_ALLOWED_HOSTS` 里维护。 | `assertEndpoint` |

### 实现细节：密钥怎么保存、怎么被使用

| 步骤 | 代码 | 对表做了什么 |
| --- | --- | --- |
| 新建或修改连接 | `ModelsService.create`、`update` | 只有 owner、admin 可以写。先确认 `baseUrl` 在白名单内，再用主密钥加密 `apiKey`，把密文写入 `encryptedKey`。修改时没带 `apiKey` 就保留原密文 |
| 返回给页面 | `ModelsService.public` | 把一行数据转成固定的公开字段；不含密文。`keyConfigured` 和 `keyMask` 是固定占位，不反映密钥内容 |
| 测试连接 | `ModelsService.test` | 读出密文并解密，真实调用一次模型（提示词为 Reply OK.，15 秒超时）。成败都返回 HTTP 200，结果看 `ok` 字段 |
| 工作流调用模型 | `workspaceGateway`、`connectionGateway` | 每次调用都重新查一遍 `ModelConnection`：连接必须存在且已启用，再检查域名、解密密钥，按 `apiProtocol` 选择适配器。所以停用连接立即生效，不需要重启 |
| 没填连接 ID 的节点 | `.env` 里的 `MODEL_*` 配置 | 三期留下的方式，继续可用；本地的 Ollama 生成模型也走“无连接 ID”的分支 |

节点配置（`WorkflowDraft.definition` 里的大模型节点）只记两样东西：`connectionId` 和 `model`。密钥始终留在 `ModelConnection` 里，所以导出或复制流程定义不会带走密钥。

## 数据与安全

密钥 AES-256-GCM 加密，使用独立 MODEL_ENCRYPTION_KEY，随机 IV，并将空间/连接 ID 作为认证数据。密文列 select:false，响应显式白名单投影，不返回密钥或密文。省略 apiKey 表示保留，不能用空串清空。日志不记录供应商响应正文。加密主密钥要私下备份，不能随意旋转；本版尚不提供自动主密钥轮换。

MODEL_ALLOWED_HOSTS 默认 api.deepseek.com,api.openai.com。网页只接受允许域名的 HTTPS Base URL，无账号密码、非默认端口、查询、fragment；不跟随重定向。首次扩展供应商域名需由部署者修改白名单并重启，已有允许域名下的连接和模型修改不需重启。本版不支持自托管 HTTP/内网模型。

## 配置与兼容

运行 pnpm setup:env 为现有 .env 补充主密钥，保留原密码；运行 pnpm db:migrate 增量迁移。主密钥首次配置后 API 与 Worker 都需由使用者重启，未重启时可能提示加密配置未就绪。日常编辑连接无需重启。

LLM config 新增可选 connectionId。旧草稿省略它时，继续使用服务端 MODEL_* 配置；新草稿只保存连接 ID 和模型标识，不写入凭据。运行创建校验空间和连接，Worker 每次模型调用重新检查连接归属及启用状态、解密密钥；排队后修改连接会使用执行时配置，停用后后续调用明确失败，不自动回退到旧模型。

## 接口增量

W=/api/v1/workspaces/{workspaceId}。本期新增 4 个：GET/POST W/model-connections、PATCH W/model-connections/{connectionId}、POST W/model-connections/{connectionId}/test。更新三期 GET W/models，追加 connections 目录，旧 configured/models 保留。测试 Body 为 {model}，返回 ok、model、durationMs 和失败时 errorCode；真实测试可能产生少量费用，不保存生成文本。

Apifox 增量 /openapi/phase-04.json，详见生成清单 docs/api/phase-04.md。旧阶段接口复用，不重复加入本期增量。

## 验证记录

- 增量迁移通过，保留已有数据；pnpm typecheck 10 个包通过。
- pnpm test:model-providers：2 项，通过随机 IV、认证篡改、空间绑定及地址策略。
- LIVE_MODEL_TEST=true pnpm test:models：通过加密/响应脱敏、更新保留密钥、跨空间隔离、viewer 拒绝写入、目录及停用；真实连接测试成功，绑定连接的 API → Worker → DeepSeek 流程成功。最终测试使用随机隔离 schema，完成后删除该测试 schema，不触碰用户数据。
- pnpm test:openapi 3 项通过；8 项协议/保存队列/撤销重做测试及模型变量透传测试通过。
- pnpm test:engine 10 项通过；pnpm test:execution 隔离 schema 回归通过快照、双 Worker 领取、权限、事件回放、取消及进程丢失恢复。
- 临时目录 next build --webpack 成功，生成 9 个静态页面，包含新模型设置动态路由。
- 独立 API 4319 / 前端 4318 浏览器验收：登录、脱敏列表、真实测试连接成功（559ms）、不填新密钥保存、节点下拉绑定、保存与刷新恢复。临时服务已关闭；用户 4300/4301 服务未启停。
- 测试工作空间保留“DeepSeek（网页配置）”加密连接，便于查看。截图位于 docs/screenshots/model-management。

尚未覆盖：本轮 UI 改造后的断网、401、双窗口冲突回归未补齐，模型管理页新连接完整表单提交及手机布局未做浏览器验收；创建和权限已由 API 集成测试覆盖。浏览器绑定流程未在用户 Worker 上再次调用，因为新加密变量需用户先重启；真实执行已在隔离集成测试验证。暂不提供连接硬删除和主密钥轮换。


## 用户指定流程浏览器实测（2026-12-07）

使用用户已登录的 Chrome 页面，应用“第二期验收示例”。校验发现 End 的 answer 引用了非当前上游节点，已在页面选择“大模型 · content”并保存；模型和提示词保持原配置。剩余提示仅为静态配置校验未验证资源实际可用性。

从测试运行面板提交通用演示输入，DeepSeek 真实执行成功。运行前缀 90175957、草稿 r50；Start、LLM、End 均成功，answer 返回三条工作流入门建议。供应商用量 inputTokens=29、outputTokens=91。此次使用页面已有“服务端配置 · deepseek-flash”，不代表已验收该空间数据库模型连接。截图 docs/screenshots/model-management/user-workflow-run.jpg。未启停服务，结果保留在用户原标签页。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL_* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

### 实现结构与操作

`OpenAIResponsesGateway` 与现有 Chat Completions 适配器实现相同 ModelGateway；model-providers 按数据库协议分流，API 连接测试和 Worker 共用。可选代理使用 Undici ProxyAgent，每次调用完成或失败后销毁，不建立全局代理。

操作：工作台 → 模型服务 → OpenAI / Codex 预设 → 填写项目密钥 → 保存 → 测试连接 → 工作流选择“OpenAI Codex · gpt-6.1-sol” → 保存 → 测试运行。预设仅提供参数，不宣称账户一定具备模型权限。API Key 只在密码输入框写入，编辑时留空保留原值。

示例新增/修改字段：`{"apiProtocol":"responses"}`；新增连接还需原有 name、baseUrl、apiKey、models 字段。无效协议返回 400；旧客户端省略字段仍按 chat_completions 创建。跨空间 404、只读成员写入 403、JWT 认证和密钥脱敏规则保持。

官方参考：[Responses 流式事件](https://developers.openai.com/api/docs/guides/streaming-responses)、[GPT-5.3-Codex](https://developers.openai.com/api/docs/models/gpt-5.3-codex)。Context7 当日连接失败，已使用官方资料核对。

### 本轮实际验证（2026-12-08）

- 全仓 typecheck：10 个包通过；引擎原有 Chat Completions 与新增 Responses 测试均通过（最终 21 项通过）。
- test:models：隔离 schema 验证旧连接默认协议、非法协议拒绝、修改协议保留密钥、目录协议、空间隔离和 viewer 权限通过。
- test:model-providers：2 项加密与出站策略通过；test:model-env：1 项透传通过；test:openapi：3 项契约通过。
- 用户数据库已执行增量迁移，只新增 apiProtocol，保留用户数据；默认空间已创建 OpenAI Codex 加密连接，原 DeepSeek 环境配置保留。
- OpenAI GET models 可达，包含 gpt-5.3-codex。Node 初次直连超时；增加服务端可选 CONNECT 代理后可达。真实 Responses 请求返回 HTTP 429，安全分类为 insufficient_quota / credit_balance_exhausted。真实文本生成、真实流式成功与工作流成功尚未验收；需账户补充 API 余额或额度后重试，不能以模型目录可见或 fixture 测试代替。

- 增加余额错误分类后，test:engine 最终 21 项通过；test:models 额外验证 Responses 协议实际派发、正确 payload、成功响应和余额不足脱敏响应（fixture，不代表真实生成）。
- 浏览器工具两次初始化失败（内核重置、超时），本轮未完成点击、窄屏、键盘和真实工作流浏览器验收。临时 API 4319 与前端 4318 已关闭，用户 4300/4301 服务未主动启停。临时前端因隔离目录缺少 workspace 类型依赖未完成编译，未将其记为构建通过。
- 真实 OpenAI 生成受 API 账户余额限制；页面会显示 MODEL_QUOTA_EXCEEDED 对应提示。补足 API 余额后由使用者重启 API/Worker 加载新代码和代理配置，再在模型服务测试连接、绑定节点运行。没有更改用户现有工作流或伪造成功记录。

## 模型标识与连接排查（2026-12-08）

OpenAI 网页预设更新为 `gpt-6.1-sol`（Responses），对应本机 Codex 默认配置且在此 API 项目模型目录可见；不能把本机默认配置视为当前会话实际路由证明。原 gpt-5.3-codex 是此前选定的接入目标，不是协议限制，也不保证与 Codex 客户端相同。客户端登录额度与 API 项目额度需分别核对，改模型不能修复余额不足；本轮未调用 OpenAI 生成。

DeepSeek 当前官方标识 `deepseek-flash`、地址 `https://api.deepseek.com`。默认空间网页连接失败原因为其密钥与已验证可用的本机环境密钥不同，供应商 GET /models 返回 401 authentication_error。已从现有服务端凭据重新加密写入该连接，原值不回显；模型名无需修改。Chat Completions 适配器现在将供应商 401 映射为 MODEL_AUTHENTICATION_FAILED，页面提示检查密钥，而非笼统连接失败。数据库连接的密钥和目录更新无需重启，错误提示代码需由使用者加载新版 API/前端；不启停用户服务。

官方参考：[DeepSeek 首次调用与模型标识](https://api-docs.deepseek.com/)、[Codex 认证](https://developers.openai.com/codex/auth/)。修复后的实际验证结果见四期记录。

实际验证：默认空间 DeepSeek 网页连接修复后通过真实生成；其他已有 DeepSeek 网页连接和旧环境网关也成功。OpenAI 模型目录返回 200 并包含 gpt-6.1-sol，连接目录已改为该标识；未发起 OpenAI 生成。引擎 22 项、全仓 typecheck 10 包通过。

## 操作反馈补充（2026-12-08）

模型服务的测试/保存/启停新增 Sonner 进行中→成功或失败提示，测试按钮显示旋转图标和“测试中”，结果保留在对应卡片，ok:false 使用错误提示；请求期间阻止重复提交，表单禁用。编辑与预设也有确认提示。发布/密钥操作、复制密钥和成员运行提交/完成增加提示，提交与执行成功分开。后续异步按钮遵循 AGENTS.md 的反馈约定。只改前端反馈，不改变接口或自动重复调用模型。

验证：全仓 typecheck 10 包通过；本轮不发起真实模型请求。页面点击验收未执行，不能以类型检查代替浏览器验收。

## 智谱标准 API 接入（2026-12-09）

新增“智谱 GLM”通用 API 预设，Base URL 为 https://open.bigmodel.cn/api/paas/v4，协议 chat_completions，模型示例 glm-4.7，输出参数 max_tokens；按账号实际开通模型调整。服务端默认允许域名加入 open.bigmodel.cn；已有 .env 的 MODEL_ALLOWED_HOSTS 已保留原列表并追加该域名，修改环境后重启 API 与 Worker。密钥沿用已有加密存储，不回传页面。

本轮最小请求实测 HTTP 401、供应商错误代码 401，提供的值未通过通用接口鉴权；未创建数据库连接，也未记录密钥原值。用户后确认购买 Lite 包月 Coding 套餐，不能把标准 API 的 401 直接认定为其 Coding 套餐 Key 无效。

智谱官方文档明确区分 Coding 套餐与标准 API 的 Key；套餐仅适用于其支持的工具/产品环境，自建应用、网站、机器人、SaaS 的模型集成应使用标准 API。故本项目只提供标准 API 预设，不将 Coding 端点作为业务工作流的替代地址。需要用户在标准 API 页面创建有效凭据并确认模型权限后，再完成真实调用验收。

来源：https://docs.bigmodel.cn/cn/guide/develop/openai/introduction 、https://docs.bigmodel.cn/cn/coding-plan/quick-start 、https://docs.bigmodel.cn/cn/coding-plan/faq 。当前前端类型检查和模型 Provider 单测 4 项通过；真实生成尚未通过鉴权，不记录为接入验收成功。Ollama 的本地嵌入和 DeepSeek 链路保持原样。

### Lite 套餐问题的结论

Lite Coding 包月权益不能作为本项目业务工作流的标准 API 调用额度。此前在通用端点收到 401 仅证明该次鉴权失败，不证明 Coding Key 本身无效，也未完成 Coding 套餐工具接入验收。项目已接入标准 API 协议并提供预设，但真实智谱业务验收仍需要标准 API 的完整 Key 和可用模型权限。页面预设已标明“标准 API”，填写智谱地址时展示套餐差异，避免误将 Coding 包月当作已充值的业务 API。若目标是用该套餐辅助编写项目代码，应配置到官方支持的编码工具，而不是工作流运行连接。

### Coding 端点最小连通性复测（2026-12-09）

按用户明确要求，仅做连通性探测：向 https://open.bigmodel.cn/api/coding/paas/v4/chat/completions 发送最小生成请求（模型 glm-5.3-flash，最多 64 输出 Token），使用用户提供的同一凭据。实测 HTTP 401、供应商错误代码 401，未获得生成内容。结合此前通用端点的 401，当前提供的值在两个端点均未通过鉴权，尚不能判断模型权限或额度。需确认完整 API Key、所属套餐及有效状态后再测；不把该结果推断为全部智谱服务不可用。未保存凭据或更改项目现有模型连接，也未将 Coding 接口接入业务工作流。

用户提供 GLM-5.3 官方调用示例后，按相同通用端点、model=glm-5.3、thinking=enabled、reasoning_effort=max、temperature=1.0 复测；仅缩短测试提示词、将 max_tokens 限为 64。实际返回 HTTP 401，错误代码 401，安全错误信息为“令牌已过期或验证不正确”，未生成内容。当前仍需核实完整有效的对应 API 凭据，不能把示例中的模型或输出长度调整视为已解决鉴权。

### 新完整密钥接入验收（2026-12-09）

用户重新提供完整凭据后，通用端点 glm-5.3 实际生成成功：HTTP 200，输出“连接成功”，finish_reason=stop，供应商报告总计 23 Token。首次发送 thinking.type=disabled 被模型以 400 / 1210 拒绝，提示该模型始终思考；改用 enabled、reasoning_effort=low 后成功。

通过项目 Nest ModelsService 在默认空间创建独立“智谱 GLM”连接，模型 glm-5.3、chat_completions、max_tokens、disableThinking=false（不发送禁用思考字段），沿用加密持久化；未覆盖 DeepSeek/OpenAI 连接。随后调用项目 ModelsService.test，经现有 connectionGateway 实际调用成功，ok=true，耗时约 4409ms。这证明标准接口与项目模型服务链路成功，不据此推断使用的是 Coding 套餐抵扣额度。未单独执行智谱工作流发布与 API Key 端到端验收。

页面智谱预设已更新为 glm-5.3，并提示该模型不可勾选禁用思考；模型服务页刷新后可选“智谱 GLM”，工作流大模型节点刷新目录后可选 glm-5.3。真实密钥不写文档、源码或日志。

## 本地 Qwen 生成与失效连接清理（2026-12-09）

用户授权复测 Codex、OpenAI 嵌入与本地 qwen3.5:0.8b。Ollama 模型清单显示 Qwen 具备 completion/vision/thinking/tools，不具备 embedding；embeddinggemma 与 nomic-embed-text-v2-moe 提供 embedding。现有知识库仍使用原来的 embeddinggemma / 768 维，本轮不自动更换向量模型或重建索引。

### 配置与调用

新增服务端 OLLAMA_CHAT_MODELS 许可列表，默认空值，当前本机 .env 配置 qwen3.5:0.8b。只有许可且出现在本地模型清单中的生成模型进入目录。模型服务页显示独立本地模型卡片，工作流模型选择显示“本地 Ollama · qwen3.5:0.8b”；无需创建云连接或填写 API Key，流程节点 model 为原始名称，不设置 connectionId。

原生 OllamaChatGateway 直接请求服务端 OLLAMA_BASE_URL 的 /api/chat，不使用云代理、不附加 Authorization。当前以非流式整段生成返回结果，通过原有事件回调上报完整文本与 Token 用量，不承诺逐 Token 流式展示。think=false 用于当前已验证的 Qwen；不将未验证的其他模型加入许可。校验模型许可、终态、截断、空内容、输出大小和取消，错误只返回安全代码。云连接的 HTTPS 域名限制保持原样。

修改 .env 后重新启动 API / Worker（也可重新运行 pnpm dev），随后刷新模型目录。旧草稿和发布快照不会自动改成 Qwen；需要在草稿中选择本地模型、保存、测试，通过后按需另行发布。

### 实测与清理结果

- 本机原生接口 Qwen 实际返回“连接成功”；项目 workspaceGateway 同样返回“连接成功”，inputTokens=23、outputTokens=2。
- OpenAI Codex 复测 MODEL_QUOTA_EXCEEDED；OpenAI Embeddings / text-embedding-3-small 复测 EMBEDDING_QUOTA_EXCEEDED。逐一检查 KnowledgeBase、当前草稿和当前发布版本引用数均为 0，随后仅删除默认工作空间的这两条 ModelConnection。DeepSeek、智谱及所有本地模型文件保留，历史执行和不可变发布记录未删除。
- `LIVE_KNOWLEDGE_TEST=true LIVE_GENERATION_MODEL=qwen3.5:0.8b pnpm test:knowledge` 通过：真实本地嵌入、Qdrant、多文档语义检索对照、发布、应用 API Key、Worker、Qwen 生成及结果来源；答案包含“三年”保修与引用编号，来源为产品说明.md 第 1–3 行。全程隔离 schema/集合，结束后清理。
- 模型 Provider 测试 7 项通过；本地聊天新增批量消息/无云鉴权、使用量、非法模型、截断、未完成/空输出、安全错误及取消检查。其余契约和类型结果见任务收尾记录。

收尾检查：OpenAPI 契约测试全部通过，全仓类型检查 11 包通过，docs:generate 成功；本轮本地 Qwen 新入口尚未单独做浏览器点击验收。

2026-12-10 收尾核对：本机许可且已安装的生成模型仍包含 qwen3.5:0.8b；默认空间保存的云连接仅有 DeepSeek 和智谱 GLM，两条 OpenAI 连接已移除。此次仅核对目录与记录，未再次生成回答或改变现有工作流。
