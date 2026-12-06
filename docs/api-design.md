# 当前版本 API 设计基线

状态：设计，不代表端点已实现。2026-12-05。

## 通用规则

控制台 `/api/v1` 使用 NestJS `@nestjs/jwt` 签发的 Bearer JWT；开放 `/open/v1` 使用绑定应用的 Bearer API Key。全部资源在服务端校验工作空间归属，前端传入 workspaceId 不构成授权。

W 下文代表 `/api/v1/workspaces/{workspaceId}`。

单资源返回 `{data, requestId}`；列表返回 `{data, page:{nextCursor,hasMore},requestId}`。错误返回 `{error:{code,message,details?},requestId}`。时间为 UTC ISO 8601。limit 默认 20，最大 100；游标绑定排序和查询条件。

创建返回 201，后台任务提交返回 202，删除成功返回 204。草稿读取返回 ETag，保存必须携带 If-Match，过期返回 412；缺失前置条件返回 428。对无法访问的跨空间资源返回 404。

运行与发布支持 Idempotency-Key：作用域绑定主体、路径和请求摘要；相同键相同内容返回原资源，不同内容返回 409。保留时间及过期后语义在实现文档中明确。

## 身份与工作空间

| 方法         | 路径                  | 用途                             |
| ------------ | --------------------- | -------------------------------- |
| POST         | /api/v1/auth/register | 注册并自动登录，创建个人工作空间 |
| POST         | /api/v1/auth/login    | 登录                             |
| POST         | /api/v1/auth/logout   | 撤销当前 JWT                     |
| GET          | /api/v1/auth/me       | 当前身份                         |
| GET/POST     | /api/v1/workspaces    | 列表、创建                       |
| GET          | W/members             | 成员列表                         |
| PATCH/DELETE | W/members/{userId}    | 修改角色、移除                   |

角色 owner/admin/editor/viewer；初始化管理员走本地初始化脚本。现已包含邮箱密码注册；注册自动创建个人工作空间并签发 JWT。邮箱验证、邮件邀请和密码找回尚未实现。

## 应用、草稿和发布

| 方法             | 路径                                         | 用途              |
| ---------------- | -------------------------------------------- | ----------------- |
| GET/POST         | W/apps                                       | 列表、创建        |
| GET/PATCH/DELETE | W/apps/{appId}                               | 详情、修改、归档  |
| GET/PUT          | W/apps/{appId}/workflow/draft                | 读取/保存，乐观锁 |
| POST             | W/apps/{appId}/workflow/validate             | 校验给定定义      |
| GET              | W/apps/{appId}/workflow/versions             | 不可变版本列表    |
| GET              | W/apps/{appId}/workflow/versions/{versionId} | 版本详情          |
| POST/GET         | W/apps/{appId}/releases                      | 发布、历史        |
| DELETE           | W/apps/{appId}/release                       | 停止新公开调用    |

发布请求区分 `{source:"draft",revision}` 与 `{source:"version",versionId}`，草稿 revision 过期返回冲突。发布过程重新校验流程、连接和知识库访问。回滚创建新发布记录。

## 执行

| 方法     | 路径                              | 用途                    |
| -------- | --------------------------------- | ----------------------- |
| POST/GET | W/apps/{appId}/executions         | 提交、历史              |
| GET      | W/executions/{executionId}        | 状态、输出、用量        |
| GET      | W/executions/{executionId}/nodes  | 节点详情                |
| GET      | W/executions/{executionId}/events | SSE，Last-Event-ID 补读 |
| POST     | W/executions/{executionId}/cancel | 请求取消                |

控制台执行请求：`{source:{type:"draft",revision},inputs}` 或 `{source:{type:"version",versionId},inputs}`。提交时固定快照，202 返回 id、status、versionId（若有）、eventsUrl。

状态：queued/running/cancelling/succeeded/failed/cancelled；超时记录 failed 与 TIMEOUT 错误码。节点另有 pending/running/succeeded/failed/skipped/cancelled。

事件：execution.queued、execution.started、node.started、node.completed、node.skipped、node.failed、output.delta、execution.completed、execution.failed、execution.cancelled。事件包括递增 id、executionId、时间、nodeId（适用时）和载荷。未知未来事件应由客户端忽略并保留最终结果查询能力。

终态流补完后关闭；断开不取消；超过事件保留期返回 410，可查询最终执行结果。开放 API 使用 fetch 流读取以携带 Authorization，不把 API Key 放 URL。

## 知识与文件

