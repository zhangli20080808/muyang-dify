# 基础 UI 组件

2026-12-07 从 shadcn/ui 官方 New York registry 引入 Radix 组件源码，按织流主题调整遮罩及关闭按钮中文标签。上游：https://ui.shadcn.com/r/styles/new-york/{name}.json 。许可证见 LICENSE。

组件位于本应用内，使用 @/components/ui 与 @/lib/utils 别名。Tailwind v4 主题在 src/app/globals.css，PostCSS 在应用根目录。依赖由 pnpm-lock.yaml 锁定。新增页面优先复用这里的组件，不给全局 button/input/aside/header 增加业务样式。

表单统一使用 FormSelect 和 SelectItem，onValueChange 直接返回字符串。空值使用 placeholder，可选项通过 clearable 支持清空。弹窗应提供 Title、Description 和可访问名称；仅图标的按钮必须有 aria-label。更新上游组件时审阅差异，保留这些本地约定。

全局消息使用 Sonner，由根布局内的 Toaster 统一挂载，跟随主题、顶部居中、支持关闭。业务事件就地调用 toast.success/error/warning/info；手动保存用 loading 的同一 id 更新最终结果。保留表单/冲突错误详情，不在公共 request 函数中自动弹成功消息，避免轮询与自动保存刷屏。新增异步业务操作必须覆盖失败反馈，任务创建不能当作任务执行成功。

业务页面使用 Button、Input、Textarea、Checkbox、RangeSlider 和 Disclosure。答案卡用 RadioCardInput 保留单选组键盘行为，外层卡片展示选中与聚焦状态。文件选择保留系统对话框，在业务表单中展示文件名、大小和清除操作。
