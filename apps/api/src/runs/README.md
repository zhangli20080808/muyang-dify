# 工作流执行

## 架构设计

提交工作流运行，Worker 异步执行并记录状态与事件。

```text
RunsController → RunsService → WorkflowRun → Worker → 节点执行记录
```

## NestJS 实现

对话详情、事件和取消操作校验会话所属用户。Worker 仅拼接同版本本人最近 6 轮成功问答，问题和答案各截取 600、1200 个字符。工具通过固定目录查询，不执行模型指定的函数。

入口位于本目录 Controller 和 Service。沿调用链查看 Guard、参数校验与依赖注入，跨模块依赖以对应 Module 的 imports / exports 为准。

## 数据库设计

相关实体为 WorkflowRun、WorkflowNodeRun、WorkflowRunEvent。字段、约束和外键以 TypeORM 实体与开发记录的自动生成目录为准。

## API 设计

按开发记录中的接口目录查看该模块路径、认证和状态码。实际契约以 Controller、请求 schema 和生成的 OpenAPI 为准。

## 动手验证

在仓库根目录运行 `pnpm test:execution`。联调命令可能需要本地基础服务，测试范围和本次实际结果以测试源码与运行输出为准。