| 方法             | 路径                                                    | 用途                         |
| ---------------- | ------------------------------------------------------- | ---------------------------- |
| GET/POST         | W/knowledge-bases                                       | 列表、创建                   |
| GET/PATCH/DELETE | W/knowledge-bases/{kbId}                                | 详情、修改、删除             |
| POST             | W/files                                                 | multipart 上传原文件         |
| GET              | W/files/{fileId}/content                                | 鉴权下载                     |
| GET/POST         | W/knowledge-bases/{kbId}/documents                      | 列表、从 fileId 创建入库任务 |
| GET/DELETE       | W/knowledge-bases/{kbId}/documents/{documentId}         | 状态、删除                   |
| POST             | W/knowledge-bases/{kbId}/documents/{documentId}/reindex | 重建索引                     |
| GET              | W/knowledge-bases/{kbId}/documents/{documentId}/chunks  | 分段预览                     |
| POST             | W/knowledge-bases/{kbId}/search                         | 检索测试                     |

search 请求 `{query,topK,scoreThreshold?}`；返回 chunkId、documentId、content、source、score、embeddingProfileId。score 是相关性度量，不标为概率。检索范围由服务端注入，客户端不能提交任意 Qdrant filter 或 collection。

文档状态区分 uploaded/queued/parsing/embedding/indexing/ready/failed/deleting。已有有效代次时，重建状态独立于可检索状态。切换嵌入模型属于索引重建，不作为普通无副作用 PATCH。

## 模型与密钥

| 方法         | 路径                                      | 用途       |
| ------------ | ----------------------------------------- | ---------- |
| GET/POST     | W/model-connections                       | 列表、创建 |
| PATCH/DELETE | W/model-connections/{connectionId}        | 修改、停用 |
| POST         | W/model-connections/{connectionId}/test   | 连接测试   |
| GET          | W/model-connections/{connectionId}/models | 模型列表   |
| GET/POST     | W/apps/{appId}/api-keys                   | 列表、签发 |
| DELETE       | W/apps/{appId}/api-keys/{keyId}           | 撤销       |

模型凭证加密存储，不返回原文；API Key 只存摘要、首次签发返回原文。连接地址执行出站策略，本地模型通过显式配置放行。

## 开放接口

| 方法 | 路径                                     | 用途             |
| ---- | ---------------------------------------- | ---------------- |
| POST | /open/v1/apps/{appId}/executions         | 当前发布版本运行 |
| GET  | /open/v1/executions/{executionId}        | 查询自己的执行   |
| GET  | /open/v1/executions/{executionId}/events | 订阅自己的事件   |
| POST | /open/v1/executions/{executionId}/cancel | 取消自己的执行   |

开放请求仅接受 `{inputs}`，不能指定草稿或任意版本。Key 既绑定应用，也需校验其执行权限；执行查询绑定发起 Key 或经授权的调用主体，不能因同属应用就默认互读。撤销 Key 后停止新的受保护请求。

聊天应用的 conversation/message 端点和 OpenAI 兼容层在完成基础执行契约后细化，不提前声明兼容。

## 合同维护与验收

contracts 是唯一请求/响应模型来源；实现时生成 OpenAPI 和 api-client，CI 检查漂移。上述 Markdown 是设计说明，尚非生成的 OpenAPI。

接口验收至少覆盖：跨空间资源、角色不足、重复提交、旧草稿覆盖、并发发布、Key 撤销、非法文件、入库失败、索引切换、取消竞态、SSE 断线补读与过期。

## JWT 调试约定

登录与注册成功响应的 data 包含 user、accessToken、tokenType（Bearer）和 expiresIn（28800 秒）。所有受保护接口携带 `Authorization: Bearer <accessToken>`；不再接受旧 Cookie 或自定义 token 请求头，也不需要 Origin/CSRF。`GET /api/v1/auth/me` 无请求体，返回当前 user。

JWT 使用独立 JWT_SECRET、HS256、issuer=zhiliu-api、audience=zhiliu-client；验证签名和有效期后检查数据库令牌摘要记录。保留数据库撤销状态以保证 POST /api/v1/auth/logout 后立即失效。有效期 8 小时，目前不提供刷新令牌，过期重新登录。前端存储于当前标签页 sessionStorage。旧 Session 实现基线为提交 0d3c6a7。

认证实现使用 NestJS Passport Local/JWT 策略。LocalStrategy 的账号字段为 email，不使用 username；接口路径和响应格式保持不变。登录经限速和输入校验后才执行密码验证；JWT 经签名和有效期验证后继续检查数据库撤销状态。具体结构见 apps/api/README.md。
