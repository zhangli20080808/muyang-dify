# 第一期 工程与数据基础

状态：基础功能与接口验证通过；浏览器视觉验收待完成。日期：2026-12-05。

在线页面：https://chatgpt.com/space/page_285b0a1f74fc81919db6c1f0b5684393

## 架构设计

Web / API / Worker 三个入口，config / contracts / database / security 共享包。API 是统一业务入口。PostgreSQL 存用户、会话、空间成员和 Worker 心跳；Qdrant 独立运行并开启 API Key。

开发端口：Web 4300，API 4301，PostgreSQL 55432，Qdrant 56333，全部仅绑定本机回环地址。数据库、向量库使用项目专属持久化卷，保留现有其他项目容器。

## 实现方案

pnpm workspace + Turbo；Next.js 页面和同源 API rewrite；NestJS 服务。Prisma schema 与迁移只在 packages/database。初始化脚本创建管理员和默认空间，可重复执行且不覆盖已有密码/权限。

scrypt 密码摘要；随机会话令牌仅存 SHA-256 摘要；HttpOnly/SameSite Cookie；写请求检查 Origin，注销另校验绑定会话的 CSRF 令牌。登录单实例限速为内存实现；未来多 API 实例时要改为共享限速存储。生产 HTTPS 环境使用 Secure Cookie。

Worker 本期只运行独立心跳，尚无工作流任务和持久化任务队列；队列与 outbox 在执行期接入。Qdrant 本期验证连接与认证，尚未创建知识库索引。

## 接口

| 方法 | 路径                    | 状态                                             |
| ---- | ----------------------- | ------------------------------------------------ |
| GET  | /api/v1/health/live     | 存活 200                                         |
| GET  | /api/v1/health/ready    | 全就绪 200，否则 503                             |
| POST | /api/v1/auth/register   | 成功 201，重复邮箱 409，参数不合法 400，限速 429 |
| POST | /api/v1/auth/login      | 登录 200，错误 401，限速 429                     |
| GET  | /api/v1/auth/me         | 身份、CSRF Token；匿名 401                       |
| POST | /api/v1/auth/logout     | 注销 204；CSRF 不合法 403                        |
| GET  | /api/v1/workspaces      | 当前用户的空间                                   |
| GET  | /api/v1/workspaces/{id} | 空间详情；非成员 404                             |

响应：成功 {data,requestId}；错误 {error:{code,message},requestId}。密码、令牌、数据库连接字符串均不进入日志或页面。

## 验证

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

```sh
pnpm install
pnpm setup:env
pnpm infra:up
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

管理员 email/password 在根目录本机 .env 中查看。请勿将 .env 提交或粘贴到在线开发记录。

## 本期边界

不包含应用创建、流程画布、模型调用、文档入库、发布与对外运行。工作台会如实显示开发期状态，不提供假运行结果。

## 注册闭环补充

用户新增要求已实现：注册 → 自动登录 → 独立个人工作空间 → 注销 → 再次登录。

- 请求：`POST /api/v1/auth/register`，JSON 字段 name、email、password。
- 昵称去首尾空白，2–40 字；邮箱去空白并转小写；密码 12–128 个字符。
- 页面提供确认密码、登录/注册切换、提交中状态、重复邮箱与校验错误提示。
- 用户、owner 成员、个人空间与会话同事务创建；失败回滚；注册不加入管理员空间。
- 注册使用独立 IP 限速桶，每分钟最多 10 次；保持 Origin、HttpOnly Cookie、会话摘要与 CSRF 策略。
- 通过 `pnpm test:registration` 验证输入、重复邮箱、并发回滚、自动登录、空间隔离、退出与再次登录；测试账号和空间清理完成。
- 通过前端同源代理的注册及会话校验；原有登录集成检查、类型检查与构建通过。
- 暂无邮箱验证和密码找回；浏览器自动化连接超时，页面视觉与实际点击验收仍待完成。

本机管理员凭证保存在根目录 `.env` 的 ADMIN_EMAIL / ADMIN_PASSWORD，与数据库密码不同；不写入在线页面。

## 开发记录网页

新增 `/development`：左侧栏目、右侧内容；数据库和 API 支持搜索，表支持展开字段，命令可复制。工作台导航在新标签打开。数据库/API 目录由 schema 与控制器源码生成，根目录 dev/build 前自动刷新。当前为 5 个模型、8 个接口；只呈现结构和说明，不公开本机密钥或业务数据。

首次、日常启动、停止、端口与故障排查已合并到网页“本地启动”。已通过类型检查、构建、HTTP 访问、目录来源和无密钥检查；浏览器视觉和点击验收尚未完成。

## 后续变更：模块化与 JWT

提交 `0d3c6a7` 将 API 拆分为 auth、workspaces、health 业务模块以及 common、infrastructure 公共层，并保留原 Session 行为作为基线。随后认证切换为 NestJS `@nestjs/jwt` + Bearer，替换本文早期记录的 Cookie/CSRF 方案。当前接口与调试约定以 `docs/api-design.md` 和 `apps/api/README.md` 为准；旧验收记录仅描述当时版本。
