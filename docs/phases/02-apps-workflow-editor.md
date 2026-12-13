# 第二期：应用管理与工作流编辑

状态：已实现前端编辑保存闭环，部分异常及响应式场景待人工验收。记录日期：2026-12-06。

## 需求与验收

登录 → 创建工作流应用 → 六类节点编辑与连线 → 参数配置 → 校验 → 保存 → 刷新恢复。
本期不执行流程、不调用真实模型、不发送 HTTP 请求、不发布版本。保留 Passport JWT 认证。

## 架构与目录

- packages/workflow-schema：共享 Zod 协议、初始模板、上游变量和完整性校验。
- apps/api/src/apps：Controller 路由、Service 空间权限与应用事务、DTO 参数校验。
- apps/api/src/workflows：草稿读取、If-Match 并发保存、流程校验。
- WorkspacesService 复用成员查询；owner/admin/editor 可写、viewer 只读、非成员 404。
- 后续前端使用 XYFlow，路由 /w/{workspaceId}/apps/{appId}/workflow。

## 本期新增库表

本期新增 2 张表，没有给一期的表加列。迁移文件是 `packages/database/src/migrations/Applications1796500000001.ts`，只建表、索引和外键，不改动已有数据。本期最初用 Prisma 时的迁移目录名 `20261206000100_apps_workflow` 已不再使用。

| 表 | 用途 |
| --- | --- |
| `App` | 应用资料：名称、描述、归属空间、是否归档 |
| `WorkflowDraft` | 工作流草稿：画布上的节点和连线，每个应用一份 |

五期给 `App` 追加了一列 `publishedReleaseId`，见[第五期记录](05-publications.md)的“已有表的结构变更”。

### `App`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 应用标识，程序生成 UUID | 主键 |
| `workspaceId` | TEXT | 属于哪个空间 | 非空；外键 → `Workspace.id`，删除时 CASCADE |
| `name` | TEXT | 应用名称 | 非空 |
| `description` | TEXT | 应用描述 | 非空；默认空字符串 |
| `type` | TEXT | 应用类型，目前只有 `workflow` | 非空；默认 `workflow` |
| `createdById` | TEXT | 创建者 | 非空；外键 → `User.id`，删除时 RESTRICT |
| `createdAt` | TIMESTAMP(3) | 创建时间 | 非空；默认当前时间 |
| `updatedAt` | TIMESTAMP(3) | 最近更新时间。保存草稿、修改资料时都会刷新，应用列表按它倒序 | 非空；由程序自动更新 |
| `archivedAt` | TIMESTAMP(3) | 归档时间。为 NULL 表示正常使用，有值表示已归档 | 可空 |

另有索引 `App_workspaceId_archivedAt_updatedAt_id_idx`，列为 workspaceId、archivedAt、updatedAt、id，正好覆盖“某空间下按归档状态列出、按更新时间排序分页”这个查询。

### `WorkflowDraft`

| 列 | 类型 | 说明 | 约束 |
| --- | --- | --- | --- |
| `id` | TEXT | 草稿标识 | 主键 |
| `appId` | TEXT | 属于哪个应用 | 非空；唯一索引 `WorkflowDraft_appId_key`，一个应用只有一份草稿；外键 → `App.id`，删除时 CASCADE |
| `schemaVersion` | INTEGER | 流程协议版本，目前为 1 | 非空；默认 1 |
| `definition` | JSONB | 流程定义 `{nodes, edges}` | 非空 |
| `revision` | INTEGER | 修订号，每次保存成功加 1；保存时用它检查有没有别人先改过 | 非空；默认 1 |
| `updatedById` | TEXT | 最后保存的人 | 非空；外键 → `User.id`，删除时 RESTRICT |
| `updatedAt` | TIMESTAMP(3) | 最后保存时间 | 非空；由程序自动更新 |

### 这一期新出现的词

