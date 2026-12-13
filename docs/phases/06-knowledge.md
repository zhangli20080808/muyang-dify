# 第六期：知识库检索闭环

实现目标：上传 UTF-8 TXT / Markdown → 分段 → 嵌入模型 → Qdrant → 知识节点 → 大模型 → 结束 → 已发布 API 调用。

## 第一批：原文、切片分页与入库状态（2026-12-10）

从工作台进入“知识库 → 具体知识库 → 文档”。上传 UTF-8 TXT 或 Markdown 后，列表在排队、处理中每 3 秒查询状态。入库完成显示“可检索”，同时展示有效切片数与上传时间。点击文档旁的“查看原文”或“查看切片”可在同一行下方展开详情。原文按纯文本显示，切片展示编号、正文与行号，页面每页 20 条。

接口共同前缀为 `/api/v1/workspaces/{workspaceId}/knowledge-bases/{knowledgeBaseId}/documents`。空间成员使用登录 JWT，可读取所属库内未删除的文档。

| 方法与相对路径                     | 页面操作             | 响应                                                        |
| ---------------------------------- | -------------------- | ----------------------------------------------------------- |
| GET `/`（既有）                    | 进入文档页或自动刷新 | 现有状态字段加 `chunkCount`，只统计生效代次                 |
| GET `/{documentId}/source`（新增） | 查看原文             | `data: { id, name, source }`                                |
| GET `/{documentId}/chunks`（新增） | 查看切片或翻页       | `data: { items, nextCursor }`，每项带代次、编号、正文和行号 |

Apifox 导入 `/openapi/phase-06.json`，第六期共 9 个接口。登录后填写 `workspaceId`、`knowledgeBaseId`、`documentId`。切片首次请求可用 `?limit=20`，范围 1–50。下一次将返回的 `data.nextCursor` 填进 `cursor`，值为 null 时已经到底。新索引生效后旧游标返回 `409 CHUNK_CURSOR_STALE`，清除游标即可从第一页查看。未入库文档返回空切片列表，重建期间可以查看上一个有效索引。原文与切片响应使用 `Cache-Control: no-store`。

本批无需数据库迁移。全仓类型检查、知识库集成和 OpenAPI 契约测试通过。集成测试覆盖排队时切片为空、上传后原文及切片统计、翻页顺序、重建期间旧索引、索引切换后旧游标失效、删除后不可读、成员权限和空间隔离。第六期接口 9 个，全量 49 个。

本机实际验收使用测试库“浏览器验收产品资料 1209”和虚构文档 `kb-batch-acceptance.txt`。本地 HTTP API 接受上传后，Worker 将文档从 `queued` 更新为 `processing`，最终为 `ready`。Ollama embeddinggemma 与 Qdrant 生成 22 个有效切片。原文与上传文本一致，切片分两页返回 20 条和 2 条，召回“星河产品的标准保修期多久？”命中包含三年保修的片段。文档 ID 为 `ebda49c3-6d9d-430c-accb-2c54d9628fa7`，留在测试库供核对。

Chrome 实际进入知识库详情，确认文档页显示原文、切片入口、有效切片数及旧文档的入库失败原因。浏览器在文件选择时断开，尝试重连超时。上述新文件通过 HTTP API 上传，因此浏览器上传及点击翻页仍待验收。

## 配置与操作

当前推荐本地 Ollama 嵌入 + DeepSeek 生成；也保留云端嵌入模式。云端模式沿用模型服务连接的服务端加密凭据、允许域名和可选代理，不新增明文密钥配置。知识库创建时选择嵌入来源；云端选择连接，本地无需连接，填写实际嵌入模型及输出维度。聊天模型和 Codex 不能代替嵌入模型。索引配置创建后不可改，换模型应创建新知识库重新入库。

1. 运行 pnpm install --frozen-lockfile、pnpm db:migrate，加载新增三张表；API 与 Worker 加载新代码。
2. 工作台“知识库”进入 /w/{workspaceId}/knowledge，选择嵌入连接、模型和维度创建库。
3. 上传 UTF-8 TXT / Markdown，单文件最大 256 KiB。空文件、二进制和非法编码拒绝。状态从 queued 到 processing，再到 ready / failed，页面自动刷新，失败显示错误代码并可重试。
4. 输入问题测试检索，核对片段、文档名称、行号和相似度。无命中不代表服务错误。
5. 工作流接成 Start→Knowledge→LLM→End。知识节点填写库 ID，query 为 {{start.query}}，topK 为 1-100（页面检索测试最多 10 条）。大模型用户提示词引用知识节点的 content，系统提示词明确“仅根据资料回答，无依据时说明不知道，并保留资料来源”。结束节点同时映射大模型 content 与知识节点 sources。
6. 保存、测试运行、发布，再通过应用 API Key 提交 inputs。任务入队成功与最终执行成功分别判断。

## 本期新增库表

本期新增 3 张表，没有给前五期的表加列。迁移文件都在 `packages/database/src/migrations/`：`Knowledge1796900000000.ts` 建三张表；次日为支持本地 Ollama 嵌入，`LocalEmbedding1797000000000.ts` 加了 `provider` 列并把 `connectionId` 改为可空。两者都只做增量，不重置数据。上面“第一批”（查看原文、切片分页、有效切片数）只是读取这些表，没有新增表或列，不需要迁移。

