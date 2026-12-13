# 知识库页面模块：从列表到一次检索

更新：2026-12-11。本文按当前源码介绍前端页面如何把知识库接口串起来；切片、向量化和检索计算在服务端，见 `apps/api/src/knowledge/README.md`。

## 这个模块负责什么

页面做三件事：列出并创建知识库；管理文档（上传、查看入库状态、重建、删除、查看原文和切片）；用一个问题测试检索。页面收到的 202 只表示任务已接受，入库由 Worker 在后台完成。独立问答页、删除或重命名知识库尚未实现，不在本文当作现有功能。

## 先分清几个概念

| 概念 | 在页面里的含义 |
| --- | --- |
| 知识库 | 一组资料及其嵌入配置（来源、模型、维度），配置创建后不可修改 |
| 文档 | 上传的一份 TXT/Markdown，原文保存在服务端 |
| 切片 | 文档切出的正文块，带起止行号；只有有效代次的切片可被检索 |
| 嵌入来源 | `ollama` 为服务端本地模型，`openai` 为模型服务里的云端连接 |
| 入库状态 | 排队中、入库中、可检索、入库失败、已删除 |
| 保留旧索引 | 重建失败时上一代的有效切片继续可检索 |
| 召回测试 | 只做向量检索并展示命中，不生成回答 |

## 目录与阅读顺序

```text
apps/web/src/app/w/[workspaceId]/knowledge/page.tsx                     列表路由，读取 workspaceId
apps/web/src/app/w/[workspaceId]/knowledge/[knowledgeBaseId]/page.tsx   详情路由
apps/web/src/components/knowledge/
├── knowledge-loading.tsx           身份读取期间的全屏加载与失败提示
├── shared.ts                       类型、状态名称、错误代码的中文说明
├── list/
│   ├── knowledge-list.tsx          列表页
│   ├── create-knowledge-dialog.tsx 创建弹窗
│   └── use-knowledge-list.ts       读取列表、空间角色和模型连接，提交创建
└── detail/
    ├── knowledge-detail.tsx        组装三个标签页和删除确认
    ├── use-knowledge-detail.ts     读取库信息，统一处理文档操作和检索
    ├── documents/
    │   ├── documents-tab.tsx       文档列表和上传表单
    │   ├── document-reader.tsx     原文查看与切片分页
    │   └── use-document-status.ts  读取文档列表并轮询入库状态
    ├── search-tab.tsx              召回测试
    └── settings-tab.tsx            只读设置
```

页面依赖三处公共代码：`components/workspace` 提供外壳（侧栏、顶栏、移动端抽屉）和身份读取；`lib/api.ts` 负责请求、401/404 判断和登录回跳；`components/workflow/inspector/node-fields/knowledge-fields.tsx` 让知识检索节点选择知识库。

建议先读 `shared.ts` 了解数据形状，再依次看 `use-knowledge-list.ts`、`use-knowledge-detail.ts`、`use-document-status.ts`，最后看各个标签页组件。组件只负责展示，请求和状态都在 `use-*.ts`。

## 调用链

### 进入页面

```text
路由读出 workspaceId
→ useShellData 并行请求 auth/me 与 workspaces
→ 成功：渲染外壳和页面内容
→ 401：goToLogin 跳到 /?next=当前路径，登录后回到这里
→ 其他失败：显示错误和“返回工作台 / 登录”
```

身份读取完成前整页显示“正在打开知识库…”。令牌保存在当前标签页的 sessionStorage，所以新标签页里没有登录态；站内入口都使用同标签页跳转。

### 列表与创建

`useKnowledgeList.load()` 并行请求三个接口，全部成功后才渲染卡片：

```text
GET knowledge-bases                知识库卡片
GET model-connections              云端嵌入连接（只保留已启用的，供创建弹窗选择）
GET workspaces/{workspaceId}       当前用户在空间里的角色
```

