# 应用管理

## 架构设计

创建与查询应用，按工作空间检查成员权限。

```text
AppsController → AppsService.access → Repository → App
```

## NestJS 实现

创建时可传 template 选择 chat、knowledge 或 tool，模板只生成初始草稿，模型与知识库由用户选择。

入口位于本目录 Controller 和 Service。沿调用链查看 Guard、参数校验与依赖注入，跨模块依赖以对应 Module 的 imports / exports 为准。

## 数据库设计

相关实体为 App。字段、约束和外键以 TypeORM 实体与开发记录的自动生成目录为准。

## API 设计

按开发记录中的接口目录查看该模块路径、认证和状态码。实际契约以 Controller、请求 schema 和生成的 OpenAPI 为准。

## 动手验证

在仓库根目录运行 `pnpm test:api`。联调命令可能需要本地基础服务，测试范围和本次实际结果以测试源码与运行输出为准。
