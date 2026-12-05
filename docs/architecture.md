# 当前版本架构基线

日期：2026-12-05。状态：设计基线，尚未实现。

## 产品范围

应用工作台、可视化工作流、六类节点、模型连接、知识库上传与检索、调试事件、版本发布、API Key、执行历史。UI 参考此前生成的工作台、知识库和流程画布三张效果图。

首版使用 PostgreSQL + Qdrant。此前 pgvector 建议已被这项选择替代。LangChain/LangGraph 集中式 ai-engine 作为备选方案，不混入当前版。

## 进程与代码布局

```text
apps/
  web/                 Next.js 控制台
  api/                 NestJS 统一业务 API
  worker/              工作流、文档入库及清理任务
packages/
  contracts/           请求、响应、错误和事件契约
  application/         API 和 Worker 共享业务用例
  workflow-schema/     带 schemaVersion 的工作流协议和校验
  workflow-engine/     图调度、上下文、变量、执行器、事件
  model-providers/     Ollama、OpenAI-compatible 模型与嵌入适配
  knowledge/           解析、切分、检索协调、引用
  vector-store/        向量存储接口及 Qdrant 适配
  database/            唯一 Prisma schema、迁移、仓储
  jobs/                pg-boss 队列、任务定义和 outbox 投递
  storage/             本地文件存储及对象存储接口
  security/            凭证加密、Key 摘要、出站请求策略
  observability/       结构化日志、请求和运行关联
  api-client/          从接口契约生成客户端
  ui/                  通用界面组件
  config/              环境变量校验
  tooling/             TypeScript、Lint 等共享配置
infra/
  docker/
  gateway/
  compose.dev.yml
  compose.prod.yml
tests/
  integration/
  e2e/
  fixtures/
docs/
  alternatives/
  references/
```

Web 只依赖浏览器可用的 UI、协议、契约和客户端；API/Worker 依赖业务服务。引擎通过模型、检索、事件接口工作，不直接依赖数据库、Web 框架或文件系统。包依赖必须无环。

## 存储职责

- PostgreSQL：用户、会话、工作空间、应用、草稿、不可变流程版本、发布、执行、节点运行、事件、会话消息、文档、分段原文、模型连接、API Key 摘要、outbox、审计。
- Qdrant：分段向量及 workspaceId、knowledgeBaseId、documentId、chunkId、generation 等元数据。默认以知识库索引配置/代次定位集合，避免不同模型或维度混入同一向量空间。集合名称由服务端生成。
- 文件存储：原始上传文件；数据库保存文件定位和校验和。数据库、文件、有效向量索引都要有恢复策略；向量可从原文重建，但备份恢复后需对齐索引状态。

## 工作流语义

Start、LLM、HTTP、Condition、Knowledge、End 六类节点。发布前校验结构、环、可达性、开始结束约束、端口、类型与变量依赖。

运行时按边的未决/激活/非激活状态推进节点。分支合流不能通过无条件删除未选子树实现。协议区分普通全部依赖和分支合流；不能读取被跳过路径的必需输出。

草稿采用乐观锁。发布创建不可变版本，运行固化定义与配置修订引用；密钥不写快照。撤销 Key、成员权限和停用连接等安全控制仍按实时状态检查。运行日志记录版本、模型标识、配置修订与实际用量；外部模型版本变化可能使结果不可逐字复现。

## 长任务和事件

执行记录与 outbox 同事务写入，投递器可靠投递，消费者处理重复投递。任务记录包括租约、心跳、超时和尝试次数。只读且幂等任务可重试；外部写请求结果未知时不盲目重放。

SSE 从持久化事件序号补读，token 分片合并批量存储，避免逐 token 数据库写入。连接断开不取消任务。取消使用独立请求和协作式中止信号；任务进终态后不再被旧 Worker 回写为运行中。

## 知识库入库

上传 → 校验 → 保存原文 → 创建文档和任务 → 解析 → 带来源切分 → 嵌入 → 分批写入新向量代次 → 确认写入 → 提交有效代次。

PostgreSQL 为权限与有效版本的事实来源。检索必须附加工作空间/知识库约束，并按数据库有效代次和删除状态复核候选，必要时有界补查。重建失败保留旧代次。删除立即停止召回，物理向量清理由任务完成；过期任务写入的向量不得重新激活。

首版完成向量召回、来源引用和检索测试；关键词召回、RRF、重排作为独立后续能力，不用占位实现冒充完整功能。

## 质量与阶段

1. Monorepo、配置、PostgreSQL/Qdrant 持久化、数据库迁移、管理员初始化。
2. 工作流协议、引擎与分支合流测试；API 契约与权限基础。
3. 工作台和编辑器，保存/重开/撤销重做，运行与事件。
4. 真实模型和知识库入库检索，错误、重试、删除。
5. 发布、API Key、开放调用、执行历史和端到端验收。

完成标准包括：重启后数据保留，跨空间访问被拒绝，草稿不影响已发布版本，发布定义可追溯，分支合流正确，断流补读，取消/超时终态正确，文档失败与重建不会污染有效索引。

未发布、未部署、未测试的能力不能在交付中标为完成。备选分支计划见 alternatives/legacy-project.md。
