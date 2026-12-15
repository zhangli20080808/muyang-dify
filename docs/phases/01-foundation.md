# 第一期 工程与数据基础

状态：基础功能与接口验证通过；浏览器视觉验收待完成。初始验收：2026-12-05；当前实现更新：2026-12-06。

在线页面：https://chatgpt.com/space/page_285b0a1f74fc81919db6c1f0b5684393

## 架构设计

Web / API / Worker 三个入口，config / contracts / database / security 共享包。API 是统一业务入口。PostgreSQL 存用户、会话、空间成员和 Worker 心跳；Qdrant 独立运行并开启 API Key。

开发端口：Web 4300，API 4301，PostgreSQL 55432，Qdrant 56333，全部仅绑定本机回环地址。数据库、向量库使用项目专属持久化卷，保留现有其他项目容器。

## 实现方案

pnpm workspace + Turbo；Next.js 页面和同源 API rewrite；NestJS 服务。TypeORM 实体与迁移只在 packages/database。初始化脚本创建管理员和默认空间，可重复执行且不覆盖已有密码/权限。

当前使用 scrypt 密码摘要、NestJS Passport Local/JWT。LocalStrategy 验证 email/password，JwtStrategy 验证 Bearer token 的签名、有效期、issuer/audience，再检查数据库令牌摘要与撤销状态。新 JWT 有效期为 365 天（31536000 秒），旧令牌保持原到期时间；无自动刷新令牌。已移除 Cookie、Origin 与 CSRF 登录要求。登录/注册为单实例内存 IP 限速，后续多实例需共享限速存储。

Worker 本期只运行独立心跳，尚无工作流任务和持久化任务队列；队列与 outbox 在执行期接入。Qdrant 本期验证连接与认证，尚未创建知识库索引。

## 本期新增库表

本期建立 5 张表，是当前 18 张业务表的基础；此后每期只做增量。迁移文件是 `packages/database/src/migrations/Foundation1796500000000.ts`。`pnpm db:migrate` 只执行还没执行过的迁移，执行过的名字记在系统表 `typeorm_migrations` 里，它不算业务表。

| 表                | 用途                                     |
| ----------------- | ---------------------------------------- |
| `User`            | 账号：邮箱、昵称、密码摘要               |
| `Session`         | 登录会话：只存令牌摘要，让注销立即生效   |
| `Workspace`       | 工作空间：隔离不同团队的全部资源         |
| `WorkspaceMember` | 成员关系与角色：谁能进哪个空间、能做什么 |
| `WorkerHeartbeat` | 后台 Worker 的心跳，用来判断它是否存活   |

### `LearningNote`

2026-12-13 后续新增，非第一期原始表。

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| id | text | 笔记标识 | 主键 |
| userId | text | 笔记所属用户 | 外键 → User.id，删除时 CASCADE |
| chapter | text | 课程章节编号 | 非空 |
| title | text | 笔记名称 | 非空 |
| content | text | 笔记内容 | 非空 |
| createdAt | timestamp | 创建时间 | 非空 |
| updatedAt | timestamp | 更新时间 | 非空 |

### `LearningProgress`

2026-12-15 追加。与笔记分开，删除笔记不重置学习状态。

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| userId | text | 所属用户 | 联合主键，外键 → User.id，删除时 CASCADE |
| chapter | text | 稳定的章节编号 | 联合主键 |
| status | text | 手动学习状态 | new、learning、mastered、review |
| updatedAt | timestamp | 最近一次标记时间 | 非空 |

### 入门概念：读表结构前先认识的几个词

| 词                                  | 含义                                                                                                                 | 本期在哪里能看到                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 表、行、列                          | 表像一张工作表：一行是一条记录，一列是一个字段。下文的“列”就是字段名。                                               | 全部 5 张表                        |
| 主键                                | 唯一确定一行的列，不能重复、不能为空；别的表靠它指认“是哪一条”。                                                     | `User.id`                          |
| 复合主键                            | 两列合起来才算主键，单独任何一列都可以重复。                                                                         | `WorkspaceMember`                  |
| 外键                                | 这一列的值必须是另一张表主键里已有的值，用来表达“属于谁”。                                                           | `Session.userId`                   |
| 级联删除（CASCADE）                 | 被引用的那行删除时，引用它的行跟着一起删除。                                                                         | 删除 `User` 会连带删除其 `Session` |
| 唯一索引（UNIQUE）                  | 保证这一列不出现重复值，重复写入会被数据库拒绝；同时让按这一列的查找更快。                                           | `User.email`                       |
| 索引                                | 给某些列建的“目录”，查询不必逐行扫描；代价是写入略慢、占用空间。                                                     | `Session.expiresAt`                |
| 非空（NOT NULL）与默认值（DEFAULT） | 非空表示必须填；默认值表示没填时数据库自动填上的值。                                                                 | 全部 5 张表                        |
| 事务                                | 一组写入要么全部成功、要么全部撤销，不会只做一半。                                                                   | 注册时连续写 4 张表                |
| 实体与表                            | 实体是代码里描述一张表的类（TypeORM 写法），表是数据库里真实存在的东西。实体在 `packages/database/src/entities.ts`。 | 全部 5 张表                        |
| 迁移                                | 带版本号的脚本，写明这次把表结构改成什么样。项目关闭了自动改表（`synchronize: false`），结构只能通过迁移变化。       | 本期 1 个迁移文件                  |
| ORM、Repository、DataSource         | ORM 是用代码操作数据库的工具，本项目用 TypeORM。Repository 面向一张表读写；DataSource 管理连接，也能开启事务。       | 全部 5 张表                        |