| 表                  | 用途                                           |
| ------------------- | ---------------------------------------------- |
| `KnowledgeBase`     | 知识库：用哪个嵌入模型、多少维，创建后不可修改 |
| `KnowledgeDocument` | 文档：上传的原文、入库状态、当前生效的索引代次 |
| `KnowledgeChunk`    | 切片：从原文切出的正文块，带原文行号           |

### 上传的内容分三处存放

上传的文件不会以“文件”形式保存到磁盘或对象存储。API 收到后只在内存里解码成 UTF-8 文本，然后分开写进下面三个地方：

```text
PostgreSQL（业务数据库）
├── KnowledgeDocument   一份文档一行。source 列保存完整原文，另存文件名和校验和
├── KnowledgeChunk      一个切片一行。content 列保存切片正文，另存它在原文的第几行到第几行
└── KnowledgeBase       一个知识库一行。保存嵌入模型名称和向量维度

Qdrant（向量数据库）
└── 每个知识库一个集合，名称为 knowledge_ 加去掉连字符的知识库 ID
    一个切片对应一个点：点 ID 就是切片 ID，向量是嵌入模型算出的一串数字
    随身只带四个过滤字段：空间 ID、知识库 ID、文档 ID、代次。这里不保存正文
```

分两处的原因：按“意思相近”找切片是 Qdrant 擅长的事；而“这份文档属于谁、现在是否有效、正文是什么”由 PostgreSQL 说了算。所以 Qdrant 里可以只有向量和 ID，丢了也能用 PostgreSQL 里的原文重建；反过来，只备份 PostgreSQL 而丢了 Qdrant，需要重新入库才能恢复检索。

### `KnowledgeBase`

| 列             | 类型         | 说明                                                          | 约束                                                                |
| -------------- | ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| `id`           | TEXT         | 知识库标识；工作流的知识节点填的就是它                        | 主键                                                                |
| `workspaceId`  | TEXT         | 属于哪个空间                                                  | 非空；外键 → `Workspace.id`，删除时 CASCADE                         |
| `name`         | TEXT         | 知识库名称                                                    | 非空                                                                |
| `connectionId` | TEXT         | 云端嵌入时使用的模型连接；本地 Ollama 时为 NULL               | 外键 → `ModelConnection.id`，删除时 RESTRICT；2026-12-08 起允许为空 |
| `model`        | TEXT         | 嵌入模型名称，例如 `embeddinggemma`、`text-embedding-3-small` | 非空                                                                |
| `dimensions`   | INTEGER      | 向量维度，必须与嵌入模型实际输出一致                          | 非空；1 到 8192                                                     |
| `createdAt`    | TIMESTAMP(3) | 创建时间                                                      | 非空；默认 NOW()                                                    |

模型和维度创建后不能改：同一个集合里的向量必须由同一个模型产生，否则互相之间无法比较。要换模型，只能新建知识库重新上传。

### `KnowledgeDocument`

| 列                     | 类型         | 说明                                                                                  | 约束                                            |
| ---------------------- | ------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `id`                   | TEXT         | 文档标识                                                                              | 主键                                            |
| `knowledgeBaseId`      | TEXT         | 属于哪个知识库                                                                        | 非空；外键 → `KnowledgeBase.id`，删除时 CASCADE |
| `name`                 | TEXT         | 上传时的文件名，最长 200 个字符                                                       | 非空                                            |
| `source`               | TEXT         | 完整原文。普通查询不会读出这一列，查看原文时才读取                                    | 非空                                            |
| `checksum`             | TEXT         | 上传文件原始字节的 SHA-256 校验和，用来核对内容                                       | 非空                                            |
| `status`               | TEXT         | 入库状态：queued 排队中、processing 入库中、ready 可检索、failed 失败、deleted 已删除 | 非空；CHECK 约束只允许这五个值                  |
| `activeGeneration`     | TEXT         | 当前生效的索引代次，检索只认这个代次的切片。为 NULL 表示暂时没有可用索引              | 可空                                            |
| `processingGeneration` | TEXT         | Worker 正在写入的代次，入库结束后清空                                                 | 可空                                            |
| `leaseExpiresAt`       | TIMESTAMP(3) | 租约到期时间；到期仍是 processing 会被重新排队                                        | 可空                                            |
| `errorCode`            | TEXT         | 入库失败时的错误码，页面据此给出中文提示                                              | 可空                                            |
| `deletedAt`            | TIMESTAMP(3) | 删除时间，为 NULL 表示未删除。删除后原文仍留在表里                                    | 可空                                            |
| `createdAt`            | TIMESTAMP(3) | 上传时间                                                                              | 非空；默认 NOW()                                |

另有按 status、createdAt 建的索引，供 Worker 查找排队最早的文档。

### `KnowledgeChunk`

| 列           | 类型    | 说明                                    | 约束                                                |
| ------------ | ------- | --------------------------------------- | --------------------------------------------------- |
| `id`         | TEXT    | 切片标识，同时用作 Qdrant 里那个点的 ID | 主键                                                |
| `documentId` | TEXT    | 属于哪份文档                            | 非空；外键 → `KnowledgeDocument.id`，删除时 CASCADE |
| `generation` | TEXT    | 这个切片属于哪一次入库（代次）          | 非空                                                |
| `ordinal`    | INTEGER | 切片在文档里的序号，从 0 开始           | 非空                                                |
| `content`    | TEXT    | 切片正文                                | 非空                                                |
| `startLine`  | INTEGER | 起始行号，从 1 开始                     | 非空                                                |
| `endLine`    | INTEGER | 结束行号，包含这一行                    | 非空                                                |

