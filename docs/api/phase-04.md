# 四期 · 模型服务管理：新增 API

新增模型连接列表、创建、修改及真实连接测试；沿用三期模型目录和运行接口。

本期新增 4 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-04.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /api/v1/workspaces/{workspaceId}/model-connections | 模型连接列表 |
| POST | /api/v1/workspaces/{workspaceId}/model-connections | 创建模型连接 |
| PATCH | /api/v1/workspaces/{workspaceId}/model-connections/{connectionId} | 修改模型连接 |
| POST | /api/v1/workspaces/{workspaceId}/model-connections/{connectionId}/test | 真实连接测试 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