JSONB、行锁、租约、触发器、代次等词在后面的期数才出现，到时在对应期的记录里解释。逐行调用链见[认证模块学习文档](../../apps/api/src/auth/README.md)。

### `User`

| 列             | 类型         | 说明                                                    | 约束                                                        |
| -------------- | ------------ | ------------------------------------------------------- | ----------------------------------------------------------- |
| `id`           | TEXT         | 用户唯一标识；新账号由程序生成 UUID                     | 主键                                                        |
| `email`        | TEXT         | 登录邮箱，保存前统一转成小写                            | 非空；唯一索引 `User_email_key`，重复注册在这里被数据库拒绝 |
| `name`         | TEXT         | 昵称                                                    | 非空                                                        |
| `passwordHash` | TEXT         | 密码摘要，格式为 `scrypt:盐:摘要`；数据库里没有明文密码 | 非空                                                        |
| `createdAt`    | TIMESTAMP(3) | 创建时间                                                | 非空；默认当前时间                                          |

### `Session`

| 列          | 类型         | 说明                                                 | 约束                                   |
| ----------- | ------------ | ---------------------------------------------------- | -------------------------------------- |
| `id`        | TEXT         | 会话记录标识；注销时按它删除                         | 主键                                   |
| `tokenHash` | TEXT         | 登录令牌（JWT）的 SHA-256 摘要；数据库不保存令牌明文 | 非空；唯一索引 `Session_tokenHash_key` |
| `userId`    | TEXT         | 属于哪个用户                                         | 非空；外键 → `User.id`，删除时 CASCADE |
| `expiresAt` | TIMESTAMP(3) | 令牌过期时间，签发后 365 天                          | 非空；索引 `Session_expiresAt_idx`     |
| `createdAt` | TIMESTAMP(3) | 登录时间                                             | 非空；默认当前时间                     |

### `Workspace`

| 列          | 类型         | 说明                                                                                    | 约束               |
| ----------- | ------------ | --------------------------------------------------------------------------------------- | ------------------ |
| `id`        | TEXT         | 空间标识。初始化脚本创建的默认空间固定为 `workspace_default`；注册生成的个人空间是 UUID | 主键               |
| `name`      | TEXT         | 空间名称；注册时为“某昵称的工作空间”                                                    | 非空               |
| `createdAt` | TIMESTAMP(3) | 创建时间                                                                                | 非空；默认当前时间 |

### `WorkspaceMember`

| 列            | 类型 | 说明                                                                                                               | 约束                                                                                  |
| ------------- | ---- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `workspaceId` | TEXT | 属于哪个空间                                                                                                       | 复合主键的一部分；外键 → `Workspace.id`，删除时 CASCADE                               |
| `userId`      | TEXT | 哪个用户                                                                                                           | 复合主键的一部分；外键 → `User.id`，删除时 CASCADE；索引 `WorkspaceMember_userId_idx` |
| `role`        | TEXT | 角色：owner、admin、editor 可写，viewer 只读。当前代码只在注册和初始化时写入 owner，还没有添加成员或修改角色的接口 | 非空                                                                                  |

### `WorkerHeartbeat`

| 列          | 类型         | 说明                                                                   | 约束               |
| ----------- | ------------ | ---------------------------------------------------------------------- | ------------------ |
| `id`        | TEXT         | 每个 Worker 进程启动时生成的随机标识                                   | 主键               |
| `updatedAt` | TIMESTAMP(3) | 最近一次心跳时间；API 检查 20 秒内是否有记录，没有就判定 Worker 未就绪 | 非空               |
| `startedAt` | TIMESTAMP(3) | 该 Worker 进程的启动时间                                               | 非空；默认当前时间 |