documentId、generation、ordinal 三列合起来唯一：同一次入库里，同一份文档的同一个序号只能有一个切片。

### 已有表的结构变更

| 表              | 列             | 变更               | 说明                                                                                                                                            |
| --------------- | -------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `KnowledgeBase` | `provider`     | 新增列，TEXT，非空 | 嵌入来源：`openai` 表示云端兼容接口，`ollama` 表示本地；默认 `openai`。CHECK 约束要求来源为 openai 时 `connectionId` 必填，为 ollama 时必须为空 |
| `KnowledgeBase` | `connectionId` | 由非空改为可空     | 本地 Ollama 不需要模型连接                                                                                                                      |

### 这一期新出现的词

| 词           | 含义                                                                                                                                                      | 在本项目里                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 嵌入（向量） | 把一段文字转换成固定长度的一串数字，例如 768 个。意思相近的文字，得到的数字串在几何上距离也相近。问题也要转成同样长度的数字串，才能比较“谁和问题最相近”。 | 嵌入模型 `embeddinggemma` 输出 768 维 |
| 维度         | 这串数字的长度。它不是能上传多少字，而是每个向量的数字个数。                                                                                              | `KnowledgeBase.dimensions`            |
| 集合与点     | Qdrant 的两层概念，大致相当于“表”和“行”。一个知识库一个集合，一个切片一个点。                                                                             | 集合名 `knowledge_` 加知识库 ID       |
| payload      | 点上附带的过滤字段。查询时可以要求“只在某个空间、某个知识库的范围内找”。                                                                                  | 空间 ID、知识库 ID、文档 ID、代次     |
| 代次         | 每次入库或重建时生成的一个随机标识，写在当次写入的所有切片和向量上。哪个代次生效只记在一处：文档行的 `activeGeneration`。                                 | `KnowledgeChunk.generation`           |

为什么要代次：重建时要把全部切片重新写一遍，写到一半失败了，旧的切片不能丢。所以新旧切片靠代次区分：新的全部成功后才把 `activeGeneration` 换成新代次；失败就保持旧代次不动。迟到的旧任务也无法让已删除的文档重新生效，因为代次对不上。

### 实现细节：上传、入库、检索分别对表做了什么

上传与入库（上传由 API 完成，其余由 Worker 完成）：

| 步骤           | 代码                            | 对表做了什么                                                                                                                                                                |
| -------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 上传         | API `KnowledgeService.upload`   | 文件只在内存里处理：校验扩展名、UTF-8 编码、非空、不含二进制内容。插入一行 `KnowledgeDocument`，status 为 queued，写入 source、name、checksum。接口返回 202，响应里不带原文 |
| 2 领取         | Worker `KnowledgeStore.runOnce` | 先把租约已过期的 processing 行改回 queued；生成新的代次，用 SKIP LOCKED 认领最早的一行 queued，改成 processing，写入 processingGeneration 和 10 分钟后的租约                |
| 3 切分         | Worker `splitText`              | 按行拼成约 1000 字符的片段，单行超过 800 字符的拆开。切片数必须在 1 到 300 之间                                                                                             |
| 4 向量化并写入 | Worker                          | 每批最多 16 个切片，调用嵌入模型。每批之前先续租，并确认文档没有被删除或重建；把切片写入 `KnowledgeChunk`，把向量和四个过滤字段写入 Qdrant，等写入确认后再进行下一批        |
| 5 切换         | Worker                          | 全部批次成功后，把文档行改成 ready，`activeGeneration` 换成新代次。中途失败则改成 failed 并写入 errorCode，`activeGeneration` 不动，旧索引继续可用                          |
| 6 清理         | Worker `cleanup`                | 找出已删除文档的切片，以及不属于生效代次也不属于处理中代次的切片：先删 Qdrant 的点，再删 `KnowledgeChunk` 的行，每轮最多 128 条                                             |

检索（召回测试由 API 进程执行，工作流运行时由 Worker 执行，调用的是同一个 `KnowledgeStore.search`）：

| 步骤 | 做了什么                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------------------------------- |
| 1    | 校验当前用户是该空间成员（只读成员也可以检索）                                                                    |
| 2    | 用这个知识库配置的嵌入模型，把问题转成向量                                                                        |
| 3    | 在该知识库的 Qdrant 集合里找相近的点，限定空间 ID 和知识库 ID。候选数量取 topK 的 10 倍，最多 100 个              |
| 4    | 逐个回 PostgreSQL 复核：切片存在、文档没有删除、切片的代次等于文档的 `activeGeneration`。凑够 topK 或候选用完为止 |

删除、重建与查看：

| 操作     | 代码                             | 对表做了什么                                                                                                                                                          |
| -------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 删除     | API `KnowledgeService.action`    | 把文档行改成 deleted，写入 deletedAt，清空两个代次列。检索第 4 步复核不通过，所以立即不再命中。切片行和向量随后由清理任务回收；原文仍保留在表里，本期没有彻底擦除接口 |
| 重建     | API `KnowledgeService.action`    | 只允许 ready 或 failed 的文档，把状态改回 queued。旧代次保留到新代次成功为止                                                                                          |
| 查看原文 | API `KnowledgeService.source`    | 显式读出这一份文档的 `source` 列返回；已删除或不属于该知识库返回 404                                                                                                  |
| 切片分页 | API `KnowledgeService.chunks`    | 在可重复读事务里，按序号读取生效代次的切片。游标是“代次:序号”；翻页时如果代次已经变了，返回 409，避免把新旧切片拼在一起                                               |
| 文档列表 | API `KnowledgeService.documents` | 用子查询数出每个文档在生效代次下的切片数，作为 chunkCount 返回；列表不包含原文                                                                                        |

