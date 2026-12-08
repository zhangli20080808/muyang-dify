# 四期：模型服务管理

日期：2026-12-07。核心模型管理闭环已实现并完成下列验收；尚未覆盖项目单独注明。

## 闭环与权限

工作台“模型服务” → 新增连接 → 真实测试 → 工作流节点下拉选择 → 保存并运行。owner/admin 管理，editor/viewer 可读取连接和目录，跨空间返回 404。沿用 Passport JWT。

## 数据与安全

新增 ModelConnection：id、workspaceId、name、baseUrl、encryptedKey、models（JSONB）、enabled、tokenParameter、disableThinking、createdAt、updatedAt。所属空间外键级联，按空间建立索引。迁移 Models1796600000000 只新增表，不重置数据，synchronize 保持 false。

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
