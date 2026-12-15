# 用户登录

跟踪邮箱密码登录、JWT 鉴权和退出撤销，最后用测试账号验证一次。

## 架构设计

用户通过邮箱和密码建立登录会话。后续请求携带 Bearer JWT，API 验证令牌并查找数据库会话。业务模块随后根据身份检查工作空间和资源权限。

```text
浏览器                          API                           PostgreSQL
  │── 邮箱与密码 ────────────→│── 查询账号、核对密码摘要 ──→│ User
  │←─ JWT 与用户信息 ────────│── 保存令牌摘要 ────────────→│ Session
  │── Bearer JWT ────────────→│── 验签、查询有效会话 ─────→│ Session
  │←─ 当前用户 ─────────────│
  │── 退出 ─────────────────→│── 删除当前会话 ────────────→│ Session
  │←─ HTTP 204 ──────────────│
```

JWT 的签名和有效期用于判断令牌本身是否有效。数据库会话决定服务端是否继续接受该令牌。退出删除会话后，即使令牌还没到期，下一次请求也会返回 401。网页在当前标签页的 sessionStorage 中保存令牌。

## NestJS 实现

DISABLE_REGISTRATION=true 时注册返回 403，已有账号仍可登录。生产构建可用 NEXT_PUBLIC_DISABLE_REGISTRATION=true 隐藏注册入口。

### 从请求入口读代码

| 步骤       | 对照文件                                                                                    | 职责                                                          |
| ---------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 路由与限流 | [AuthController](auth.controller.ts)、[AuthRateLimitGuard](guards/auth-rate-limit.guard.ts) | 接收登录请求，按动作和 IP 限制频率                            |
| 校验请求体 | [LocalAuthGuard](guards/local-auth.guard.ts)、[登录 Schema](dto/auth.schema.ts)             | 在 Passport 读取邮箱和密码之前验证请求                        |
| 验证密码   | [LocalStrategy](strategies/local.strategy.ts)、[AuthService](auth.service.ts)               | 查询 User、验证密码摘要，把公开用户信息交给 Controller        |
| 签发与撤销 | [TokenService](token.service.ts)、[AuthService](auth.service.ts)                            | 签发令牌，保存摘要，退出时删除当前会话                        |
| 鉴权       | [JwtAuthGuard](guards/jwt-auth.guard.ts)、[JwtStrategy](strategies/jwt.strategy.ts)         | 验签并检查会话，向受保护路由提供身份                          |
| 模块组装   | [AuthModule](auth.module.ts)                                                                | 注册 Passport 策略和 Provider，导出 JWT Guard 与 TokenService |

登录 Guard 中的执行顺序解释了为什么请求校验放在这一层。

```ts
canActivate(context: ExecutionContext) {
  const req = context.switchToHttp().getRequest<LoginRequest>()
  req.body = this.validation.transform(req.body)
  return super.canActivate(context)
}
```

### 登录、鉴权和退出的调用链

```text
POST /api/v1/auth/login
→ AuthRateLimitGuard：检查请求频率
→ LocalAuthGuard：用 loginSchema 校验并规范化请求体
→ LocalStrategy：读取 email/password
→ AuthService.validateUser：查账号并验证密码
→ Passport 把公开用户信息放进 req.user
→ AuthController.login → AuthService.login
→ TokenService.issue 签发 JWT
→ 事务保存 Session 摘要、清理相关旧记录
→ 返回 data.accessToken 和用户信息

GET /api/v1/auth/me（或业务模块受 JWT 保护的路由）
→ JwtAuthGuard → JwtStrategy 验证签名、有效期、issuer/audience
→ TokenService.validateIdentity 检查 claims 与 Session
→ req.user 保存包含数据库会话的身份信息
→ Controller 读取身份；业务接口继续检查资源权限

POST /api/v1/auth/logout
→ 同样验证 JWT 和 Session
→ AuthService.logout 删除当前 Session
→ 204，无响应体；同一令牌随后不能再次通过认证
```

注册通过 AuthRateLimitGuard 和 registerSchema，事务内创建用户、个人工作空间、owner 成员关系和 Session，成功后直接返回令牌。任一步失败整体回滚；邮箱唯一冲突返回 409。

### 设计细节

- Local 策略用于验证这一次提交的邮箱密码；JWT 策略用于验证后续请求的令牌。这里的 local 是策略名称，不表示模型在本机运行。
- 本项目在受保护路由上显式使用 JwtAuthGuard，并非全局 APP_GUARD + Public 装饰器。新增业务路由需要确认认证保护，不能照搬其他项目的公开策略。
- 登录先在 LocalAuthGuard 内校验请求，再交给 Passport 提取字段。只在 Controller 参数上加 Pipe，无法替代当前这一步前置校验；可直接对照 canActivate 的调用顺序理解。
- PassportModule 的 session:false 关闭 Passport 登录会话机制；数据库 Session 表是我们保存的令牌撤销记录，二者不是同一种 Session。
- JWT 验证后仍查询数据库，因此删除 Session 就能立即退出。单纯在浏览器删 Token 无法撤销泄露出去的令牌。
- 构造函数使用显式 Inject，因为当前构建没有依赖 emitDecoratorMetadata 自动推断注入类型。

## 数据库设计

