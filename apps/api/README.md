# API 结构约定

API 按业务能力组织为 NestJS feature modules。`main.ts` 仅负责启动，`bootstrap.ts` 组装 HTTP 层；`AppModule` 导入业务模块并注册全局异常过滤器。

```text
src/
  main.ts
  bootstrap.ts
  app.module.ts
  auth/                # 登录、注册、当前身份、注销
    auth.module.ts
    auth.controller.ts # 路由、请求参数和响应
    auth.service.ts    # 账号验证及注册事务
    dto/               # Zod 请求 schema 和推导出的 DTO 类型
    guards/            # Passport Local/JWT、登录/注册限速
    strategies/        # LocalStrategy 验证密码，JwtStrategy 验证令牌
    token.service.ts   # JWT 签发、claims 和撤销检查
    rate-limit.service.ts
  workspaces/          # 空间列表、详情与成员权限
  health/              # 存活与依赖就绪检查
  common/
    filters/           # 统一错误响应
    middleware/        # requestId 和公共响应头
    pipes/             # 请求数据验证
    http/              # 错误抛出和成功响应封装
  infrastructure/      # 配置、数据库依赖注入
```

新增接口时，在所属业务模块添加 Controller 路由、DTO/schema 和 Service 方法。Controller 处理 HTTP 映射，Service 处理业务与数据库事务；认证放在 Guard，输入校验放在 Pipe。跨模块使用的 provider 通过 exports/imports 显式共享。

项目使用 tsx/tsup，关闭了 emitDecoratorMetadata，构造函数依赖统一使用显式 `@Inject(...)`，避免运行时依赖自动推断元数据。

认证接入 NestJS `@nestjs/passport`：LocalStrategy 使用 `passport-local` 验证 email/password；JwtStrategy 使用 `passport-jwt` 验证 Bearer JWT。`@nestjs/jwt` 负责签发，`JwtModule.registerAsync` 注入配置，Passport 登录 Session 关闭。签名算法固定为 HS256，验证签名、issuer、audience、有效期和必要 claims。有效期为 1 年（365 天），过期需重新登录，当前不提供 refresh token。

登录/注册返回 `{ user, accessToken, tokenType: 'Bearer', expiresIn: 31536000 }`；`GET /auth/me` 返回 `{ user }`。受保护接口请求头为 `Authorization: Bearer <accessToken>`。不再使用 Cookie、自定义 token 请求头、Origin 或 CSRF 令牌。

`Session` 表继续保存 JWT 的 SHA-256 摘要和失效时间，服务端每次认证检查记录，注销删除记录，实现立即撤销。此实现仍有数据库认证查询，不是完全无状态 JWT；旧 Cookie 不再接受。前端将 token 保存在当前标签页的 sessionStorage，刷新页面可恢复登录，关闭标签页后结束；令牌过期需重新登录。

签名密钥来自独立环境变量 `JWT_SECRET`（至少 32 字符）；已有环境先执行 `pnpm setup:env` 补充随机密钥并重启 API/Worker，不要提交 `.env`。无需修改数据库 schema。结构拆分前后的 Session 版本保存在提交 `0d3c6a7`。

Apifox：先发送 JSON `POST http://localhost:4300/api/v1/auth/login`，从 `data.accessToken` 复制令牌，再在 Auth 中选择 Bearer Token，或手动添加 Authorization 请求头。`auth/me` 使用 GET，无 Body；`auth/logout` 使用 POST，携带同一 Bearer token，注销后该 token 再次访问会返回 401。

在仓库根目录运行：

- `pnpm --filter @zhiliu/api typecheck`：类型检查。
- `pnpm --filter @zhiliu/api build`：生产构建。
- `pnpm test:jwt`：Passport JWT 签名、有效期、上下文与撤销校验测试。
- `pnpm test:api`：在临时端口启动独立 API，执行现有认证、注册、空间隔离和健康检查回归；需要数据库、Qdrant 和 Worker 已就绪，测试后关闭临时 API。
- `pnpm docs:generate`：从所有 `*.controller.ts` 生成接口开发记录。

## 后续实现约定

优先采用 NestJS 的 Module、Provider 依赖注入、Guard、Pipe、Interceptor、ExceptionFilter 和生命周期钩子承载对应职责；第三方能力优先选择维护中的成熟集成，避免重复实现框架已有机制。按实际需求引入，不为目录或抽象增加无业务用途的层。

登录请求顺序：IP 限速 → LocalAuthGuard 使用现有 ZodValidationPipe 校验并规范化参数 → LocalStrategy 调用 AuthService.validateUser → Passport 将安全的用户信息写入 req.user → Controller 调用 AuthService.login 签发令牌。Guard 先于 Controller Pipe 执行，因此登录参数校验必须在调用 Passport 前完成；注册仍使用 Body Pipe。

