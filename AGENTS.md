# 项目协作约定

## 实现方式

API 优先使用 NestJS 的 Module、Provider、依赖注入、Guard、Pipe、Interceptor、ExceptionFilter 和生命周期钩子处理对应职责。第三方能力优先选择成熟且维护中的集成；认证采用 Passport Local/JWT；数据库采用 PostgreSQL + TypeORM，优先使用 @nestjs/typeorm、Repository 和 DataSource 事务；禁止开启 synchronize 自动改表。按业务能力拆分模块，避免把业务堆进 main.ts，也不增加没有实际用途的抽象。具体结构见 apps/api/README.md。

## 文档同步

对话或代码变更涉及启动、命令、配置、接口、认证、有效期、数据模型、目录结构或操作流程时，必须在同一任务内更新所有受影响的仓库说明和开发记录网页，不能只在聊天里解释或承诺稍后更新。

- 启动和排查：README.md、docs/development.md、apps/web/src/app/development/page.tsx，以及相关阶段记录。
- API、认证和架构：apps/api/README.md、docs/api-design.md、docs/architecture.md、相关阶段记录及开发记录网页。
- 数据库/API 生成目录：修改 scripts/generate-development-docs.mjs 或其真实来源，再运行 pnpm docs:generate；不要仅手改 apps/web/src/generated/development.json。
- 保留有价值的历史验收，但注明日期与版本，不能把旧行为写成当前操作要求。验证结论只记录实际执行结果。
- 完成前搜索旧命令、旧变量、旧参数和旧数值，检查受影响的引用与示例；不将密钥、令牌或本机口令写入文档。

## 模块学习文档

新增或重要修改业务模块时，同步维护模块目录下的 README.md，按职责、目录、完整调用链、设计原因、接口/数据规则、操作示例、错误排查、源码阅读顺序与验证方式组织。以当前源码为依据，区分已实现、规划和实际验收结果；示例使用占位凭据，不照搬其他项目的配置。模块文档纳入开发记录网页的真实生成来源，避免只在聊天里讲解。已有模块随相关任务逐步补齐，不为文档改写业务实现。

业务学习长文优先按「架构设计 → 框架实现 → 数据库设计 → API 设计 → 动手验证」组织，用户登录为样板。全局架构、表目录、OpenAPI 和阶段记录通过链接提供补充；已有模块随相关任务采用该结构。

## 当前文档入口

README.md 为入口，docs/development.md 记录本地开发操作；apps/api/README.md 记录 API 实现约定，docs/api-design.md 区分已实现接口与后续设计，docs/phases/01-foundation.md 保留阶段与变更记录。

## Context7

用户询问库、框架、SDK、API、CLI 或云服务的用法、配置或调试时，先使用 Context7 的 resolve-library-id，再以完整问题调用 query-docs；优先使用对应版本和官方来源。若服务不可用，明确说明并使用官方文档核对。纯重构、业务逻辑调试、从头编写普通脚本和一般编程概念不需要额外查库文档。

## Git 提交

提交说明使用中文，可保留 feat/fix/refactor 等类型前缀。不擅自改写已有提交历史；提交前保留工作区其他任务的修改。

每完成一个重要功能节点或一组完整修复，并完成相关验证与文档同步后，主动汇总改动、验证结果和建议的提交范围，询问用户是否提交代码。用户确认后再提交；已有明确提交授权时直接执行，不重复询问。不要将零碎编辑逐个提交，也不要未经梳理将工作区积累的其他任务修改一并提交。

## 按钮操作反馈

用户触发的异步按钮必须立即显示进行中状态并防止重复提交，完成后明确提示成功或失败。沿用全局 Toast；关键错误同时留在相关区域，不能只在滚出视口的页头显示。HTTP 200 但业务 ok:false 必须按失败提示。运行提交成功只表示已接受任务，真实完成另行提示。不要把密钥或供应商敏感正文写入提示。