### 表之间怎么关联

```text
User 1 ── n Session            用户有多条登录记录
User 1 ── n WorkspaceMember n ── 1 Workspace    成员表把用户和空间连起来
WorkerHeartbeat                独立，不关联其他表
```

二期起，应用、运行等资源都带有 `workspaceId`，指向 `Workspace`；创建人、最后修改人等列指向 `User`。判断“能不能访问”时，先查 `WorkspaceMember` 里有没有这条关系、角色是什么。

本期没有给已有表加列。全部表的逐列目录可在开发记录网页“数据库与表”按“一期”筛选查看。

### 实现细节：登录、注册、注销分别在表里做了什么

| 操作         | 代码位置                                       | 对表做了什么                                                                                                                                        |
| ------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 注册         | `AuthService.register`                         | 一个事务里依次写入 `User`、`Workspace`、`WorkspaceMember`（owner）和 `Session`；任何一步失败全部回滚。邮箱重复会触发唯一索引，接口返回 409          |
| 登录         | `AuthService.validateUser`、`login`            | 按 `email` 查 `User` 并校验密码摘要；签发 JWT；事务里删除请求里旧令牌对应的 `Session`、清理该用户已过期的 `Session`、插入新的 `Session`（只存摘要） |
| 带令牌的请求 | `JwtStrategy`、`TokenService.validateIdentity` | 先验证签名和有效期，再按令牌摘要查 `Session`；查不到或已过期就返回 401                                                                              |
| 注销         | `AuthService.logout`                           | 删除当前这条 `Session`。令牌本身没变，但数据库里已经查不到它                                                                                        |
| 健康检查     | `HealthService.ready`                          | 统计 20 秒内有心跳的 `WorkerHeartbeat` 记录，为 0 则返回 503                                                                                        |
| Worker 退出  | `apps/worker/src/main.ts` 的 `shutdown`        | 删除自己的 `WorkerHeartbeat` 记录，避免留下“假存活”                                                                                                 |

为什么要多一张 `Session` 表：JWT 自带签名和过期时间，本来可以不查数据库。但那样注销后令牌在到期前仍然有效。每次请求多查一次 `Session`，换来“注销立即失效”。

## 接口

| 方法 | 路径                    | 状态                                             |
| ---- | ----------------------- | ------------------------------------------------ |
| GET  | /api/v1/health/live     | 存活 200                                         |
| GET  | /api/v1/health/ready    | 全就绪 200，否则 503                             |
| POST | /api/v1/auth/register   | 成功 201，重复邮箱 409，参数不合法 400，限速 429 |
| POST | /api/v1/auth/login      | 登录 200，错误 401，限速 429                     |
| GET  | /api/v1/auth/me         | 仅返回 user；匿名 401                            |
| POST | /api/v1/auth/logout     | 注销 204，无响应体；无效令牌 401                 |
| GET  | /api/v1/workspaces      | 当前用户的空间                                   |
| GET  | /api/v1/workspaces/{id} | 空间详情；非成员 404                             |

响应：有内容的成功响应 {data,requestId}，注销 204 无响应体；错误 {error:{code,message},requestId}。密码、令牌、数据库连接字符串均不进入日志或页面。

## 初始验收记录（2026-12-05，历史 Session 版本）

| 检查                                        | 结果                       |
| ------------------------------------------- | -------------------------- |
| 7 个包类型检查、根目录测试文件类型检查      | 通过                       |
| Web/API/Worker 构建                         | 通过                       |
| 密码与会话/CSRF 单测                        | 2 项通过                   |
| 迁移、重复 seed                             | 通过                       |
| 匿名、错误登录、Origin、非法 JSON、会话摘要 | 通过                       |
| 空间隔离、CSRF 拒绝、注销后失效             | 通过                       |
| 直接 API 与 Web 同源代理集成检查            | 均通过                     |
| PostgreSQL 重启后账号与空间持久化           | 通过                       |
| PostgreSQL/Qdrant/Worker 就绪               | 通过                       |
| 浏览器视觉与交互验收                        | 未完成：浏览器工具连接超时 |

接口脚本 `tests/integration/foundation.ts` 会创建和清理专属测试空间。`tests/integration/persistence.ts` 会重启本项目 PostgreSQL，验证已有账号和默认空间保留；不对其他项目容器操作。

当前页面 HTTP 200 且 Web 已构建，但不能据此认定视觉和浏览器交互已经验收。

## 开发记录