受保护接口顺序：JwtAuthGuard → JwtStrategy 校验签名和过期时间 → TokenService 校验必要 claims、数据库摘要与撤销状态 → Passport 写入 req.user → Controller 执行业务。JwtAuthGuard 导出供其他模块复用，不再自行验证签名。

`pnpm test:jwt` 使用 Nest TestingModule 启动临时 HTTP 应用，替换数据库 provider 后验证实际 Passport Guard/Strategy 链路；`pnpm test:api` 验证真实数据库下的 Local 登录、注册和权限隔离。接入前的可回退基线为提交 `7ac6734`。

本地启动统一使用根目录 `pnpm dev`，自动清理本项目旧进程并启动依赖；只清理使用 `pnpm dev:stop`。首次初始化、JWT_SECRET/Turbo 透传排查和 Apifox 示例见 [开发指南](../../docs/development.md)。接口、配置或启动调整必须同步更新相关文档和开发记录网页，规则见 [项目约定](../../AGENTS.md)。新令牌有效期调整不改变已有令牌的 exp，需要重新登录；`auth/me` 不续期。

## 第二期开发进度（2026-12-06）

已编写 Apps/Workflows NestJS 模块、共享工作流协议、App 与 WorkflowDraft 增量迁移。新增 9 个接口，采用现有 Bearer JWT 和空间角色校验，草稿保存使用 If-Match 防止覆盖。已接入应用工作台与 XYFlow 编辑器；增量迁移已应用，接口集成检查通过。详见 [第二期记录](../../docs/phases/02-apps-workflow-editor.md)。

数据库启动后执行 `pnpm db:check`、`pnpm db:migrate`；协议测试 `pnpm test:workflow-schema`，临时端口 API 集成检查 `pnpm test:workflows`。不需要重新 seed，不会重置现有账号。开发记录网页新增第二期入口，表与接口由源码生成。

启动依赖时 `pnpm infra:up` 会先检查 Docker 引擎（10 秒超时），再执行 Compose up -d（最多等待 180 秒，每 10 秒提示进度）。截图若停在 infra:up，先检查 Docker Desktop 和 `docker info`；引擎无响应需重启 Docker Desktop 后再次执行 `pnpm dev`，重启会暂时中断其他项目容器。Compose 超时只终止等待命令，容器可能部分启动，不删除容器或数据卷。命令完成不代表全部依赖健康，继续通过 health/ready 检查。

前端访问 `/` 创建应用后进入 `/w/{workspaceId}/apps/{appId}/workflow`。支持自动/手动保存、校验、撤销重做、只读、失败重试及冲突保全。已在浏览器验证创建、配置、保存和刷新恢复；窄屏与异常浏览器交互待人工验收。本期不执行流程。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

## 开发装饰器配置

API 和 Worker 的开发脚本固定使用 `tsx watch --tsconfig ../../tsconfig.json src/main.ts`，让共享实体按根配置的 experimentalDecorators 编译。不要省略配置路径，也不要把 watch 放在 --tsconfig 参数后，否则可能按新版装饰器编译或把 watch 当作文件，导致启动失败。验证启动必须实际执行根目录 pnpm dev，同时检查 Web、API 和 Worker，不能只以根目录集成测试或生产构建替代。

2026-12-06 提交验收补充：TypeORM 版本的类型、认证回归及二期 API 检查已重新通过。浏览器已确认窄屏无横向溢出、Cmd+S、412 本地保留及离开确认；断网、401 恢复与确认加载远端后的最终结果尚未验收。三期真实执行目前仅为方案草案，详见 docs/phases/03-workflow-execution-plan.md。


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


### 前端 UI 升级说明（2026-12-07）

Tailwind CSS 与 shadcn/ui 的改造限定在前端展示层，本轮 API 增量为 0；原模块、认证、草稿并发控制与运行事件契约保持。操作及验收见 ../../docs/phases/03-ui-upgrade.md。


## Models 模块（2026-12-07）

models 模块使用 Controller、Service、Zod Pipe、JWT Guard 与显式注入，复用 AppsService 的空间校验并收紧写入为 owner/admin。模型列表对成员开放，管理请求只接受白名单字段。Repository 存取 ModelConnection，响应显式投影，密钥加密列 select:false，主密钥为 MODEL_ENCRYPTION_KEY；API 与 Worker 共用 packages/model-providers 解密和出站策略。四期新增4接口：GET/POST model-connections、PATCH :connectionId、POST :connectionId/test，完整前缀 /api/v1/workspaces/:workspaceId。

## OpenAI / Codex 接入补充（2026-12-08）

第四期模型连接现支持 `apiProtocol: "chat_completions" | "responses"`，默认 `chat_completions` 兼容旧连接。OpenAI / Codex 使用网页“模型服务”的 OpenAI 预设：`https://api.openai.com/v1`、`responses`、`gpt-6.1-sol`。模型能否生成以该项目密钥的真实测试为准，不自动替换模型。密钥通过模型连接表单提交并加密保存，不要用它覆盖原 DeepSeek 的 MODEL_API_KEY。