逐行调用链和排查方法见[知识库模块学习文档](../../apps/api/src/knowledge/README.md)。

## 架构与一致性

API 按 Nest Module / Service / Controller 拆分；JWT 与空间成员校验复用现有体系。owner/admin/editor 可创建和管理，viewer 只读与检索。表与列的逐项说明见上文本期新增库表；本期小文件不引入独立文件存储。

Worker 使用数据库队列与 SKIP LOCKED 领取，处理租约十分钟，超时重排。每批最多 16 段，每段目标 1000 字符，长行按 800 字符拆开，最多 300 段。嵌入向量校验数量、索引、维度、有限值和非零值。

每知识库独立集合，向量 payload 含空间、库、文档、代次。wait=true 确认写入后，带处理代次条件更新有效代次；失败保留旧有效代次。检索先过滤空间/知识库，再以 PostgreSQL 验证候选所属文档未删除且代次有效，最多检查 topK×10（不超过 100）个候选。旧代次与删除向量由 Worker 有界清理。文档删除立即清空有效代次，不等待向量清理。

检索节点输出 content（带编号、文档和行号的正文）、sources（JSON 字符串，来源与分数）、count（命中数）。普通文本提示词可引用它们，不把来源自动伪装成模型生成的引用。

## 范围与限制

首版不支持 PDF/DOCX/OCR、关键词混合检索、重排、自动更新源文件或多轮记忆。向量相似度不是事实正确率；模型仍需遵守资料约束。数据库备份包含原文，Qdrant 可通过重新入库重建。删除是逻辑删除，向量异步回收；本期未提供原文彻底擦除接口。嵌入连接失效时检索失败，不回退成无资料回答。

## 自测记录

- pnpm db:migrate：新增三张表，原有数据保留。
- pnpm typecheck：11 个包通过。
- pnpm test:engine：22 项通过。
- pnpm test:knowledge：随机隔离 schema + 真实 Qdrant，通过上传、空文件/格式/大小限制、中文文件名、入库、带来源检索、重建失败保留旧代次、成功切代、删除停止召回、viewer 与跨空间权限，以及发布 API Key → Worker → 知识节点 → 模型 → 最终答案及来源。嵌入与生成使用固定响应，测试结束删除隔离数据库和集合，不启停主服务。
- pnpm test:openapi：5 项通过，46 个接口、第六期新增 7 个；经用户允许更新原契约测试的阶段/数量断言并新增上传与检索检查。
- 现有 OpenAI 连接实测 text-embedding-3-small / 1536 维返回 HTTP 429；在线嵌入与真实 RAG 生成尚未通过，不能把固定响应自测当作供应商验收。需要可用的 embeddings 连接后，从上传到 API 调用复验。
- API 与 Worker tsup 构建通过；前端在临时隔离目录 next build --webpack 通过编译、TypeScript 和页面生成，包含知识库及第六期记录路由，未占用用户服务 .next。
- OpenAPI 字段元数据检查通过，模型属性 title / description 与参数说明缺失均为 0。
- pnpm test:publications：原有发布、密钥、权限、并发限流与 API→Worker 固定响应回归通过。
- 浏览器控制初始化超时，尚未完成浏览器视觉与点击验收，不能用构建替代。

测试命令：`pnpm test:knowledge`（真实 PostgreSQL/Qdrant，嵌入与生成固定响应，不调用供应商）、`pnpm test:engine`、`pnpm test:openapi`、`pnpm typecheck`。

### 新嵌入连接探测（2026-12-08）

按用户授权，在默认工作空间单独创建 OpenAI Embeddings 连接（https://api.openai.com/v1），密钥通过既有 AES-GCM 机制加密保存在数据库，未覆盖聊天连接。使用 text-embedding-3-small / 1536 维少量文本探测返回 HTTP 429，供应商错误类型为 insufficient_quota；不能继续真实入库、检索和生成验收。嵌入客户端现区分 EMBEDDING_QUOTA_EXCEEDED 与 EMBEDDING_RATE_LIMITED，页面仅显示安全错误代码，不显示供应商敏感正文。补足该 API 项目可用额度或更换可用嵌入连接后重试，无需反复生成新 Key。

## 本地 Ollama 嵌入 + DeepSeek（2026-12-08）

本地首次没有模型运行服务，需要先安装/启动 Ollama，再下载嵌入模型；不能仅靠 Qdrant 完成向量化。默认方案为 embeddinggemma（约 622 MB，输出 768 维）完成文档和查询向量化，DeepSeek 负责生成回答，Qdrant 保存和检索向量。两端向量化必须使用相同模型与维度。

### 启动与配置

