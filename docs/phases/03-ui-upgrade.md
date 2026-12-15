# 前端 UI 升级：Tailwind CSS 与 shadcn/ui

日期：2026-12-07。状态：已实现并完成下列检查，未覆盖场景单独列出。

## 需求与边界

采用 Dify 式浅色工作台，统一登录注册、应用工作台、流程编辑与运行、开发记录及 Apifox 指引。保留织流 AI 品牌。模型供应商管理、知识检索和发布能力另期实现；本轮没有新增业务 API 或数据库表。

## 架构与组件

组件在 apps/web/src/components/ui 内维护，使用 shadcn/ui New York 的 Radix 组件源码；不是复制整个后台模板。Tailwind CSS v4 提供布局、语义主题和状态样式，CSS 保留画布与复杂页面布局。颜色、字体、边框和圆角统一定义于 globals.css。组件 source 与依赖版本由仓库及 pnpm-lock.yaml 锁定。

按钮、表单、卡片、弹窗、确认框、标签页、抽屉、下拉菜单和表格使用统一组件。复杂节点参数保留原生 Select 的事件及值语义，使用统一 NativeSelect 外观。全局 CSS 不再对所有 button、aside、header 强制业务布局。

## 页面行为

- 登录注册：统一双栏品牌区、字段与错误；增加密码显隐；窄屏使用单列表单。
- 工作台：固定侧栏、空间选择、搜索和归档筛选、卡片操作菜单；创建与修改使用 Dialog，归档使用 AlertDialog。小屏导航使用 Sheet，保留退出入口。
- 编辑器：节点库、画布、配置三栏；右侧节点配置与测试运行使用 Tabs，桌面切换标签不卸载 RunPanel。小屏通过 Sheet 展示节点与配置，关闭客户端面板不取消服务端任务，历史可重新查询。
- 保存、JWT 失效恢复、冲突下载、确认加载远端沿用原业务逻辑。编辑器内部离开确认改用 AlertDialog，关闭浏览器时仍使用原生 beforeunload 提示。
- 开发记录保留锚点、阶段筛选和源码生成；新增本记录入口，Apifox 文件路径保持不变。

## 接口与数据库

本轮 API 增量为 0、数据库增量为 0，沿用一期 8、二期 9、三期 6 个端点。模型凭据不进入前端组件、流程 JSON 或文档。

本期没有新增库表，也没有给已有表加列；前端改造只调用已有的接口。

## 实施与验证

顺序：组件及样式基础 → 登录与工作台 → 编辑器与调试 → 开发文档 → 构建与浏览器回归。

### 实际执行结果（2026-12-07）

- pnpm typecheck：9 个包通过。
- pnpm test:jwt：2 项通过；pnpm test:registration 通过账号/空间事务、自动登录、隔离、重复注册、注销与重登录；pnpm test:workflows 通过 CAS 并发、viewer、空间隔离、分页、归档恢复和校验。后者自行启动临时随机端口并关闭，不启停用户服务。
- pnpm exec tsx --test apps/web/src/components/workflow/draft/state.test.ts packages/workflow-schema/src/index.test.ts：8 项通过，覆盖撤销重做、在途保存排队、失败暂停与协议校验。
- 复制前端及共享依赖到临时目录，执行 next build --webpack：生产编译、类型检查和 8 个页面生成通过；未占用现有服务 .next。
- 浏览器完成测试账号登录、注册页切换、密码显隐、创建应用、模型配置与保存、刷新读取草稿、运行历史恢复、标签切换保留运行状态、归档确认及恢复、API 按阶段筛选。
- UI 改造后真实 DeepSeek 运行 8494a453（前缀），草稿 r2，开始/大模型/结束均成功；输出“模型调用成功。”，供应商上报 inputTokens=20、outputTokens=4。刷新后仍可选取相同历史结果。
- 小屏验证节点库 Sheet、添加并删除 HTTP 节点、切换配置面板、Esc 关闭、工作台导航和退出登录；实测 390 CSS 像素工作台无横向溢出。桌面与中等窗口布局已检查；浏览器缩放影响 viewport override，记录以实际 DOM 尺寸为准。
- 已检查六类节点的配置入口：Start 输入、LLM 模型与提示词、HTTP 参数、Condition 比较、Knowledge 标识与 Top K、End 输出映射；条件与知识节点参数编辑后可删除，草稿可继续保存。复杂变量类型组合未逐一穷举。
- Dialog 的 Esc 关闭与焦点恢复到“创建应用”按钮已验证；修复 JSONB 字段顺序造成变量引用下拉选中项丢失的问题（保留引用语义）。
- 截图保存在 docs/screenshots/ui-upgrade，包含登录注册、桌面工作台、手机工作台、编辑器、运行和 API 目录。

### 未覆盖场景

