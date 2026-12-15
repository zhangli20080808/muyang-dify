# 章节学习笔记

## 架构设计

```text
/learn → request → JwtAuthGuard → LearningNotesController → StudyService → PostgreSQL
```

## NestJS 实现

笔记属于登录用户和课程章节，不属于工作空间。学习页面使用当前标签页的 JWT 调用 API；`JwtAuthGuard` 验证身份，控制器从认证结果取得用户 ID，Repository 在读取、修改和删除时同时限定用户及章节。笔记正文按纯文本处理。

learning-notes.module.ts 注册服务，study.service.ts 负责跨章节搜索和进度。进度与笔记独立，完成或重学不删除原笔记。

## 数据库设计

Study1797300000000 增加 LearningProgress。userId 与 chapter 联合主键，重复标记用 ON CONFLICT 更新，数据库限制四种状态。

`LearningNote` 保存 ID、用户 ID、章节编号、名称、内容和创建/更新时间。用户删除时数据库级联删除笔记；查询按用户和章节索引。使用显式迁移 `LearningNotes1797200000000`，不启用自动同步。章节编号形如 `01-01`；名称去除首尾空白后长度 1–120，内容最多 50000 字符。

## API 设计

GET /api/v1/learning/progress 按更新时间倒序。PUT /api/v1/learning/progress/:chapter 接收 status，允许 new、learning、review、mastered。GET /api/v1/learning/notes?search=关键词 在本人标题和正文中做不区分大小写的字面匹配，返回最近 100 条，关键词最多 160 字符。

接口前缀 `/api/v1/learning/chapters/:chapter/notes`，均需 Bearer JWT：GET 返回最近更新的最多 100 条；POST 接收 `{ "title": "学习笔记", "content": "我的理解" }`；PUT `/:id` 接收同样的数据；DELETE `/:id` 删除。其他用户或章节的笔记按不存在处理。保存和删除结果以接口响应为准。

## 动手验证

执行 `pnpm db:migrate`，重启 API 和 Web 后登录，在学习页打开章节，填写名称与内容并保存。保存成功后可编辑或删除。加载失败先检查登录状态、API 和数据库迁移；笔记只在当前用户账号下可见，不会跨账号共享。页面切换章节时重置未保存的编辑内容。

## 阅读与验证

依次阅读实体与迁移、控制器、`apps/web/src/app/learn/notes.tsx`，再从学习页面进入章节。运行 `pnpm typecheck`、`pnpm docs:generate`；实际验收应覆盖创建、编辑、刷新、删除和跨用户隔离。

工作流状态管理专题使用 14-01 至 14-06，复用章节进度与笔记接口，无新增表。
