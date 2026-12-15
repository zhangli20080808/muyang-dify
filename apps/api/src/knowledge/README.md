# 知识库模块：一份文件如何成为可引用的答案

更新：2026-12-11。本文按当前源码介绍已实现链路；独立问答页、更多格式和高级检索属于后续开发，不当成当前功能。

## 这个模块解决什么问题

把用户上传的资料持久化、切片、向量化，再根据问题找回相关正文，供工作流大模型生成带来源的答案。API 模块负责权限和任务提交；耗时入库由 Worker 完成。

## 先分清几个概念

| 概念       | 在当前项目里的含义                                                |
| ---------- | ----------------------------------------------------------------- |
| 原始文档   | 用户上传的 TXT/Markdown，原文保存在 PostgreSQL                    |
| 切片/分段  | 从原文切出的正文块，保存行号，便于引用                            |
| 嵌入模型   | 把正文或问题转换为数字向量；本地可选 embeddinggemma               |
| Qdrant     | 保存这些向量并查相似记录的数据库                                  |
| Collection | 当前每个知识库对应一个 Qdrant 集合                                |
| Point      | 由切片 ID、向量和 payload 组成的一条索引记录                      |
| Payload    | workspaceId、knowledgeBaseId、documentId、generation 等过滤元数据 |
| TopK       | 最多返回多少条有效命中，不是回答字数或准确率                      |
| 生成模型   | 根据问题和检索正文组织回答，例如 DeepSeek 或本地 Qwen             |

这些术语在本文仅解释项目实际用法。当前链路直接调用嵌入/检索能力，没有依赖 LangChain.js 编排。

## 文件职责与阅读顺序

```text
apps/api/src/knowledge/
├── knowledge.module.ts       # 组合 Auth、Apps、Infrastructure 依赖
├── knowledge.controller.ts   # 路由、JWT Guard、Zod Pipe、上传拦截器
├── knowledge.dto.ts          # 建库、检索和分页参数规则
├── knowledge.service.ts      # 权限、数据库、原文/切片读取、任务提交
└── README.md

packages/knowledge/src/index.ts       # splitText + KnowledgeStore 入库/检索/清理
packages/database/src/knowledge-entities.ts # 库、文档、切片实体
packages/model-providers/src/ollama.ts # 本地嵌入请求与输出校验
apps/worker/src/main.ts               # 后台轮询入口
apps/worker/src/workflow-runner.ts    # 工作流执行与知识检索连接
```

建议先看 Controller 的 upload/search，再看 Service 的 upload/search，最后追 KnowledgeStore.runOnce/search/context。共享逻辑放 packages/knowledge，让 API 召回测试和 Worker 工作流使用同一套实现。

## 第一步：上传只提交任务

```text
上传 multipart 字段 file
→ JwtAuthGuard 识别身份
→ FileInterceptor 限制单文件 256 KiB
→ KnowledgeService.find/access 校验空间、库归属与写权限
→ 校验扩展名、UTF-8、非空和非二进制
→ 保存原文、checksum、status=queued
→ 202 返回文档信息，不返回原文
```

只有 owner/admin/editor 可以修改知识库；空间成员可读取，仍须通过空间与库归属检查。上传成功不代表已经向量化；后台完成后才变为 ready。

## 第二步：Worker 切片、向量化、写索引

```text
KnowledgeStore.runOnce
→ 领取 queued 文档，设置 processingGeneration 与租约
→ 读取原文和知识库嵌入配置
→ splitText 生成正文与 startLine/endLine
→ 确认知识库对应的 Qdrant Collection
→ 每批最多 16 个切片调用嵌入模型
→ PostgreSQL 保存 KnowledgeChunk
→ Qdrant 写入切片 ID、向量及 payload
→ 所有批次成功后切换 activeGeneration，status=ready
```

当前 splitText 先规范换行，逐行拼接到约 1000 字符；单行按最多 800 字符拆开再拼接，不是固定按“每段几个 token”分段，也没有配置化重叠。切片总数必须在 1–300 之间。具体换行边界以函数输出为准。

以“星河产品保修三年，维修需提供序列号和购买凭证”为例：这段文字短时通常是一片，长文才会分成多片。片数由原文和分段逻辑决定，不应为了演示硬说每份文件都会分成多片。

向量不是答案或摘要，而是一组模型输出的数字。本地知识库配置为 embeddinggemma / 768 维时，每个正文块和查询问题都要由兼容的同一嵌入配置处理。768 是向量长度，不是允许上传 768 个字。

Collection 名称由服务端生成：knowledge\_ 加去掉连字符的知识库 ID；使用知识库配置的维度和 Cosine 距离。Qdrant payload 不保存本文正文；命中后从 PostgreSQL 读取正文与来源。

## 第三步：用户问题如何检索

```text
POST search，query="星河产品保修多久？"
→ JWT 与空间/库权限校验
→ 使用该知识库的嵌入配置将问题转为向量
→ Qdrant 查询，附加 workspaceId 和 knowledgeBaseId 过滤
→ 候选回 PostgreSQL 复核未删除、generation=activeGeneration
→ 返回前 TopK 条有效正文及文档名、行号、分数
```

TopK 在召回测试 API 中是 1–10，默认 5。候选查询有数量上限，过滤失效资料后结果可能不足 TopK；TopK 并不保证一定返回这么多。相似分数不等于答案正确的概率。

## 第四步：交给模型回答

KnowledgeStore.context 把命中格式化为带 [1]、[2] 等编号的正文，输出 content、JSON 字符串 sources 和 count。工作流按下面连接：