- 宿主机运行：安装 Ollama 后执行 `pnpm embedding:serve`（独立终端），再执行 `pnpm embedding:pull`。前者优先使用 OLLAMA_BIN 指定路径，其次 /Applications 下官方 App 的 CLI，再查 PATH 中的安装。命令读取本机 .env 中的可选 OLLAMA_BIN / OLLAMA_HOST；服务默认只绑定 127.0.0.1:11434，按 Ctrl+C 停止本命令启动的进程。
- 可选 Docker：`pnpm embedding:up`，再 `pnpm embedding:pull`。Compose 使用 local-embedding profile，日常 pnpm dev 不会强制拉取此镜像；模型保存在 ollama-data 卷。容器模式可用 `docker compose --env-file .env -f infra/compose.dev.yml stop ollama` 停止。
- API / Worker 服务端 `OLLAMA_BASE_URL` 默认 http://127.0.0.1:11434。若它们也在容器里，使用 http://ollama:11434。修改后重启 API 与 Worker；本地嵌入不走 MODEL_PROXY_URL。原始资料向量化发生在本地，检索片段仍会发送给 DeepSeek 生成答案。
- 创建知识库选择“本地 Ollama”，模型 embeddinggemma、维度 768，不需要 Key，也不选择云模型连接。API 请求 `{name,provider:"ollama",connectionId:null,model:"embeddinggemma",dimensions:768}`。旧客户端未传 provider 时仍按 openai，必须提供连接 ID。
- 错误代码 OLLAMA_UNAVAILABLE 表示服务未启动/连接或超时；OLLAMA_MODEL_NOT_FOUND 表示模型未下载；INVALID_EMBEDDING_DIMENSIONS 表示模型输出与配置不匹配。关闭 truncate 避免悄悄截断资料；配置更换模型应创建新库。

### 部署过程

本轮 Docker Hub 拉取受 Docker 代理超时影响，没有改动系统代理或重启 Docker。改从 Ollama 官方 GitHub 下载 0.13.5 macOS CLI 到 ~/Library/Caches/zhiliu/ollama-0.13.5，模型由 Ollama 下载到 ~/.ollama，使用现有 Mac 的本地推理能力。工具和模型都不进 Git 仓库。云嵌入连接与其加密凭据保留，未覆盖原配置。

### 本地方案验收

本地接口单测 2 项（批量向量、禁止截断、无鉴权头、缺模型、维度和安全错误），加原模型服务单测共 4 项通过。真实闭环已于 2026-12-09 验收通过，见下方最终记录。真实测试命令为 `LIVE_KNOWLEDGE_TEST=true pnpm test:knowledge`，使用本地真实嵌入、真实 Qdrant 和服务端已有 DeepSeek 环境配置；会调用一次 DeepSeek。测试全程使用隔离 schema 和集合，包含产品文档优先于无关食谱的语义检索检查，结束后清理测试数据。

Docker 状态排查：本轮 docker ps 可正常返回，项目 PostgreSQL healthy、Qdrant running；故障是 Docker Hub 镜像拉取经 Docker 代理超时，不能据此判断引擎或 Docker Desktop 整体不可用。原生 Ollama 已通过 /api/version 返回 0.13.5。

模型下载直连后段明显降速时，本轮仅为任务启动的 Ollama 进程注入电脑已有的 HTTPS_PROXY，并设置 NO_PROXY=127.0.0.1,localhost,::1，保留断点文件后重启该进程续传。未改系统代理、Docker 配置或数据库服务。日常需要代理下载时，可在启动 Ollama 的终端设置 HTTPS_PROXY；应用的 MODEL_PROXY_URL 不控制 Ollama 下载。代理配置不写入版本库。

## 真实闭环最终验收（2026-12-09）

- embeddinggemma:latest 已下载完成并通过 Ollama SHA-256 校验，模型清单 digest 为 85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1，约 622 MB，307.58M 参数、BF16。本机使用原生 Ollama 0.13.5，/api/embed 实际输出 768 维。
- 执行 `LIVE_KNOWLEDGE_TEST=true pnpm test:knowledge`：真实上传 → 本地嵌入 → Qdrant 写入/召回 → 发布 → API Key 创建运行 → Worker → 知识节点 → DeepSeek → 查询结果 succeeded。
- 语义检索对照：同时入库产品保修资料和无关食谱，询问保修期限，产品说明排名第一。真实最终输出：`{"answer":"根据资料，星河产品保修期为三年。[1]","sources":"[来源 JSON]"}`。来源包含产品说明.md、第 1–3 行及相似度约 0.607；相似度随具体问题变化，不作固定断言。
- 首轮真实运行未成功，后续重新执行完整测试通过；不能据此宣称供应商链路从不失败。保留安全运行错误代码断言，便于后续排查。
- 两次真实测试均在 finally 中关闭临时 API、删除隔离 schema 与 Qdrant 集合；用户现有数据、聊天连接和服务未被覆盖。测试中的模拟限流用于验证重建失败保留旧索引，不代表供应商发生了限流。
- 本地适配单测 4/4（含原模型服务测试），知识库固定响应回归、OpenAPI 5/5、11 包类型检查通过；API/Worker 构建及隔离目录前端生产构建通过。补充测试覆盖非法 UTF-8、二进制和入库过程中删除，迟到任务不能重新激活文档。
- OpenAPI 模型 title/description 和参数说明无缺失；浏览器控制此前初始化超时，本轮仍未完成浏览器点击/视觉验收，以上为接口、运行、构建验收。

### 现在如何使用

验收当时原生 Ollama 已启动；它不是开机自启服务，使用前需确认 /api/version 可访问，未运行时执行 pnpm embedding:serve。工作台 → 知识库 → 嵌入来源选“本地 Ollama” → 模型 embeddinggemma、维度 768 → 创建 → 上传 → 等待可检索 → 测试检索。工作流接 Start→Knowledge→LLM（选择 DeepSeek）→End，知识节点 query 引用 {{start.query}}，大模型提示词引用知识节点 content，结束节点映射模型 content 及知识节点 sources，保存后发布并用应用 API Key 调用。

