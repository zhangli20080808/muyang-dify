# 二期 · 应用管理与工作流草稿：新增 API

本期仅新增应用管理、草稿读写和校验；登录请复用一期接口。

本期新增 9 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-02.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /api/v1/workspaces/{workspaceId}/apps | 应用列表 |
| POST | /api/v1/workspaces/{workspaceId}/apps | 创建工作流应用 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId} | 应用详情 |
| PATCH | /api/v1/workspaces/{workspaceId}/apps/{appId} | 修改应用资料 |
| DELETE | /api/v1/workspaces/{workspaceId}/apps/{appId} | 归档应用 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/restore | 恢复应用 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/workflow/draft | 读取工作流草稿 |
| PUT | /api/v1/workspaces/{workspaceId}/apps/{appId}/workflow/draft | 保存工作流草稿 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/workflow/validate | 校验工作流 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