升级先运行 `pnpm install --frozen-lockfile`、`pnpm db:migrate`，再由使用者重启 API 与 Worker 加载新代码；不要重置或重新 seed 数据库。迁移 Responses1796700000000 只为 ModelConnection 增加协议字段。日常修改连接不需重启。

若浏览器/系统代理能访问 OpenAI，但 Node 直连超时，可在服务端 .env 设置可选 `MODEL_PROXY_URL=http://127.0.0.1:7890`（端口按部署环境修改），然后重启 API 与 Worker。该配置仅用于数据库管理的模型连接，不改变全局 fetch、不代理数据库/JWT 请求、不返回页面，也不改变旧 MODEL_* 网关。未配置时直连；容器内不能使用宿主机 localhost。代理必须是部署者可信的 HTTP/HTTPS CONNECT 服务；不关闭 TLS 验证。

Responses 使用 instructions/input、max_output_tokens、store:false；不发送 Temperature、Chat Completions Token 参数或 DeepSeek Thinking。节点配置仍兼容原 temperature 字段，Responses 模式界面隐藏且网关忽略。流式事件转换为原有文本进度和 inputTokens/outputTokens；失败、未完成、拒绝或中断不会计为成功。当前仅文本/代码生成，不执行终端或文件工具。

接口数量不变：第四期 GET/POST model-connections、PATCH model-connections/{connectionId} 增加 apiProtocol（请求可选、响应必含）；连接测试地址和请求不变。第三期 GET models 的 connections 项增加 apiProtocol。Apifox 重新导入 `/openapi/phase-04.json` 和 `/openapi/phase-03.json`；没有新增路由。详细字段仍由源码生成。

## 第五期：发布与业务调用（2026-12-08）

已实现不可变发布快照、空间成员使用页、固定版本应用 API Key、数据库原子限流和撤销。当前为 13 张业务表、39 个接口；第五期新增 12 个，Apifox 导入 `/openapi/phase-05.json`，前期接口仍沿用。新表 WorkflowRelease、AppApiKey；App 增加 publishedReleaseId，WorkflowRun 增加 releaseId/apiKeyId/source。增量迁移保留数据，不重新 seed。

操作：`pnpm install --frozen-lockfile` → `pnpm db:migrate` → 由使用者重启 API/Worker/前端。工作台或编辑器进入“发布与 API”，发布已保存草稿；空间成员通过 `/w/{workspaceId}/apps/{appId}/use` 使用；管理员签发应用 Key 后业务系统 POST `/api/v1/invoke/apps/{appId}/runs`，再 GET 同路径 `/{runId}` 查询。成员页使用 JWT，业务接口使用独立应用 Key，不接受 JWT。

本期先用已有 DeepSeek，OpenAI 验收暂缓。发布只冻结流程定义，不冻结服务端模型凭据。停止发布/归档阻止新调用，已经接受的任务继续执行。API Key 默认 90 天、20 次成功创建/分钟，可撤销且明文仅签发时显示一次。成员页展示本人历史，管理权限与更多限制见 [第五期记录](../../docs/phases/05-publications.md)（网页 `/development/phase-5`）。测试 `pnpm test:publications` 默认不调用模型；`LIVE_PUBLISH_TEST=true pnpm test:publications` 会真实调用 DeepSeek。验证结论以阶段记录为准。

## 模型标识与连接排查（2026-12-08）

OpenAI 网页预设更新为 `gpt-6.1-sol`（Responses），对应本机 Codex 默认配置且在此 API 项目模型目录可见；不能把本机默认配置视为当前会话实际路由证明。原 gpt-5.3-codex 是此前选定的接入目标，不是协议限制，也不保证与 Codex 客户端相同。客户端登录额度与 API 项目额度需分别核对，改模型不能修复余额不足；本轮未调用 OpenAI 生成。

DeepSeek 当前官方标识 `deepseek-flash`、地址 `https://api.deepseek.com`。默认空间网页连接失败原因为其密钥与已验证可用的本机环境密钥不同，供应商 GET /models 返回 401 authentication_error。已从现有服务端凭据重新加密写入该连接，原值不回显；模型名无需修改。Chat Completions 适配器现在将供应商 401 映射为 MODEL_AUTHENTICATION_FAILED，页面提示检查密钥，而非笼统连接失败。数据库连接的密钥和目录更新无需重启，错误提示代码需由使用者加载新版 API/前端；不启停用户服务。

官方参考：[DeepSeek 首次调用与模型标识](https://api-docs.deepseek.com/)、[Codex 认证](https://developers.openai.com/codex/auth/)。修复后的实际验证结果见四期记录。
