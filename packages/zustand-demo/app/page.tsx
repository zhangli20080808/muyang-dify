'use client'

/**
 * 演示页。拷进 apps/web 时放成：
 *   apps/web/src/app/zustand-demo/page.tsx
 * 同目录放 editor-store.ts / editor-provider.tsx / editor-ui.tsx，
 * 再 `pnpm --filter @zhiliu/web add zustand`，访问 /zustand-demo。
 *
 * 视觉效果刻意用内联样式，不依赖 Tailwind，方便直接跑起来。
 */
import { EditorProvider } from './editor-provider'
import { Canvas, Inspector, NodeList, Toolbar, WholeState } from './editor-ui'

export default function ZustandDemoPage() {
  return (
    <EditorProvider>
      <main
        style={{
          maxWidth: 980,
          margin: '0 auto',
          padding: '32px 24px 64px',
          display: 'grid',
          gap: 14,
          fontFamily: 'system-ui, -apple-system, "PingFang SC", sans-serif',
        }}
      >
        <header style={{ display: 'grid', gap: 6, marginBottom: 4 }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>zustand × 工作流编辑器</h1>
          <p style={{ fontSize: 13, opacity: 0.7, margin: 0, lineHeight: 1.7 }}>
            每个面板右上角是它的渲染次数。按顺序做这四件事，观察谁在涨、谁不动：
          </p>
          <ol style={{ fontSize: 13, opacity: 0.7, margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
            <li>
              在某个 NodeBox 的输入框里连续打 10 个字 → 只有它自己的计数 +1
              次（合并窗口生效后只算一次历史）
            </li>
            <li>点另一个节点 → Canvas / Inspector / WholeState 涨，其它 NodeBox 不动</li>
            <li>点「右移 40」→ 一次位移只压一步历史，撤销能整段回退</li>
            <li>点「加节点」→ NodeList 才会涨（它订阅的是派生出的 id 字符串）</li>
          </ol>
        </header>

        <Toolbar />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <NodeList />
          <Inspector />
          <Canvas />
          <div style={{ display: 'grid', gap: 14 }}>
            <WholeState />
            <p style={{ fontSize: 12, opacity: 0.6, margin: 0, lineHeight: 1.7 }}>
              提示：React StrictMode 下开发环境会双调用渲染函数，计数可能是设计值的两倍，
              对照相对大小即可，别对绝对值。
            </p>
          </div>
        </div>
      </main>
    </EditorProvider>
  )
}