```text
开始：接收 query
→ 知识检索：问题配置为 {{start.query}}，选择知识库
→ 大模型：用户提示词包含问题及 {{知识节点ID.content}}
→ 结束：answer 引用模型 content，sources 引用知识节点 sources
```

测试运行的 query 输入框填实际问题，例如“星河产品保修多久？维修要准备什么？”；变量模板填在节点配置里。大模型只有收到检索正文才可据此回答，不能只连上线却忘了把 content 放进提示词。

当前库内 search 只检索，不生成答案；生成通过工作流执行。工作流配置校验中“资源尚未验证”的说明不等于结构错误，模型/知识库是否真实可用还需发布或测试运行确认。零命中拒答、引用校验等增强目标参见自建方案，不能将目标写成已经实现。

## 一致性：为什么要有 generation

重建时先写新代次，全部成功后才激活，失败保留旧代次。删除先使文档失效，物理向量后台清理。旧 Worker 即使较晚写入，也不能重新激活已删除或已换代文档。

切片分页只读取有效代次；游标形如 generation:ordinal。重建导致代次变化时返回 409 CHUNK_CURSOR_STALE，应重新读取第一页，而不是把新旧切片拼到一起。

## 接口入口

公共前缀为 /api/v1/workspaces/{workspaceId}/knowledge-bases，均需登录 JWT；下表相对路径中的 ID 用真实值替换。

| 方法   | 相对路径                                         | 用途/成功状态               |
| ------ | ------------------------------------------------ | --------------------------- |
| GET    | /                                                | 当前空间知识库列表，200     |
| POST   | /                                                | 创建库，201                 |
| GET    | /{knowledgeBaseId}/documents                     | 文档及有效切片数量，200     |
| POST   | /{knowledgeBaseId}/documents                     | multipart 上传 file，202    |
| GET    | /{knowledgeBaseId}/documents/{documentId}/source | 单份原文，200，no-store     |
| GET    | /{knowledgeBaseId}/documents/{documentId}/chunks | 有效切片分页，200，no-store |
| POST   | /{knowledgeBaseId}/documents/{documentId}/retry  | 重试或重建，202             |
| DELETE | /{knowledgeBaseId}/documents/{documentId}        | 删除并返回 accepted，200    |
| POST   | /{knowledgeBaseId}/search                        | JSON query/topK，200        |

表中列表根路径不表示必须附加末尾斜杠。标准成功响应为 data/requestId；accepted 只表示操作被接受。分页 limit 默认 20、范围 1–50，续页传上一页 nextCursor。

## 自己动手观察

先在知识库页面选本地 Ollama、已有嵌入模型及真实维度；上传一份可公开的 TXT/Markdown，等待“可检索”，对比原文与切片，再执行召回测试。

API 检索示例（TOKEN 是登录 JWT，不是应用 Key）：

```bash
TOKEN='替换为登录返回的accessToken'
WORKSPACE_ID='替换为空间ID'
KNOWLEDGE_BASE_ID='替换为知识库ID'
curl -i -X POST "http://127.0.0.1:4301/api/v1/workspaces/$WORKSPACE_ID/knowledge-bases/$KNOWLEDGE_BASE_ID/search" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"query":"星河产品保修多久？","topK":5}'
```

资料中必须真有这条业务信息；返回命中后检查 documentName、content、startLine/endLine、score，再通过工作流测试同一个问题。业务调用另走已发布应用的 invoke 接口，使用绑定发布版本的应用 Key，不能混用登录 JWT。

## 排查与验证

| 现象                      | 优先检查                                                  |
| ------------------------- | --------------------------------------------------------- |
| 上传 400/超出大小         | 文件格式、编码、是否空白/二进制、256 KiB 限制             |
| 一直 queued               | Worker 是否运行及能否连接数据库                           |
| 入库 failed               | 文档 errorCode、嵌入模型是否存在、输出维度、Qdrant 可用性 |
| 检索 503 RETRIEVAL_FAILED | query 嵌入请求、连接配置与向量服务                        |
| 结果空或不足 TopK         | 是否有有效文档，问题相关性、旧代次或删除过滤              |
| 检索有正文但回答不知道    | 模型提示词有没有引用知识节点 content，是否使用正确模型    |
| 切片分页 409              | 索引已更新，从第一页重读                                  |

从仓库根目录运行 `pnpm test:knowledge`：测试使用真实 PostgreSQL/Qdrant，但默认嵌入与生成为固定测试响应；覆盖上传、索引/检索、重建、删除、空间/角色、原文/切片和发布调用。`LIVE_KNOWLEDGE_TEST=true LIVE_GENERATION_MODEL=qwen3.5:0.8b pnpm test:knowledge` 会真实调用本地模型，需先确认服务与模型可用。测试源码使用隔离 schema 与测试索引，运行结果以当次输出为准。

学习检查：能否解释为什么 PostgreSQL 和 Qdrant 同时存在？问题为什么也要转向量？重建失败为什么还能查旧资料？只修改提示词为什么不能解决上传失败？这些比先记住库的所有 API 更重要。

## 知识库学习样板

网页学习版按架构、实现、数据、API 和实操分章。实现页签随文档生成从 KnowledgeService 与 KnowledgeStore 提取方法，表字段、外键和接口来自同一份生成目录。 [知识库学习页](http://localhost:4300/development#knowledge-learning)

数据库设计和 API 设计在学习网页与登录模块复用同一套表字段、关系和端点卡片。9 个知识库端点均提供请求、成功响应和常见错误三个页签。检索是读取操作，viewer 可执行；上传、创建、重建和删除需要写权限。

知识问答模板将 content 注入提示词，sources 作为 JSON 文本输出。引用编号对应检索顺序，需核对文件名与行号。短追问会在检索前补上上一轮问题。
