<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 前端模块划分

- 路由文件负责读取路由参数和组装页面。按业务把页面放在对应功能目录，卡片、表单、弹窗和结果区各自维护。
- 功能目录的一级保留页面入口、模块样式和真正共享的类型。模块有多个子功能时，按使用场景建子目录，例如 `workflow/draft`、`workflow/canvas` 和 `workflow/execution`。hook、组件和测试跟随所属子功能。
- 将请求、分页、轮询、草稿保存等有独立生命周期的逻辑放进对应子功能的 `use-*.ts`。组件调用有业务含义的操作，例如 `uploadDocument`、`revealKey`。纯展示逻辑直接留在组件里。
- 将单个输入框或弹窗专用的状态放在最近的所有者中。共享给多个视图的状态由它们的公共上层或业务 hook 管理。共享 UI 仍放 `components/ui`。
- 当一个文件同时承担多个独立职责时，先按职责拆分。新增和修改页面时核对加载、失败、权限和异步操作反馈。

## 命名

判断标准只有一条：**读者不离开当前文件、不追调用链，就能说出这个名字是什么。**

- 禁止缩写进入参数、props、跨文件变量。`w`、`d`、`p`、`res`、`cfg` 一律不允许；单字母只配出现在 3 行内的临时作用域，例如 `arr.map((x) => x * 2)`。工作区写 `workspaceId`，不写 `w`。
- 布尔值必须是能回答真/假的短语：`canEdit`、`isArchived`、`hasPermission`、`canManageKeys`。禁止 `write`、`edit`、`flag`、`status`、`valid` 这类动词或名词充当布尔。
- 函数名 = 动词 + 对象，且必须与真实副作用一致，不允许名字比行为"短一截"：
  - 只弹确认框、不发请求 → `requestArchiveConfirm`，不叫 `requestArchive`；
  - 可能在两种相反操作间切换（归档 / 恢复）→ `toggleArchived`，不叫 `archive`；
  - 只打开某个弹窗或面板 → `openEditor`、`openPublishDialog`，不叫 `open`；
  - 真正发请求才用业务动词：`archiveApp`、`restoreApp`、`revealKey`。
- 列表项进入子组件后按业务命名：`app`、`document`、`key`、`release`，不叫 `item`、`data`、`obj`。
- ref 带 `Ref` / `Refs` 后缀（`menuButtonRefs`），内部处理器带 `handle` 前缀，对外回调带 `on` 前缀。
- 传递 hook 返回值时，props 名说明来源（`appActions` 而非 `actions`），并且只传递组件真正用到的字段；不要因为省事把整个 hook 返回类型当 prop。
- 类型定义旁用 JSDoc 写"为什么"，不用注释弥补命名：需要注释才能解释的名称，直接改名。
- 改名属于独立改动：只改名不改行为，同一轮内跑 `typecheck` 与 `prettier`，不夹带逻辑变更。

自查方式：把每个新增的参数名、变量名单独摘出来，脱离上下文问一句"它是什么"，答不上来就重命名。