- 创建 codex/v1-platform 分支。
- 创建项目总览及第一期在线页面。
- 生成本机私有 .env；不进入 Git。
- 初始化工作区、共享包、API、Worker 与登录工作台。
- Docker Hub 拉取 Qdrant 发生 EOF，已改用官方 GHCR 镜像并校验下载内容摘要。当前镜像为 linux/amd64，在 Apple Silicon 使用兼容运行，尚未进行性能测试。
- 修正构建产物 Prisma 引擎路径，API/Worker 运行依赖显式声明。
- 实际登录与同源代理检查通过，服务当前就绪。

## 启动

首次初始化：

```sh
pnpm install
pnpm setup:env
pnpm infra:up
pnpm db:check
pnpm db:migrate
pnpm db:seed
pnpm dev
```

日常只需 `pnpm dev`：自动清理旧 Web/API/Worker，启动或复用数据库依赖，生成接口目录，再启动开发服务；单独清理运行 `pnpm dev:stop`。旧环境执行 `pnpm setup:env` 补充 JWT_SECRET，Turbo 白名单已同步。完整排查步骤见 [本地开发指南](../development.md)。

管理员 email/password 在根目录本机 .env 中查看。请勿将 .env 提交或粘贴到在线开发记录。

## 本期边界

不包含应用创建、流程画布、模型调用、文档入库、发布与对外运行。工作台会如实显示开发期状态，不提供假运行结果。

## 注册闭环补充

用户新增要求已实现：注册 → 自动登录 → 独立个人工作空间 → 注销 → 再次登录。

- 请求：`POST /api/v1/auth/register`，JSON 字段 name、email、password。
- 昵称去首尾空白，2–40 字；邮箱去空白并转小写；密码 12–128 个字符。
- 页面提供确认密码、登录/注册切换、提交中状态、重复邮箱与校验错误提示。
- 用户、owner 成员、个人空间与会话同事务创建；失败回滚；注册不加入管理员空间。
- 注册使用独立 IP 限速桶，每分钟最多 10 次；当前采用 Passport JWT 和数据库令牌摘要，不再使用 Origin/Cookie/CSRF。
- 通过 `pnpm test:registration` 验证输入、重复邮箱、并发回滚、自动登录、空间隔离、退出与再次登录；测试账号和空间清理完成。
- 通过前端同源代理的注册及会话校验；原有登录集成检查、类型检查与构建通过。
- 暂无邮箱验证和密码找回；浏览器自动化连接超时，页面视觉与实际点击验收仍待完成。

本机管理员凭证保存在根目录 `.env` 的 ADMIN_EMAIL / ADMIN_PASSWORD，与数据库密码不同；不写入在线页面。

## 开发记录网页

新增 `/development`：左侧栏目、右侧内容；数据库和 API 支持搜索，表支持展开字段，命令可复制。工作台导航在新标签打开。数据库/API 目录由 schema 与控制器源码生成，根目录 dev/build 前自动刷新。当前为 5 个模型、8 个接口；只呈现结构和说明，不公开本机密钥或业务数据。

首次、日常启动、停止、端口与故障排查已合并到网页“本地启动”。已通过类型检查、构建、HTTP 访问、目录来源和无密钥检查；浏览器视觉和点击验收尚未完成。

## 后续变更：模块化与 JWT

提交 `0d3c6a7` 将 API 拆分为 auth、workspaces、health 业务模块以及 common、infrastructure 公共层，并保留原 Session 行为作为基线。随后认证切换为 NestJS `@nestjs/jwt` + Bearer，替换本文早期记录的 Cookie/CSRF 方案。当前接口与调试约定以 `docs/api-design.md` 和 `apps/api/README.md` 为准；旧验收记录仅描述当时版本。

## 当前变更与验证（2026-12-06）

- `7ac6734` 保存启动清理与 Turbo JWT_SECRET 透传修复基线；`ddc355e` 接入 Passport Local/JWT。
- JWT 新令牌有效期改为 365 天；auth/me 不签发或续期，注销 204 无响应体且立即撤销。
- Passport JWT 临时 HTTP 测试、真实数据库注册/登录及空间隔离集成测试、API 类型检查通过；Passport 接入时 API 构建与 Turbo 启动检查通过。旧进程清理测试覆盖子进程和其他项目端口保护。
- 浏览器视觉/点击验收状态仍以上方未完成记录为准，不以接口测试替代。

启动依赖时 `pnpm infra:up` 会先检查 Docker 引擎（10 秒超时），再执行 Compose up -d（最多等待 180 秒，每 10 秒提示进度）。截图若停在 infra:up，先检查 Docker Desktop 和 `docker info`；引擎无响应需重启 Docker Desktop 后再次执行 `pnpm dev`，重启会暂时中断其他项目容器。Compose 超时只终止等待命令，容器可能部分启动，不删除容器或数据卷。命令完成不代表全部依赖健康，继续通过 health/ready 检查。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

