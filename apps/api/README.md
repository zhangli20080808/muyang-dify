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

认证接入 NestJS `@nestjs/passport`：LocalStrategy 使用 `passport-local` 验证 email/password；JwtStrategy 使用 `passport-jwt` 验证 Bearer JWT。`@nestjs/jwt` 负责签发，`JwtModule.registerAsync` 注入配置，Passport 登录 Session 关闭。签名算法固定为 HS256，验证签名、issuer、audience、有效期和必要 claims。有效期为 8 小时，过期需重新登录，当前不提供 refresh token。

登录/注册返回 `{ user, accessToken, tokenType: 'Bearer', expiresIn: 28800 }`；`GET /auth/me` 返回 `{ user }`。受保护接口请求头为 `Authorization: Bearer <accessToken>`。不再使用 Cookie、自定义 token 请求头、Origin 或 CSRF 令牌。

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