| 词 | 含义 | 在本项目里 |
| --- | --- | --- |
| JSONB | PostgreSQL 的一种列类型，把 JSON 当作结构化数据保存，可以整体读写。它不是关系型的“子表”，列里面的内容数据库不逐字段检查。 | `WorkflowDraft.definition` 保存整张画布 |
| 限制删除（RESTRICT） | 一期讲过 CASCADE：被引用的行删除时，引用它的行跟着删。RESTRICT 相反：只要还有行引用，就不允许删除被引用的行。 | 有应用的用户不能被直接删除 |
| 软删除（归档） | 不真的删行，只写一个时间标记，查询时跳过有标记的行。好处是可以恢复，历史数据不丢。 | `App.archivedAt` |
| 修订号与乐观锁 | 每行记一个每次修改都加 1 的数字。保存时带上“我读到的是第几版”，数据库只在该版本没变时才更新，变了就拒绝。不用锁住整张表，所以叫“乐观”。 | `WorkflowDraft.revision` |
| ETag 与 If-Match | 浏览器缓存里的标准做法，这里借来表达修订号：读草稿时响应头 ETag 返回 `"3"`，保存时请求头 If-Match 原样带回 `"3"`。 | 缺少返回 428，对不上返回 412 |
| 行锁 | 事务里先锁住某一行，其他事务要改这一行就得排队等着。 | 保存草稿前先锁住对应的 `App` 行 |
| 游标分页 | 翻页时不用“第几页”，而是记住“上一页最后一行在哪”，下一页从它之后取。数据在翻页中途有增删时，结果不会重复或漏掉。 | 应用列表的 `cursor` 参数 |

### 实现细节：一次“保存草稿”怎样防止互相覆盖

两个人（或两个标签页）同时编辑同一份草稿时，后保存的不应该悄悄盖掉先保存的。`WorkflowsService.save` 的顺序是：

| 步骤 | 做什么 | 涉及的表 |
| --- | --- | --- |
| 1 | 检查登录用户是这个空间的成员，且角色可写；不是成员返回 404，只读成员返回 403 | `WorkspaceMember` |
| 2 | 检查请求头 If-Match：没带返回 428，格式不对返回 412 | 无 |
| 3 | 开启事务，更新对应 `App` 行的 `updatedAt`。这一步会锁住该行，同时确认应用没被归档；已归档则回滚并返回 409 | `App` |
| 4 | 执行“revision 等于 If-Match 里的数字时才更新”的更新语句，同时把 revision 加 1 | `WorkflowDraft` |
| 5 | 如果第 4 步一行都没更新，说明别人已经先保存过：回滚并返回 412，本次内容不落库 | `WorkflowDraft` |
| 6 | 读回最新草稿返回，响应头 ETag 是新的修订号 | `WorkflowDraft` |

两个标签页都读到 `"3"`：先保存的把 revision 变成 4；后保存的带着 `"3"` 来，第 4 步找不到 revision 为 3 的行，于是得到 412，由页面提示“保留本地编辑”还是“加载远端版本”。

创建应用（`AppsService.create`）也是同样思路：在同一个事务里先写 `App`，再写一份带默认节点（开始、大模型、结束）的 `WorkflowDraft`，任何一步失败则两步都不生效。

归档只是写入 `App.archivedAt`：草稿和运行记录都还在，恢复时把它改回 NULL。归档期间保存、运行、发布都会被第 3 步那样的检查拦下。

## 协议

schemaVersion=1。definition 仅含 nodes 和 edges，不保存画布组件内部状态。
节点共同字段：id、label、position、kind、config。
六种 kind：start / llm / http / condition / knowledge / end。
输入定义位于 start.config.inputs，输出映射位于 end.config.outputs。
结构化变量：{ nodeId, field }；文本模板：{{start.query}}。
完整默认 JSON 见本页下方生成示例；实际来源为 initialDefinition()。

协议错误（类型、重复 ID、未知节点）返回 400；未配置完整的合法草稿允许保存。
完整性校验覆盖端点数量、环、路径可达性、连线端点和端口、重复连线、自连、分支出口、必需配置、变量依赖和类型。
模型和知识库实际资源仅标记 RESOURCE_UNVERIFIED，不声明已验证。

## API

统一前缀 W=/api/v1/workspaces/{workspaceId}，Bearer JWT。

