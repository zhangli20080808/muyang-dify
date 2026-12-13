# 五期 · 应用发布与调用：新增 API

发布快照、成员应用页、固定版本 API Key、异步调用与结果查询；复用前期认证和 Worker。

本期新增 13 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-05.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| POST | /api/v1/invoke/apps/{appId}/runs | 业务系统创建运行 |
| GET | /api/v1/invoke/apps/{appId}/runs/{runId} | 业务系统查询结果 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/releases | 发布版本列表 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/releases | 发布已保存草稿 |
| DELETE | /api/v1/workspaces/{workspaceId}/apps/{appId}/published | 停止发布 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/published | 成员应用输入输出定义 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/published/runs | 成员创建应用运行 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/published/runs | 我的应用运行历史 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/published/runs/{runId} | 我的应用运行结果 |
| GET | /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys | 应用密钥列表 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys | 签发固定版本应用密钥 |
| POST | /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId}/reveal | 管理员查看应用密钥 |
| DELETE | /api/v1/workspaces/{workspaceId}/apps/{appId}/api-keys/{keyId} | 撤销应用密钥 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
