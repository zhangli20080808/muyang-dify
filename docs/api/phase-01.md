# 一期 · 认证与工作空间：新增 API

本期新增登录、注册、身份、注销、工作空间及健康检查；不依赖二期、三期接口。

本期新增 15 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-01.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| POST | /api/v1/auth/login | 登录 |
| POST | /api/v1/auth/register | 注册并登录 |
| GET | /api/v1/auth/me | 当前身份 |
| POST | /api/v1/auth/logout | 退出登录 |
| GET | /api/v1/health/live | 存活检查 |
| GET | /api/v1/health/ready | 依赖就绪检查 |
| GET | /api/v1/learning/notes | 搜索我的笔记 |
| GET | /api/v1/learning/progress | 我的学习进度 |
| PUT | /api/v1/learning/progress/{chapter} | 设置章节状态 |
| GET | /api/v1/learning/chapters/{chapter}/notes | 章节笔记列表 |
| POST | /api/v1/learning/chapters/{chapter}/notes | 创建章节笔记 |
| PUT | /api/v1/learning/chapters/{chapter}/notes/{id} | 更新章节笔记 |
| DELETE | /api/v1/learning/chapters/{chapter}/notes/{id} | 删除章节笔记 |
| GET | /api/v1/workspaces | 我的工作空间 |
| GET | /api/v1/workspaces/{id} | 工作空间详情 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