| 方法   | 路径                             | 请求与响应                                                                                    |
| ------ | -------------------------------- | --------------------------------------------------------------------------------------------- |
| GET    | W/apps                           | search、archived=true/false、limit=1..100、cursor；{data,page:{hasMore,nextCursor},requestId} |
| POST   | W/apps                           | {name,description?,type:"workflow"}；201，创建应用和初始草稿同事务                            |
| GET    | W/apps/{appId}                   | 200 应用详情                                                                                  |
| PATCH  | W/apps/{appId}                   | {name?,description?}；200 更新资料                                                            |
| DELETE | W/apps/{appId}                   | 204 归档                                                                                      |
| POST   | W/apps/{appId}/restore           | 200 恢复                                                                                      |
| GET    | W/apps/{appId}/workflow/draft    | 200 {definition,schemaVersion,revision,updatedAt} 和 ETag                                     |
| PUT    | W/apps/{appId}/workflow/draft    | {schemaVersion:1,definition}，If-Match: "1"；200 新草稿和新 ETag                              |
| POST   | W/apps/{appId}/workflow/validate | 完整 definition；200 {valid,issues}                                                           |

普通响应包在 data 中，同时包含 requestId。错误沿用统一 error 格式。
错误：401 身份无效、403 成员只读、404 非成员或路径归属不匹配、409 已归档、428 缺少 If-Match、412 修订冲突、400 参数或协议错误。
Apifox：先登录取 data.accessToken，配置 Bearer；创建应用后读取草稿，将响应 ETag 原样填入 PUT 的 If-Match 请求头。
保存先锁定并确认应用未归档，再以旧 revision 条件原子递增；冲突事务回滚，不覆盖定义。

## 前端状态

自动保存 1 秒防抖，最多一个请求在途，排队保存最新快照；手动保存与 Cmd/Ctrl+S。
撤销重做保留 50 次操作。Start/End 不可删除。
失败保留本地数据；401 停止保存；412 暂停并提供下载本地 JSON、确认加载远端版本。
离开未保存页面需提示。已实现；401 可在当前编辑页重新登录，保留本地编辑后继续保存。

## 开发过程与验证

- 已实现共享协议、两张表及增量迁移、Apps/Workflows 模块和 9 个接口。
- 已接入 @xyflow/react 12.10.0 画布、六类节点配置、上游变量、连线删除、节点定位、只读模式、撤销重做和保存。
- pnpm db:check：通过。
- API 和协议包 typecheck：通过。
- pnpm exec tsx --test packages/workflow-schema/src/index.test.ts：5 项通过。
- pnpm db:migrate：失败，本机 127.0.0.1:55432 数据库不可达，迁移尚未应用。
- API 集成检查脚本 tests/integration/workflows.ts 已编写；数据库不可达，尚未通过。
- 测试使用随机临时 API 端口；本次遗留临时进程已关闭，未干预用户 4300/4301 服务。
- 后续同日验证：迁移已应用；API 创建、分页、改名、归档恢复、空间隔离、viewer 只读、并发保存 200/412 均通过。浏览器已验证管理员创建示例、编辑模型标识、保存、刷新恢复。窄屏、键盘全链路、断网、401、412 浏览器交互仍需人工验收。

## 后续验证命令

用户启动数据库后执行 pnpm db:migrate，再执行 pnpm test:workflows。
该测试只删除带随机测试邮箱创建的用户与测试空间，不重置数据库、不重启服务。

## 默认流程完整 JSON

```json
{
  "nodes": [
    {
      "id": "start",
      "label": "开始",
      "position": {
        "x": 80,
        "y": 180
      },
      "kind": "start",
      "config": {
        "inputs": [
          {
            "name": "query",
            "type": "text",
            "required": true
          }
        ]
      }
    },
    {
      "id": "llm",
      "label": "大模型",
      "position": {
        "x": 420,
        "y": 180
      },
      "kind": "llm",
      "config": {
        "model": "",
        "systemPrompt": "",
        "userPrompt": "{{start.query}}",
        "temperature": 0.7
      }
    },
    {
      "id": "end",
      "label": "结束",
      "position": {
        "x": 760,
        "y": 180
      },
      "kind": "end",
      "config": {
        "outputs": [
          {
            "name": "answer",
            "type": "text",
            "ref": {
              "nodeId": "llm",
              "field": "content"
            }
          }
        ]
      }
    }
  ],
  "edges": [
    {
      "id": "e1",
      "source": "start",
      "target": "llm",
      "sourceHandle": "out",
      "targetHandle": "in"
    },
    {
      "id": "e2",
      "source": "llm",
      "target": "end",
      "sourceHandle": "out",
      "targetHandle": "in"
    }
  ]
}
```