`User.id` 与 `Session.userId` 是一对多关系。数据库外键在用户删除时级联清理其会话。完整定义见 [TypeORM 实体](../../../../packages/database/src/entities.ts)。

| 表与字段                 | 约束或用途                    | 何时读写                             |
| ------------------------ | ----------------------------- | ------------------------------------ |
| User.id / email          | 主键 / 邮箱唯一索引           | 注册写入，登录按邮箱查找             |
| User.name / passwordHash | 昵称 / 密码摘要               | 登录验证摘要，响应只返回公开信息     |
| Session.id / userId      | 主键 / 指向 User 的外键       | 登录时创建记录，退出按会话 ID 删除   |
| Session.tokenHash        | JWT 的 SHA-256 摘要，唯一索引 | 登录时写入，鉴权时按摘要查找         |
| Session.expiresAt        | 截止时间，普通索引            | 签发时写入，鉴权和清理过期会话时使用 |

注册事务同时创建 User、个人工作空间、owner 成员关系和 Session。登录事务保存新 Session，同时清理请求携带的旧会话和该用户的过期会话。

## API 设计

接口完整前缀为 /api/v1；标准成功响应使用 `{ data, requestId }`，退出接口除外。

| 方法 | 路径           | 成功响应               |
| ---- | -------------- | ---------------------- |
| POST | /auth/register | 201，data 为用户和令牌 |
| POST | /auth/login    | 200，data 为用户和令牌 |
| GET  | /auth/me       | 200，data.user         |
| POST | /auth/logout   | 204，无响应体          |

登录 email 去首尾空白、校验邮箱、最长 254 字符；密码 1–256 字符。注册 name 去首尾空白、2–40 字符，密码 12–128 字符。密码不 trim；请求拒绝额外字段。邮箱在 Service 中转为小写。

令牌响应的关键字段如下，值为示意：

```json
{
  "data": {
    "user": { "id": "用户ID", "email": "learner@example.com", "name": "学习用户" },
    "accessToken": "此处为签发的JWT",
    "tokenType": "Bearer",
    "expiresIn": 31536000
  },
  "requestId": "请求追踪ID"
}
```

有效期固定为 365 天（31536000 秒）。JWT 使用 HS256，校验签名、有效期、issuer、audience 和必要 claims。数据库保存令牌 SHA-256 摘要，不保存明文 Token。当前无 refresh token；前端 Token 保存在当前标签页 sessionStorage。

完整接口可查 [API 目录](/development#api) 或 [认证阶段 OpenAPI](/openapi/phase-01.json)。

## 动手验证

先按根目录开发指南启动已有环境；下面使用 API 直连端口 4301，网页同源入口为 4300。使用自己的测试账号，不把真实密码写进文档或提交记录。

```bash
curl -i http://127.0.0.1:4301/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"learner@example.com","password":"替换为测试账号密码"}'

TOKEN='替换为data.accessToken'
curl -i http://127.0.0.1:4301/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN"

curl -i -X POST http://127.0.0.1:4301/api/v1/auth/logout \
  -H "Authorization: Bearer $TOKEN"

# 同一个令牌退出后再次访问，预期 401
curl -i http://127.0.0.1:4301/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

预期顺序为登录 200 → me 200 → logout 204 → me 401；这是验证目标，不是本次在线调用结果。注册入口需要 name/email/password，注册成功已有令牌，不必再登录。

### 排查常见失败

| 现象                         | 检查位置与原因                                            |
| ---------------------------- | --------------------------------------------------------- |
| 400                          | dto/auth.schema.ts；邮箱、密码长度、额外字段等            |
| 401 INVALID_CREDENTIALS      | AuthService.validateUser；邮箱或密码错误                  |
| 401 令牌失效                 | JwtStrategy / TokenService；签名、过期、摘要记录或 claims |
| 409 EMAIL_ALREADY_REGISTERED | 注册邮箱唯一约束冲突，事务回滚                            |
| 429 RATE_LIMITED             | AuthRateLimitGuard / RateLimitService                     |

当前限流按动作与 IP 分组，一分钟窗口最多累计 10 次；登录成功会清除该组记录。它使用单进程内存，多实例部署时需要另行设计共享限流。未知账号也验证 dummy hash，降低直接区分账号存在性的机会。

### 源码练习与自动化检查

按 auth.controller.ts → guards/local-auth.guard.ts → strategies/local.strategy.ts → auth.service.ts → token.service.ts → strategies/jwt.strategy.ts → auth.module.ts 阅读。

读完应能解释：为什么 Local 和 JWT 都需要？req.user 在两条链路里为何不同？JWT 还没过期为什么退出后会 401？身份认证与工作空间授权分别发生在哪里？

仓库根目录验证命令：`pnpm test:jwt` 验证签发/claims/撤销逻辑；`pnpm test:api` 验证独立 API 的认证与空间等回归，需要相关基础服务就绪；`pnpm test:registration` 验证注册流程。详细测试范围以各测试源码及实际输出为准。

### 网页学习入口

[用户登录学习页](http://localhost:4300/development#auth-login) 将这里的五段内容组织成可切换的时序图、源码步骤、表关系、API 示例与终端练习。API 和表目录来自文档生成器，步骤中的代码从认证源码提取。
