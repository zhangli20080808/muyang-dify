# 六期 · 知识库检索：新增 API

文档上传、向量入库、检索及工作流知识节点。

本期新增 9 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300/openapi/phase-06.json。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /api/v1/workspaces/{workspaceId}/knowledge-bases | 知识库列表 |
| POST | /api/v1/workspaces/{workspaceId}/knowledge-bases | 创建知识库 |
| GET | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents | 文档状态列表 |
| GET | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents/{documentId}/source | 读取文档原文 |
| GET | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents/{documentId}/chunks | 分页读取文档切片 |
| POST | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents | 上传文档 |
| POST | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents/{documentId}/retry | 重建文档 |
| DELETE | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents/{documentId} | 删除文档 |
| POST | /api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/search | 检索知识库 |

由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。