重启电脑后，在独立终端运行 `pnpm embedding:serve`，再在另一终端按原方式运行 `pnpm dev`。模型已在 ~/.ollama 持久化，不必重下；pnpm embedding:pull 只在首次安装、更新或修复模型时运行。Docker Hub 拉取失败不影响本机原生 Ollama，但 PostgreSQL/Qdrant 仍需要 Docker 引擎正常。

### 内存与运行状态检查（2026-12-09）

当前再次检查时，未发现 Ollama 服务或 runner 进程，127.0.0.1:11434 不可访问；Docker 容器列表中也没有 Ollama，因此当前没有该服务/模型进程的常驻内存占用。此前部署为原生 macOS CLI，而非 Docker 镜像。模型文件仍保存在 ~/.ollama/models，约 622 MB（约 593 MiB）；磁盘大小不等于推理内存，加载时还需要运行缓存与计算内存。本轮未测模型加载时的峰值内存，不据文件大小给出内存实测结论。需要使用时在独立终端启动 pnpm embedding:serve，按 Ctrl+C 停止。

使用提示（2026-12-09）：再次检查时本机 Ollama 未运行。先在项目根目录独立终端执行 pnpm embedding:serve，保持窗口运行；另一个终端启动 pnpm dev。模型已下载，无需重复 embedding:pull。关闭服务窗口或按 Ctrl+C 后需重新启动，未配置开机自启。

### 直接使用 ollama 命令

本轮使用用户缓存中的官方 CLI，未做系统安装、未改 shell 的 PATH，因此直接输入 ollama 可能提示找不到命令。需要直接使用时，在当前终端执行：

```bash
export PATH="$HOME/Library/Caches/zhiliu/ollama-0.13.5:$PATH"
ollama --version
ollama list
```

export 只对当前终端生效。`ollama list` 查询的是正在运行的服务，需先在另一个终端执行 pnpm embedding:serve；服务未运行时无法列出服务中的模型。未修改用户 .zshrc，项目 pnpm embedding:serve 仍能自动找到缓存目录的 CLI。

### 迁移到官方 macOS App

当前缓存里的 CLI 本身来自官方发行包，迁移是从临时位置改为标准 App 安装，不是从第三方程序换成官方程序。用户可从 https://ollama.com/download/mac 安装并打开 Ollama.app，首次启动按其提示建立 CLI 链接。模型与配置仍位于 ~/.ollama，不删除该目录。

项目 embedding:serve 已调整为优先识别官方 App / 系统安装，缓存只作兜底；服务已运行时只提示，不重复启动。若手动在 .env 设置了 OLLAMA_BIN 指向旧缓存，需要删除该覆盖或改为官方安装路径。

确认 command -v ollama、ollama --version、ollama list 正常且存在 embeddinggemma，并用项目完成一次检索后，才删除 ~/Library/Caches/zhiliu/ollama-0.13.5 这一旧工具目录。若曾在 shell 配置中加入此缓存目录的 PATH，也应移除对应条目。保留 ~/.ollama/models、项目数据库、Qdrant 数据与项目配置。当前尚未检测到官方 App，未提前删除旧 CLI。

官方安装方式核对：当前官网的 `curl -fsSL https://ollama.com/install.sh | sh` 同样支持 macOS。已只读检查脚本的 Darwin 分支：它下载官方 App 到 /Applications，建立 /usr/local/bin/ollama 链接并启动 App，不是另一套独立的 CLI 产品。也可以手动下载 App，二选一即可；App 内含 CLI。该脚本不删除 ~/.ollama/models。此次仅核对脚本，未执行安装；安装后仍需验证旧模型可见再清理缓存。来源：https://ollama.com/download/mac 与 https://github.com/ollama/ollama/blob/main/scripts/install.sh 。

### 官方 App 迁移已完成（2026-12-09）

用户安装官方 macOS App 后，实测服务版本为 0.40.21；/usr/local/bin/ollama 指向 /Applications/Ollama.app/Contents/Resources/ollama，进程来自官方 App。原 embeddinggemma 的 digest 与先前一致，模型与 768 维配置保留。通过项目 embedOllama + KnowledgeStore 的真实接口向临时 Qdrant 集合写入产品说明/食谱向量，再查询保修期限，正确召回产品说明；临时集合已删除，未调用收费生成模型。

确认旧进程不再使用后，仅删除 ~/Library/Caches/zhiliu/ollama-0.13.5 工具目录（含本轮下载的压缩包与 CLI），保留 ~/.ollama 和全部模型数据。启动脚本已移除旧缓存兜底，使用 OLLAMA_BIN 覆盖、官方 App CLI 或 PATH。App 已运行时无需额外执行 pnpm embedding:serve；如执行也只提示服务已运行。此记录取代前文“等待官方安装/待清理”的迁移状态。

## 浏览器完整操作验收（2026-12-09）

本次通过 Chrome 实际页面操作完成，而非脚本注入状态或 API 代替点击。知识库页面创建“浏览器验收产品资料 1209”，provider=ollama、embeddinggemma、768 维，上传仓库测试文件 tests/fixtures/knowledge/browser-product-1209.md，观察排队到“可检索”。页面检索问题“星河产品保修多久？”命中原文，显示来源文件和第 1–8 行，相似度约 0.734。

在用户指定应用 cmxbn4k6p00032wh4tn8fme0d 的工作流页面新增知识检索节点，通过画布拖拽连接 Start→Knowledge→LLM→End，删除旧 Start→LLM 直连。知识库 ID 为 facd96a1-3e4a-4cdc-82e8-6e52943929bc；query 引用 {{start.query}}。选择网页管理的 DeepSeek · deepseek-flash，系统提示词要求仅依据资料回答并保留编号，用户提示词引用检索 content。结束节点保留 answer 并新增 sources，均通过页面表单配置与保存。

