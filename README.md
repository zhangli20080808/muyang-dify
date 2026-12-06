# 织流 AI

目标：可私有化部署的 AI 应用与工作流平台。

当前状态：第一期基础功能和接口验证通过，浏览器视觉验收待完成。应用编辑、执行与知识库按后续阶段开发；实际验证结果见第一期记录。

- [当前版本架构](docs/architecture.md)
- [当前版本 API 基线](docs/api-design.md)
- [备选方案分析与分支计划](docs/alternatives/legacy-project.md)
- [原始补充截图](docs/references/legacy-project/manifest.json)

当前版采用 Web、API、Worker 三个入口，PostgreSQL 保存业务与任务数据，Qdrant 保存向量索引。原资料中的 LangChain/LangGraph 集中式引擎方案作为后续独立分支的备选设计。

## 本地启动与开发记录

项目运行后打开 [开发记录网页](http://localhost:4300/development)。左侧提供数据库与表、API 接口、本地启动、架构和开发过程导航；工作台入口也可在新标签打开该页面。

```sh
# 首次启动，在项目根目录执行
pnpm install --frozen-lockfile
pnpm setup:env
pnpm infra:up
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

已初始化后日常执行 `pnpm dev` 即可：先停止本项目残留的 Web、API、Worker 和开发监听进程，再启动或复用数据库依赖，最后执行开发启动命令。也可以单独执行 `pnpm dev:stop` 清理开发服务。清理支持 macOS/Linux，需要 `ps` 和 `lsof`；API 端口读取 `.env` 中的 `API_PORT`（默认 4301），Web 使用 4300。若端口由其他项目占用，会中止启动并提示占用进程，不会自动终止该进程。源码生成的数据库/API 目录会在根目录 dev/build 前刷新，也可运行 `pnpm docs:generate`。网页不展示 .env 中的口令。

### 按期记录

- [第一期 工程与数据基础](docs/phases/01-foundation.md)
- [在线开发总览](https://chatgpt.com/space/page_5c58ed5b8f148191a1ea059d368ee4dd)

启动步骤和账号读取方式见第一期记录。环境变量和本地管理员口令仅保存在被 Git 忽略的 `.env` 中。
