# API 结构约定

API 按业务能力组织为 NestJS feature modules。`main.ts` 仅负责启动，`bootstrap.ts` 组装 HTTP 层；`AppModule` 导入业务模块并注册全局异常过滤器。

```text
src/
  main.ts
  bootstrap.ts
  app.module.ts
  auth/                # 登录、注册、当前身份、注销
    auth.module.ts
    auth.controller.ts # 路由、请求参数、响应和 Cookie
    auth.service.ts    # 账号验证及注册事务
    dto/               # Zod 请求 schema 和推导出的 DTO 类型
    guards/            # 来源校验、认证、登录/注册限速
    session.service.ts # 会话解析、验证、CSRF 和 Cookie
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

当前提交保留旧版认证契约：随机 Session token、HttpOnly Cookie、数据库中的 token 哈希、8 小时有效期；登录和注册校验 Origin，注销额外校验 CSRF。JWT 迁移应作为独立变更，同时更新客户端、接口文档和认证回归测试。

在仓库根目录运行：

- `pnpm --filter @zhiliu/api typecheck`：类型检查。
- `pnpm --filter @zhiliu/api build`：生产构建。
- `pnpm test:api`：在临时端口启动独立 API，执行现有认证、注册、空间隔离和健康检查回归；需要数据库、Qdrant 和 Worker 已就绪，测试后关闭临时 API。
- `pnpm docs:generate`：从所有 `*.controller.ts` 生成接口开发记录。