owner/admin/editor 可以创建和管理，viewer 只读。创建时提交 `{name, provider, connectionId, model, dimensions}`：本地来源的 `connectionId` 为 `null`；切换嵌入来源会把默认模型和维度换成 `embeddinggemma/768` 或 `text-embedding-3-small/1536`，需要确认与真实模型的输出一致。创建成功后提示并进入详情页；失败原因留在弹窗里。

### 详情页如何找到当前知识库

当前没有单个知识库的详情接口。`loadBase()` 请求知识库列表和空间角色，再在列表里按地址中的 ID 查找：找不到或文档请求返回 404 时，页面显示“知识库不存在”和返回列表的入口，不显示错误横幅。

### 上传与入库状态

```text
选择文件 → POST documents（multipart 字段 file）
→ 202 只表示已接受 → 清空文件框并刷新文档列表
→ 有文档处于排队中或入库中时，每 3 秒重新读取列表
→ 状态从排队/入库变为可检索或入库失败时给出提示，轮询停止
```

`useDocumentStatus` 用递增的请求序号丢弃过期响应，避免旧结果覆盖新结果。列表里的错误代码经 `shared.ts` 的 `errorHint` 转成中文说明，只显示服务端的安全错误代码。

### 重建、删除和检索：统一的 act()

`use-knowledge-detail.ts` 的 `act(label, task, success)` 是文档操作和检索共用的入口：

1. 已有操作在进行时直接返回，防止重复提交。
2. 设置进行中的按钮文案并禁用相关按钮，同时显示“正在处理…”提示。
3. 成功后把提示换成传入的成功文案；失败时把错误留在页面顶部并提供“重试”。
4. 遇到 401 跳转登录。

删除先弹出确认框，确认后才发送 DELETE。排队中或入库中的文档不能重建。

### 原文与切片

“查看原文”读取 `documents/{documentId}/source`。“查看切片”读取 `documents/{documentId}/chunks?limit=20&cursor=…`，页面用游标栈记录翻页路径，“上一页”回到栈里上一个游标。切片读取以有效代次作为重新读取的条件：重建导致代次变化时，从第一页重新读取。

### 召回测试

提交 `{query, topK}` 到 `search`，`topK` 可选 1、3、5、10。结果按相似度显示文档名、起止行号和正文。检索会调用知识库配置的嵌入模型，嵌入服务不可用时请求失败；没有命中不代表服务错误。

### 在工作流中使用

知识检索节点的 `knowledge-fields.tsx` 通过 `useKnowledgeCatalog` 请求当前空间的知识库列表，下拉选择后写入 `config.knowledgeBaseId`。列表加载失败时可以点“刷新知识库列表”，也可以直接手填 ID。

## 设计原因

- **请求放进 `use-*.ts`**：文档、召回测试和设置三个标签页共享同一份文档状态、忙碌状态和操作锁，放在业务 hook 里由页面统一持有，组件只调用有业务含义的操作。
- **统一用 `act()`**：项目要求异步按钮立即显示进行中状态、防止重复提交、完成后明确提示，并且错误要留在相关区域。一个入口比每个按钮各写一遍更不容易漏。
- **401 跳转登录而不是显示错误**：令牌失效时留在原页面没有意义。跳转时带上当前路径，登录后自动回来；`safeNext` 只接受站内 `/w/` 路径，防止跳到外部地址。
- **库不存在不显示错误横幅**：404 不是重试能解决的问题，说明原因并提供返回入口即可。
- **上传成功不等于可检索**：202 之后文档还在排队，页面靠轮询展示真实进度。

## 页面使用的接口

公共前缀为 `/api/v1/workspaces/{workspaceId}/knowledge-bases`，均需登录 JWT。ID 请替换为真实值。