## 前端实现补充（2026-12-06）

- 工作台组件：apps/web/src/components/workbench/index.tsx（2026-12-10 拆分后的入口）；支持空间选择、搜索、分页、创建弹窗、修改资料、归档恢复。
- 编辑器：apps/web/src/components/workflow/index.tsx；独立动态路由，服务端数据校验所属空间和角色。
- 配置面板：workflow/inspector/panel.tsx；六类节点独立表单，结构化引用选择器只展示上游声明的输出。
- workflow/draft/state.ts：50 次快照历史；串行保存队列仅保留最新排队快照；失败暂停，重试保留本地编辑。
- 位置和连线使用协议转换，XYFlow 内部测量/选中状态不存入接口。
- Cmd/Ctrl+S 保存；Cmd/Ctrl+Z 撤销；Cmd/Ctrl+Shift+Z 重做；字段内保留浏览器原生文本撤销。
- 401：暂停自动保存，在编辑器内重新登录，继续保存时仍使用旧 ETag 检查并发。
- 412：保留本地编辑，下载 JSON；确认后才能用远端替换。没有强制覆盖按钮。
- 本期没有执行、发布按钮，不产生模拟输出。
- 浏览器保留“第二期验收示例”应用；模型标识 example-model 是配置示例，不代表真实资源。

### 本次验证记录

`pnpm db:migrate`：成功应用新增迁移；`pnpm test:workflows`：通过。
`pnpm exec tsx --test apps/web/src/components/workflow/draft/state.test.ts`：3 项通过（历史上限、保存串行与最新快照、失败恢复）。
历史上数据库不可达记录保留，仅描述第一次尝试；当前数据库已可用。
启动方式继续使用原本指引，无需重新初始化账号或重新 seed。

最终检查：`pnpm typecheck` 八个包通过；`pnpm test:jwt` 两项通过；`pnpm test:api` 登录、注册、JWT、注销撤销、空间隔离回归通过。独立二期网页为 `/development/phase-2`。

## TypeORM 迁移补充（2026-12-06）

数据库访问层已从 Prisma 改为 TypeORM，实际数据库仍为 PostgreSQL。实体来源为 packages/database/src/entities.ts，迁移为 packages/database/src/migrations；NestJS 使用 TypeOrmModule 管理连接，Worker 独立管理连接。现有数据和主键保持不变；新记录使用 UUID 字符串，不要求重建数据库或重新初始化管理员。

更新后执行 `pnpm install --frozen-lockfile`、`pnpm infra:up`、`pnpm db:check`、`pnpm db:migrate`，然后 `pnpm dev`。不需要生成 Prisma Client；旧 `pnpm db:generate` 保留为 db:check 的兼容别名，仅检查连接及元数据。初次安装仍需 `pnpm db:seed`，重复执行保留账号密码及角色。旧库的 \_prisma_migrations 只作历史记录，TypeORM 使用 typeorm_migrations。

`synchronize: false`、`migrationsRun: false`：应用启动不自动改表。基线迁移对完整旧表只登记迁移状态，空库按原 SQL 创建；部分存在的表会中止。迁移前备份，后续新增字段必须提交显式 TypeORM 迁移。此前 Prisma 构建/初始化验收说明属于历史版本，不再是当前启动要求。

## 分组提交与本次验收（2026-12-06，TypeORM 版本）

- `4d57d3b`：TypeORM 数据层、实体迁移、认证/Worker 适配与共享协议。
- `4b78843`：二期应用管理、草稿 API、编辑器、保存与校验。
- `9270e5f`：启动指引、工程约定和开发记录。
- 当前仅本地提交，未推送远端。

本次重新执行并通过：全仓 typecheck（8 包）、协议单测（5）、保存队列/历史单测（3）、JWT 单测（2）、登录注册与撤销回归、二期 API 集成检查、启动脚本测试（3）。`pnpm db:check` 成功；只读核对七张实体表及全部映射列存在。没有重置数据库，没有启停用户服务。

浏览器使用单独的“二期异常验收 1206”应用：

