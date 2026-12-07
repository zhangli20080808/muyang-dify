# 三期 · 模型目录与工作流运行：新增 API

本期仅新增模型目录、创建运行、运行历史/详情、取消及 SSE；登录和保存草稿分别复用一期、二期。

本期新增 6 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-03.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /api/v1/workspaces/{workspaceId}/models | 模型配置状态与目录 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/runs | 创建运行 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/runs | 最近运行列表 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/runs/{runId} | 运行详情与节点结果 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/runs/{runId}/cancel | 取消运行 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/runs/{runId}/events | 运行事件流与回放 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