本轮未重新完成双窗口 412、断网、401 重新登录、只读角色的浏览器回归，也未完成新账号实际注册提交与画布拖拽连线的完整键盘验收；其历史验收不能替代本轮结果。真实模型取消/超时和运行中重启仍未做供应商级浏览器验收。


## 新增浅色 / 深色 / 跟随系统（2026-12-07）

已接入 next-themes，默认跟随操作系统。登录、文档和独立阶段页在品牌右侧切换，工作台与编辑器顶部也提供入口，手机端无需展开侧栏。选择保存在本浏览器 localStorage 的 zhiliu-theme，刷新、导航和重新登录后保留；这是设备偏好，不写数据库、不跟随账号。禁止 localStorage 时仍可在当前页面切换，但不承诺刷新记忆。

根布局使用客户端 ThemeProvider，主题 class 写在 html。HTML 层 suppressHydrationWarning 仅用于初始主题属性；切换按钮等待挂载后读取主题，服务端与首次客户端占位一致。next-themes 在首次绘制前应用已保存偏好，减少主题闪烁；不屏蔽其他组件的水合警告。

shadcn 与业务 CSS 共用语义颜色变量，深色覆盖面板、表单、菜单、弹窗、代码、状态及节点分类。浅色保留原色作为 fallback。XYFlow colorMode 使用 resolvedTheme，同步画布、控件和连线标签；切换主题不修改草稿或触发保存。

浏览器已验证：三种菜单选中状态、浅深双向切换、深色刷新保留、登录→工作台→编辑器→开发文档跨页继承、手机顶部入口、深色弹窗和表单。跟随系统时，实际 html class 与 prefers-color-scheme 一致；未修改系统设置验证系统主题动态变化。切换编辑器主题后草稿仍显示“已保存”，浏览器未捕获水合或其他错误。此轮未新增模型调用。

新增截图：editor-dark.jpg、workbench-dark.jpg、workbench-dark-mobile.jpg。pnpm typecheck 的 9 个包通过；隔离目录 next build --webpack 的生产编译、类型检查和 8 个静态页面生成通过，未触碰用户服务的 .next。接口和数据库增量仍为 0。

## 统一操作消息（2026-12-07）

新增 Sonner 全局消息，位置为顶部居中，随浅色/深色主题切换，可手动关闭。登录、注册、退出、应用创建/编辑/归档/恢复、手动刷新与加载更多、工作流手动保存/校验/远端加载/下载、撤销重做与节点增删、运行创建/取消/重连及文档复制均提供反馈。失败保留页内错误，同时显示消息；校验问题使用警告并保留问题清单。创建应用使用客户端导航以保留成功提示。

手动保存显示进行中，服务端完成最新草稿保存后才显示成功；自动保存成功仅更新状态，失败仍提示。运行创建仅代表任务入队，执行结束通过事件结果另行显示成功、失败或取消。后台刷新不弹成功消息。打开弹窗、切换标签和输入字段等即时界面操作不额外弹消息。

本轮验证：前端 typecheck 通过；保存队列与撤销历史测试 3/3 通过；docs:generate 成功。浏览器连接连续两次超时，本机 4300 端口未运行，尚未完成本轮浏览器视觉验收。

## 前端目录索引

以下路径以 `apps/web/src/` 为起点。找页面入口先看 `app/`，再到 `components/` 中对应的业务目录找界面和逻辑。请求、分页、轮询等逻辑通常放在同一功能下的 `use-*.ts`。

```text
apps/web/src/
├── app/                       页面路由、根布局、开发记录
├── components/                业务界面、相关 Hook 和共享 UI
├── generated/                 从源码和阶段文档生成的开发记录数据
└── lib/                       API 请求、应用类型和样式工具
```

## 工作流编辑器

页面入口在 `app/w/[workspaceId]/apps/[appId]/workflow/page.tsx`。

```text
components/workflow/
├── index.tsx                          组装画布、工具栏、节点配置和测试运行面板
├── editor.css                         编辑器样式
├── canvas/                            节点渲染、拖动连线、节点库
├── controls/                          工具栏、确认弹窗、保存失败与冲突提示
├── store/                             编辑器实例、选择器与业务操作
├── draft/
│   ├── session.ts                      草稿保存与版本冲突恢复
│   ├── use-editor-shortcuts.ts         保存、撤销和重做快捷键
│   ├── state.ts                        保存队列与撤销重做历史
│   └── state.test.ts                   保存队列和编辑历史测试
├── execution/
│   ├── run-panel.tsx                   测试运行面板入口
│   ├── use-workflow-runs.ts            创建运行、读取历史和订阅事件
│   ├── workflow-run-form.tsx          测试输入表单
│   ├── workflow-run-result.tsx        输出和执行状态
│   └── run-types.ts                   运行记录与事件类型
└── inspector/
    ├── editor-inspector.tsx            节点配置和测试运行的侧栏切换
    ├── panel.tsx                       按节点类型显示配置表单
    └── node-fields/                   六类节点的字段组件与模型、知识库目录 Hook
```