| 场景                                                 | 实际结果                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 390×844 窄屏                                         | 页面宽度与 scrollWidth 均为 390，无横向溢出；仅验收该尺寸                                  |
| Cmd+S                                                | 模型标识修改后保存，页面显示已保存                                                         |
| 修订冲突                                             | 在专用验收草稿制造远端修订变化；本地保存返回 412，页面显示版本冲突、禁用保存并保留本地标识 |
| 离开未保存页                                         | 出现确认框；取消后本地标识仍在                                                             |
| 下载本地流程                                         | 已点击下载；是否生成文件以下载目录核验结果为准                                             |
| 加载远端确认                                         | 确认框已出现；确认时浏览器控制超时，恢复结果未验收                                         |
| 断网后重试、401 后登录恢复、两个真实编辑器冲突全流程 | 尚未浏览器验收；已有 API/队列测试不能替代页面验收                                          |

三期建议见 [真实工作流执行方案草案](03-workflow-execution-plan.md)。三期尚未实施，不会调用真实模型。

### Apifox 创建应用参数

`POST /api/v1/workspaces/{workspaceId}/apps` 携带 `Authorization: Bearer <accessToken>`，Body 选择 JSON：

```json
{
  "name": "测试",
  "description": "xxxx",
  "type": "workflow"
}
```

name 必填，去首尾空白后为 1–60 字符；description 可省略（默认空字符串），最多 500 字符；type 必填，目前仅接受 workflow，不允许额外字段。省略 type 即使名称和描述长度正确也返回 400 INVALID_INPUT；并不是名称过长。需在目标工作空间具有 owner/admin/editor 权限。成功返回 201，并创建初始工作流草稿。

## 二期剩余验收完成（2026-12-07）

本次使用独立测试账号和应用，不修改现有用户会话、不启停 4300/4301 服务。

| 场景 | 结果与证据 |
|---|---|
| 登录失效 | 只使验收账号会话过期；保存后显示“需要重新登录”，本地模型标识 retained；原页重新登录后保存成功，刷新恢复 preserved-after-401 |
| 两个真实编辑标签页 | 两页读取同一草稿；第一页保存 first-window-server；第二页保存 second-window-local 后出现版本冲突，未覆盖远端 |
| 下载保全 | Downloads 中的 JSON 实际解析通过，模型标识为 second-window-local |
| 取消加载远端 | 页面确认弹窗选择“保留本地编辑”，仍为 confirm-reload-local |
| 确认加载远端 | 点击“确认加载远端”，状态恢复已保存，模型标识为 first-window-server |
| 保存传输断开及重试 | 临时回环代理主动断开 PUT draft 的 socket；页面显示保存失败且保留输入。失败后继续编辑为 latest-edit-after-network-failure；恢复连接、重试、刷新后内容一致 |

网络测试只模拟草稿请求的真实传输中断，不等同于关闭系统网络或跨设备离线恢复。跨设备离线恢复本期不支持。

本次改进：加载远端由浏览器 confirm 改为页面确认弹窗；默认焦点为“保留本地编辑”；远端加载期间禁用编辑，避免在加载期间覆盖新输入。原生离开提示保留。

临时代理 tests/manual/transport-proxy.mjs 仅监听 127.0.0.1 随机端口，转发到已运行的 4300；不记录请求体、令牌或凭据。命令 fail / recover / quit 分别断开草稿保存传输、恢复、退出；支持开发 HMR 的升级连接。验收后已退出代理。

二期此前列出的核心异常链路已完成验收，可进入三期设计与模型配置。第三期尚未执行真实模型调用；其供应商、服务地址和凭据由后续配置确定。

收尾验证：pnpm typecheck（8 包）、test:workflows、test:api、test:jwt（2）、test:workflow-schema（5）、编辑器 state.test.ts（3）全部通过。未调用真实模型。


## 本阶段 API 与 Apifox 导入（2026-12-07）

本期新增接口见 [分期清单](../api/phase-02.md)。仅导入本期增量：`http://localhost:4300/openapi/phase-02.json`。全量文件为 `/openapi/all.json`，已按阶段分组。操作说明见 `/api-guide`，开发记录的 API 页可筛选阶段。所有文件由 `pnpm docs:generate` 生成，不包含真实凭据。
