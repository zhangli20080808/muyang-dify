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
