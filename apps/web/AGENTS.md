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