草稿 r68 测试运行（任务 ID 前缀 1754d65d），问题“星河产品保修多久？申请维修需要准备什么？请标注资料来源。”：四节点均成功，知识节点 count=1，命中来源 browser-product-1209.md 第 1–8 行，相似度约 0.761；DeepSeek 报告 inputTokens=161、outputTokens=33。最终 answer 为“星河产品的标准保修期限为三年，从购买凭证上的购买日期开始计算[1]。申请维修时，请准备产品序列号和购买凭证[1]。”；sources 返回文档、片段、行号与分数的 JSON 字符串。页面观察到“工作流运行成功”提示。

测试保留了知识库、测试资料与成功运行历史，方便使用者查看。仅修改并保存草稿，未点击发布，现有发布版本及其 API Key 绑定未改变。此记录补齐之前未完成的浏览器节点创建、上传、检索和真实运行验收；未据此声称手机端、异常路径或新发布 API 已完成本轮浏览器回归。

## 本地 Qwen 生成与失效连接清理（2026-12-09）

用户授权复测 Codex、OpenAI 嵌入与本地 qwen3.5:0.8b。Ollama 模型清单显示 Qwen 具备 completion/vision/thinking/tools，不具备 embedding；embeddinggemma 与 nomic-embed-text-v2-moe 提供 embedding。现有知识库仍使用原来的 embeddinggemma / 768 维，本轮不自动更换向量模型或重建索引。

### 配置与调用

新增服务端 OLLAMA_CHAT_MODELS 许可列表，默认空值，当前本机 .env 配置 qwen3.5:0.8b。只有许可且出现在本地模型清单中的生成模型进入目录。模型服务页显示独立本地模型卡片，工作流模型选择显示“本地 Ollama · qwen3.5:0.8b”；无需创建云连接或填写 API Key，流程节点 model 为原始名称，不设置 connectionId。

原生 OllamaChatGateway 直接请求服务端 OLLAMA_BASE_URL 的 /api/chat，不使用云代理、不附加 Authorization。当前以非流式整段生成返回结果，通过原有事件回调上报完整文本与 Token 用量，不承诺逐 Token 流式展示。think=false 用于当前已验证的 Qwen；不将未验证的其他模型加入许可。校验模型许可、终态、截断、空内容、输出大小和取消，错误只返回安全代码。云连接的 HTTPS 域名限制保持原样。

修改 .env 后重新启动 API / Worker（也可重新运行 pnpm dev），随后刷新模型目录。旧草稿和发布快照不会自动改成 Qwen；需要在草稿中选择本地模型、保存、测试，通过后按需另行发布。

### 实测与清理结果

- 本机原生接口 Qwen 实际返回“连接成功”；项目 workspaceGateway 同样返回“连接成功”，inputTokens=23、outputTokens=2。
- OpenAI Codex 复测 MODEL_QUOTA_EXCEEDED；OpenAI Embeddings / text-embedding-3-small 复测 EMBEDDING_QUOTA_EXCEEDED。逐一检查 KnowledgeBase、当前草稿和当前发布版本引用数均为 0，随后仅删除默认工作空间的这两条 ModelConnection。DeepSeek、智谱及所有本地模型文件保留，历史执行和不可变发布记录未删除。
- `LIVE_KNOWLEDGE_TEST=true LIVE_GENERATION_MODEL=qwen3.5:0.8b pnpm test:knowledge` 通过：真实本地嵌入、Qdrant、多文档语义检索对照、发布、应用 API Key、Worker、Qwen 生成及结果来源；答案包含“三年”保修与引用编号，来源为产品说明.md 第 1–3 行。全程隔离 schema/集合，结束后清理。
- 模型 Provider 测试 7 项通过；本地聊天新增批量消息/无云鉴权、使用量、非法模型、截断、未完成/空输出、安全错误及取消检查。其余契约和类型结果见任务收尾记录。

收尾检查：OpenAPI 契约测试全部通过，全仓类型检查 11 包通过，docs:generate 成功；本轮本地 Qwen 新入口尚未单独做浏览器点击验收。

2026-12-10 收尾核对：本机许可且已安装的生成模型仍包含 qwen3.5:0.8b；默认空间保存的云连接仅有 DeepSeek 和智谱 GLM，两条 OpenAI 连接已移除。此次仅核对目录与记录，未再次生成回答或改变现有工作流。

## ZCode 整理评估与下一版方案（2026-12-10）

列表/详情拆分与文档入库状态、召回测试代码已审阅。补充了[自建知识库最小闭环方案](../knowledge-mvp-design.md)，通过 scripts/generate-development-docs.mjs 合并展示在本期网页。方案按用户澄清修正为在本项目内自建类似火山截图的产品功能，涵盖原始文档、切片详情、知识检索、知识问答和 API 调用；新增能力尚未实现。此前外部知识库接入方向已撤回，不进入实施清单。

本次实际检查：`pnpm typecheck` 11 个包通过（9 个缓存）；`pnpm test:knowledge` 通过，覆盖上传、编码/大小、真实 PostgreSQL/Qdrant、引用、重建失败保留、重建成功、删除、角色/空间隔离、发布 Key → Worker → 检索 → 模型 → 结果。嵌入与生成均为测试响应，不代表本次在线模型或火山验收。没有进行浏览器点击验收。

