# @zhiliu/zustand-demo

`zustand` 学习 demo，结构与 `apps/web/src/components/workflow` 的编辑器同构（`definition` / `selected` / `status` / `write` / `canUndo` + `History`）。目的是在动真代码之前，先把"订阅粒度"这件事看明白。

> 这是一个纯学习包：没有 `main` 入口，不参与 `build`，不会被任何 app 引用。唯一进入 turbo 流程的是 `typecheck`。

## 快速开始

```bash
# 1. 装依赖（在仓库根目录）
pnpm install

# 2. 跑纯逻辑教程（无需浏览器，带断言）
pnpm --filter @zhiliu/zustand-demo tutorial

# 3. 类型检查
pnpm --filter @zhiliu/zustand-demo typecheck
```

`tutorial` 每一条断言失败都会让退出码变成 1，可以当自检脚本用。

## 目录

```
packages/zustand-demo/
├── tutorial/                 # 纯 TS，node 直接跑，用 subscribe 模拟 React 的订阅语义
│   ├── store.ts              # 最小编辑器 store：state + actions + 闭包里的 History
│   ├── 01-basic.ts           # 读写、订阅、updater 函数、闭包过期
│   ├── 02-selector.ts        # ★ 全量 vs 字段 vs 单节点 vs 对象 selector 的触发差异
│   ├── 03-outside-react.ts   # actions 引用稳定、历史合并窗口、拖拽一步、React 外订阅
│   └── run.ts
└── app/                      # React 版，拷进 apps/web 才有界面
    ├── editor-store.ts       # 与 tutorial/store.ts 同构，多了 hasUnsavedChanges
    ├── editor-provider.tsx   # Context + useEditor / useEditorActions
    ├── editor-ui.tsx         # 5 个组件，各自带渲染计数
    └── page.tsx              # 演示页
```

## 教程三节分别验证什么

| 文件               | 结论（跑完会打印 ✓）                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `01-basic`         | 一次 `set` 只触发一次订阅；`edit(d => d)` 原样返回不触发；闭包里缓存的 `definition` 会过期，所以写入口必须收 **updater 函数**   |
| `02-selector`      | 全量订阅 3 次；`nodes.length` 订阅 0 次；单节点订阅只在**自己被改**时触发；对象 selector 不配 `shallow` 会误触发                |
| `03-outside-react` | `actions` 引用只创建一次；同一 `mergeKey` 600ms 内连打 5 个字符只算 **1 步**历史；一段拖拽只压 1 步；React 外可订阅状态做副作用 |

第 2 节是重点。它对应改造方案里 §2.3 的订阅规则，也解释了为什么 `editor-inspector.tsx` 里 `n.id === updated.id ? updated : n` 这一行不能动——**未变节点保持引用**是按节点订阅能生效的前提。

## 把 app/ 接到现有项目里

```bash
mkdir -p apps/web/src/app/zustand-demo
cp packages/zustand-demo/app/*.ts* apps/web/src/app/zustand-demo/
pnpm --filter @zhiliu/web add zustand@5.1.0
```

然后访问 `http://127.0.0.1:4300/zustand-demo`。页面用内联样式，不依赖你的 `globals.css`。

## API 速查（本项目用到的部分）

```ts
// 1. 建 store：vanilla 版（推荐）
import { createStore } from 'zustand/vanilla'
const store = createStore<State>()((set, get) => ({ ... }))

// 2. 读/写
store.getState()                    // 当前快照
store.getState().actions.edit(...)  // 通过 action 写
store.subscribe(listener)           // 全量订阅
store.subscribe(selector, listener) // 字段订阅（需要 subscribeWithSelector 中间件）

// 3. React 里
const value = useStore(store, selector)   // 等价于本包的 useEditor(selector)
const { a, b } = useStore(store, useShallow(s => ({ a: s.a, b: s.b })))
```

## 四个常见坑

1. **selector 返回对象**：`useEditor(s => ({ status: s.status }))` 每次都新对象，等于全量订阅。要么一次只取一个字段，要么 `useShallow`。
2. **组件里缓存的 state 过期**：`const def = useEditor(s => s.definition)` 之后在 `onClick` 里用它 → 拿到的是上次渲染时的值。事件里要最新值，用 `store.getState()`（本包提供 `useEditorStoreApi()`）。
3. **actions 每次都新建**：写成 `actions: { edit() {...} }` 放在 store creator 里只创建一次；若在组件里 `useMemo` 现造函数再传给 store，`React.memo` 立刻失效。
4. **`create` vs `createStore`**：`create` 产出全局单例，多个编辑器会共享数据；编辑器一律用 `createStore` + Provider。

## 一个刻意没做的事

没有引入 `devtools` / `persist` 中间件。它们很好用，但会盖住"state 到底在什么时候变"这件事——先看清订阅行为，再加中间件。