| 方法 | 相对路径 | 页面里的用途 | 成功状态 |
| --- | --- | --- | --- |
| GET | / | 列表卡片、详情页定位当前库、节点下拉 | 200 |
| POST | / | 创建弹窗 | 201 |
| GET | /{knowledgeBaseId}/documents | 文档列表与入库状态轮询 | 200 |
| POST | /{knowledgeBaseId}/documents | 上传，multipart 字段 `file` | 202 |
| GET | /{knowledgeBaseId}/documents/{documentId}/source | 查看原文 | 200 |
| GET | /{knowledgeBaseId}/documents/{documentId}/chunks | 查看切片，`limit` 默认 20 | 200 |
| POST | /{knowledgeBaseId}/documents/{documentId}/retry | 重建 / 重试 | 202 |
| DELETE | /{knowledgeBaseId}/documents/{documentId} | 删除文档 | 200 |
| POST | /{knowledgeBaseId}/search | 召回测试 | 200 |

此外页面还读取 `auth/me`、`workspaces`、`workspaces/{workspaceId}` 和 `workspaces/{workspaceId}/model-connections`。

## 自己动手观察

1. 登录后点侧栏「知识库」，进入列表。
2. 点“创建知识库”，选嵌入来源，核对模型和维度；创建成功会直接进入详情页。
3. 上传一份可公开的 UTF-8 TXT/Markdown，观察状态从排队中到可检索。
4. 点“查看原文”和“查看切片”，对比行号；再在“召回测试”里问资料中确实有答案的问题。
5. 在工作流的知识检索节点里用下拉选中这个知识库。
6. 复制详情页地址，在未登录的新标签页打开：会跳到登录页，登录后回到该详情页。

创建请求的形状（`TOKEN` 是登录返回的 accessToken，不是应用 Key）：

```bash
TOKEN='替换为登录返回的accessToken'
WORKSPACE_ID='替换为空间ID'
curl -i -X POST "http://127.0.0.1:4301/api/v1/workspaces/$WORKSPACE_ID/knowledge-bases" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"产品资料","provider":"ollama","connectionId":null,"model":"embeddinggemma","dimensions":768}'
```

模型名和维度必须与本机实际下载的嵌入模型一致，不要照搬示例值。

## 排查

| 现象 | 优先检查 |
| --- | --- |
| 打开页面就回到登录页 | 当前标签页没有令牌，常见于新标签页打开；登录后会回到原页面。反复出现时检查令牌是否已注销或过期 |
| 停在“正在打开知识库…”或显示错误 | `auth/me`、`workspaces` 是否成功，API 是否启动 |
| 显示“知识库不存在” | 地址里的库不属于当前空间或已被移除，回列表重新进入 |
| “创建知识库”不可用 | 当前空间角色是否为 viewer |
| “上传文档”不可用 | 是否选择了文件、是否有只读权限、是否有其他操作正在进行 |
| 一直排队中 | Worker 是否运行 |
| 入库失败 | 文档旁的错误代码和说明，例如 OLLAMA_UNAVAILABLE 表示本地嵌入服务未启动 |
| 召回测试失败或没有命中 | 嵌入服务是否可用、问题是否与资料相关；有文档处于可检索状态才有结果 |
| 节点下拉里没有某个库 | 是否属于当前空间；点“刷新知识库列表”，或手填知识库 ID |
| 切片读取提示索引变化 | 重建期间代次改变，点“重新读取”从第一页重读 |

## 验证方式

- 从仓库根目录运行 `pnpm typecheck`，或在 `apps/web` 下运行 `pnpm typecheck`。
- 按上一节的步骤在页面走一遍：列表、创建、上传、状态变化、原文和切片、召回测试、删除确认、不存在的库地址、未登录打开后的回跳。
- 验证按钮的进行中和成功/失败提示时，可以在浏览器里拦截 `fetch` 并返回假响应，避免写入真实数据。
- 已执行的页面验收记录见 `docs/phases/06-knowledge.md` 的“知识库独立菜单与登录回跳（2026-12-10）”一节，未覆盖的范围也在那里列出。