## 工作台与知识库

工作台从 `app/page.tsx` 进入。知识库列表和详情页入口在 `app/w/[workspaceId]/knowledge/`，是侧栏「构建」分组里的独立菜单（2026-12-10）；两处共用 `components/workspace` 的外壳，分组依次为模型服务、知识库、应用工作台和开发记录。

```text
components/
├── workbench/
│   ├── index.tsx                           组装应用工作台
│   ├── list/                               应用卡片、搜索、归档筛选和游标分页
│   └── management/                         创建和编辑弹窗，归档与恢复操作
└── knowledge/
    ├── list/                               知识库列表和创建弹窗
    └── detail/
        ├── knowledge-detail.tsx            组装文档、检索和设置三个标签页
        ├── use-knowledge-detail.ts         请求知识库详情、管理文档和提交检索
        ├── documents/
        │   ├── documents-tab.tsx            文档列表、上传和入库状态展示
        │   ├── document-reader.tsx          原文查看与切片分页
        │   └── use-document-status.ts       轮询文档入库状态
        ├── search-tab.tsx                   检索表单和命中结果
        └── settings-tab.tsx                 知识库配置
```

## 模型连接、发布与成员运行

模型服务从工作空间下的 `models/` 路由进入。应用下的 `publish/` 是发布与 API 管理页，`use/` 是成员使用页。

```text
components/
├── model-settings/
│   ├── index.tsx                          模型服务页入口
│   ├── connection-form.tsx                模型连接配置表单
│   ├── connection-card.tsx                连接状态、测试、编辑和启停
│   ├── local-models.tsx                   本地模型状态与目录
│   └── use-model-settings.ts              读取模型目录和管理连接
├── publication-manager/
│   ├── index.tsx                          发布与 API 页入口
│   ├── releases/                          发布状态、版本列表和发布操作
│   ├── api-keys/                          签发、查看、撤销密钥及请求示例
│   └── use-publication-manager.ts         发布版本与密钥请求
└── published-app/
    ├── index.tsx                          成员使用页入口
    ├── run-form.tsx                       根据发布版本的输入定义填写表单
    ├── run-history.tsx                    当前成员的运行历史
    ├── run-result.tsx                     运行状态与输出
    └── use-published-app.ts               提交运行、刷新历史和轮询结果
```

在编辑器里调试已保存的草稿，找 `workflow/execution/`。查看成员如何运行已发布版本，找 `published-app/`。查看业务系统如何用应用 API Key 创建运行并查询结果，找 `publication-manager/api-keys/api-command-guide.tsx`。

## 登录、共享组件与开发记录

```text
apps/web/src/
├── components/
│   ├── auth/                      登录和注册表单、身份请求和页面样式
│   ├── workspace/                 工作空间页面外壳与当前身份、空间查询
│   └── ui/                        按钮、输入框、弹窗、表格和 Toast 等基础组件
└── app/development/
    ├── page.tsx                   开发记录导航和栏目入口
    ├── sections/                 项目总览、数据库、API、启动、架构和开发过程
    ├── reader/                    Markdown 正文、章节导航和代码复制
    ├── phase-2/ 至 phase-6/        各开发阶段的独立记录页
    └── ui-upgrade/                前端 UI 记录及本目录索引
```

## 前端模块拆分记录（2026-12-10）

本次工作台入口由 456 行拆至 152 行，编辑器由 877 行拆至 177 行，开发记录入口由 686 行拆至 124 行。工作台搜索和切换过滤条件时会取消前一个列表请求，避免旧响应覆盖当前结果。

验证通过 11 个包的类型检查、3 项编辑器保存队列与历史测试、5 项 OpenAPI 契约测试，以及工作流、发布和知识库 API 集成测试。本机 9 条前端路由返回 HTTP 200。此次浏览器点击回归受浏览器控制技能文件缺失影响，尚未执行。

## 工作流状态管理（2026-12-15）

Web 直接依赖 Zustand 5.1.0。更新依赖后运行 `pnpm install --frozen-lockfile` 和 `pnpm docs:generate`。进入 /learn#14-01 练习，或在 /development#editor-state 阅读模块说明。编辑器来源为 apps/web/src/components/workflow/README.md，入口按工作空间及应用隔离状态。画布松手提交位置，提示词连续输入与滑杆按操作分组，历史最多 50 步。

验证命令为 `pnpm exec tsx --test apps/web/src/components/workflow/draft/state.test.ts apps/web/src/components/workflow/store/editor-store.test.ts`。进度和笔记支持 14-01 至 14-06，部署需同步更新 API 和 Web，无新迁移。