### TypeORM 开发启动修复（2026-12-06）

子目录 tsx watch 曾将共享实体按新版装饰器编译，导致 API/Worker 的 Reflect.getMetadata 报错。开发命令已固定使用根 tsconfig；验收改为实际运行 pnpm dev，并检查 Web 代理后的认证与依赖健康状态。

## 本阶段 API 与 Apifox 导入（2026-12-07）

本期新增接口见 [分期清单](../api/phase-01.md)。仅导入本期增量：`http://localhost:4300/openapi/phase-01.json`。全量文件为 `/openapi/all.json`，已按阶段分组。操作说明见 `/api-guide`，开发记录的 API 页可筛选阶段。所有文件由 `pnpm docs:generate` 生成，不包含真实凭据。

## 2026-12-12 模块学习与阅读布局

开发文档按开始使用、模块学习、技术参考与阶段记录分组。用户登录作为首篇样板，从架构、NestJS 实现、表结构和 API 读到动手验证。入口见 [认证模块 README](../../apps/api/src/auth/README.md) 或 `/development#auth-login`。示例状态是预期结果，认证行为以源码及实际验证为准。

本轮通过开发文档生成、前端类型检查及 5 项 OpenAPI 契约测试，HTTP 页面返回包含登录、知识库与移动导航入口。浏览器控制连接超时，未完成桌面、移动端与主题的视觉和交互验收。

## 开发文档交互升级

用户登录样板保留五个章节锚点，增加认证时序、源码步骤、生成表关系、接口示例和终端练习。全站 `⌘K` / `Ctrl+K` 搜索覆盖章节、表字段、API 和错误码，正文提供章节目录及 OpenAPI 下载。源码摘录和错误索引由生成器产生；认证接口继续以控制器及生成目录为准。

本轮检查通过文档生成（16 张表、49 个接口）、全仓及 Web 类型检查、隔离生产构建、5 项 OpenAPI 测试、2 项 JWT 测试、9 条文档路由 HTTP 检查，以及四种代码语言的双主题高亮检查。修改范围的格式检查通过。全仓格式命令仍报告 40 个文件，包含其他文档和生成物。浏览器控制连接超时，页面视觉、键盘、剪贴板和主题切换未完成实机验收。

系统架构图见 [架构设计](http://localhost:4300/development#architecture)，数据与调用关系见仓库架构说明。


## AI 学习交互练习（2026-12-13）

历史版本提供本地模拟实验。当前页面直接在织流练习，调用模型时可能产生费用。提示词与对话历史各有一组编程练习，分别编辑 `exercises/01-model-basics/prompt-exercise.mjs` 和 `exercises/02-chat-basics/messages-exercise.mjs`，运行对应目录 README 中的 `node --test` 命令。练习初始实现故意不完整，测试初次失败属于预期；完成后应通过。

## 2026-12-15 · 项目练习与应用交付

先执行 `pnpm db:migrate`，再重启 Web、API、Worker。Study1797300000000 增加 LearningProgress 与 WorkflowRun.conversationId。学习页通过 GET /api/v1/learning/progress、PUT /api/v1/learning/progress/:chapter 和 GET /api/v1/learning/notes?search= 保存状态与查询本人笔记，详情见 apps/api/src/learning-notes/README.md。

创建应用时可选 template 为 chat、knowledge 或 tool。配置模型并测试，知识问答需另选知识库，图书工具使用固定示例目录并额外调用一次模型。发布后单一文本 query 输入、含文本 answer 输出的应用默认打开对话，也可切回表单。成员 POST published/runs 可附 UUID conversationId，GET 同路径可按此字段查询最近 100 轮，默认最近 20 次运行。Worker 只读取同用户、空间、应用、版本、会话内最近六轮成功问答。使用新版本需开启新会话。来源列表为检索命中，需核对回答中的编号。

执行 `pnpm test:publications` 和 `pnpm test:knowledge` 可使用本地测试服务验证链路。单机部署与评测见仓库 docs/deployment.md。DISABLE_REGISTRATION=true 让 API 拒绝注册并返回 403，NEXT_PUBLIC_DISABLE_REGISTRATION=true 在构建时隐藏注册入口，默认均关闭限制。应用模型评测需显式提供 EVAL_URL、EVAL_APP_ID 和 EVAL_APP_KEY，`node scripts/evaluate.mjs --list` 仅列题。