文档同步检查：`pnpm docs:generate` 成功（16 张表、47 个端点），方案已合并进第六期网页数据；`pnpm test:openapi` 5 项通过。更新了入口、开发指南、API/架构说明，并清理开发网页中“知识库尚未接入”等旧状态表述。未修改接口契约测试或手工编辑生成物。

### 需求方向澄清（2026-12-10）

用户要求开发类似截图的自建知识库，非调用火山托管知识库。已重写方案并同步入口、架构、API 说明、开发指南和开发记录网页，取消外部库绑定、火山适配器及对应凭证设计。第一版目标为自建 TXT/Markdown 上传、原文/切片查看、检索调试、单轮问答及现有发布 API 闭环；LangChain.js 暂非必要依赖，后续按文件处理需求评估。本次为方案修正，未实现新增运行功能。

## 模块学习说明（2026-12-11）

参考学习项目认证 README 的组织方式，在本项目认证、知识库目录新增源码对应的学习说明，包含目录职责、完整调用链、设计原因、接口、占位示例、排查与验证方式。知识库原文及切片分页已按当前代码记录，未将独立问答规划写成已交付功能。开发记录增加“模块学习”入口，内容从模块 README 生成；本次仅改文档与展示入口，未修改业务逻辑。

本次文档检查：`pnpm docs:generate` 成功（16 张表、49 个现有端点）；生成数据完整包含两份模块 README；`pnpm --filter @zhiliu/web typecheck` 与 `git diff --check` 通过。未新增业务接口，未重新执行 README 中列出的在线认证或模型调用示例。

## 知识库独立菜单与登录回跳（2026-12-10）

**起因**：从工作流编辑器知识节点的「管理知识库 ↗」进入知识库，新标签页提示 401「登录令牌无效或已过期」。令牌保存在当前标签页的 sessionStorage，新标签页没有令牌，接口必然返回 401；原页面只显示原始错误，没有登录入口。知识库入口当时还是工作台「构建」分组之外的一个裸链接，页面是一张单页表单。

**改动**（纯前端，接口与数据库未变；文件位置按 2026-12-10 晚目录重组后的路径）：

- 登录回跳：`lib/api.ts` 增加 `isUnauthorized`、`isNotFound`、`safeNext`、`returnPath`、`goToLogin`。未登录或请求返回 401 时跳到 `/?next=<当前路径>`，登录页提示“登录后将返回你刚才打开的页面”，登录成功或已登录时回到原页。`next` 只接受站内 `/w/` 路径，注册不回跳。知识库列表、详情、模型服务和外壳的身份读取都已接入。
- 菜单与外壳：工作台与知识库页面共用 `components/workspace` 的外壳（侧栏、顶栏、移动端抽屉）；「构建」分组依次为模型服务、知识库、应用工作台、开发记录。
- 页面拆分：`/w/{workspaceId}/knowledge` 列表（卡片、创建弹窗，创建成功进入详情）与 `/w/{workspaceId}/knowledge/{knowledgeBaseId}` 详情（文档、召回测试、设置）。原单页表单 `knowledge-settings.tsx` 已删除。
- 节点配置：知识检索节点增加知识库下拉（读取当前空间的知识库列表，可刷新），保留知识库 ID 输入框；「管理知识库」改为同标签页跳转。
- 不存在的知识库：地址里的库不属于当前空间或已被移除时，只显示说明和「返回知识库列表」。2026-12-11 修正：此前文档请求的 404 会再叠加一条错误横幅和一个错误提示。

**实际验证**（2026-12-10 至 12-11，内嵌浏览器）。写操作都在页面内拦截并返回假响应，没有写入数据库：

- 无令牌打开 `/w/workspace_default/knowledge`：跳到 `/?next=…` 并显示回跳提示，登录后回到知识库列表。目录重组后于 12-11 复验通过。
- 已登录且地址带 `next` 时直接回原页；`next=//evil.example/w/x` 被忽略（12-10）。
- 侧栏四项与当前项高亮正确；列表点卡片进入详情；召回测试“星河产品保修多久？”命中 browser-product-1209.md 第 1–8 行，相似度约 0.72（12-10）。
- 创建、上传、重建、删除：进行中按钮禁用并显示“创建中…”“上传中…”“删除中…”，完成后提示“知识库已创建，可以开始上传文档”“文档已接受，正在后台入库”“文档已删除”。创建失败时错误留在弹窗内；重建失败时错误留在页面并提供「重试」；入库失败显示错误代码和中文说明。
- 打开不存在的知识库地址只显示说明和返回入口，没有错误横幅和错误提示（12-11，修正后）。
- 工作台、列表、详情在 390px 宽度下没有横向溢出（12-11）。

**未覆盖**：目录重组后没有重新对照移动端抽屉内容和深色主题截图（12-10 重组前已通过）。删除或重命名知识库、独立问答页不在本次范围。页面的调用链和排查见[知识库页面模块](../../apps/web/src/components/knowledge/README.md)。

## 知识库学习样板

知识库学习页沿用认证样板的章节导航、代码页签和 OpenAPI 下载，展示独立的入库、检索链路。内容使用源码摘录与生成目录。 [知识库学习页](http://localhost:4300/development#knowledge-learning)

知识库学习页与登录页现共用表字段卡片、外键关系卡片和端点卡片。每条端点提供可复制的请求示例、成功响应与常见错误，检索权限说明已按源码修正为工作空间成员可用（含 viewer）。
