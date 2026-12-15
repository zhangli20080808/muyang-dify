'use client'

/**
 * 四个组件，每个展示一种订阅粒度。看右边的渲染计数，就能看出差别：
 *
 *   Toolbar      订阅 4 个原子字段            → 只在这 4 个字段变化时重渲染
 *   NodeList     订阅"派生出的字符串"          → 只有增删节点时重渲染
 *   Canvas       订阅节点数组                  → 每次编辑都重渲染（但子节点不重渲染）
 *   NodeBox      memo + 订阅自己那个节点        → 只有自己变了才重渲染
 *   WholeState   订阅整个 state（反例）        → 任何变化都重渲染
 */
import { memo, useRef } from 'react'

import { useEditor, useEditorActions } from './editor-provider'
import type { WFNode } from './editor-store'

function useRenderCount() {
  const count = useRef(0)
  count.current += 1
  return count.current
}

function Counter({ name, count }: { name: string; count: number }) {
  return (
    <span className="rounded-full border border-current/20 px-2 py-0.5 font-mono text-[11px] opacity-70">
      {name} · {count}
    </span>
  )
}

const styles = {
  panel: {
    border: '1px solid rgb(0 0 0 / 0.12)',
    borderRadius: 10,
    padding: 14,
    display: 'grid',
    gap: 10,
  } as const,
  row: { display: 'flex', gap: 8, flexWrap: 'wrap' as const, alignItems: 'center' },
  btn: {
    border: '1px solid rgb(0 0 0 / 0.2)',
    borderRadius: 6,
    padding: '4px 10px',
    fontSize: 13,
    background: 'transparent',
    cursor: 'pointer',
  } as const,
  input: {
    border: '1px solid rgb(0 0 0 / 0.2)',
    borderRadius: 6,
    padding: '4px 8px',
    fontSize: 13,
    minWidth: 180,
  } as const,
  muted: { fontSize: 12, opacity: 0.65, margin: 0 } as const,
}

export function Toolbar() {
  const count = useRenderCount()
  const status = useEditor((s) => s.status)
  const canUndo = useEditor((s) => s.canUndo)
  const canRedo = useEditor((s) => s.canRedo)
  const write = useEditor((s) => s.write)
  const { undo, redo, save, edit } = useEditorActions()

  return (
    <div style={styles.panel}>
      <div style={styles.row}>
        <strong>Toolbar</strong>
        <Counter name="渲染" count={count} />
      </div>
      <div style={styles.row}>
        <span style={{ fontSize: 13 }}>状态：{status}</span>
        <button
          style={styles.btn}
          onClick={() => void save()}
          disabled={!write || status === 'saved'}
        >
          保存
        </button>
        <button style={styles.btn} onClick={() => undo()} disabled={!canUndo}>
          撤销
        </button>
        <button style={styles.btn} onClick={() => redo()} disabled={!canRedo}>
          重做
        </button>
        <button
          style={styles.btn}
          onClick={() =>
            edit((d) => ({
              ...d,
              nodes: [
                ...d.nodes,
                {
                  id: `n-${Math.random().toString(36).slice(2, 7)}`,
                  kind: 'llm',
                  label: '新节点',
                  x: 80 + d.nodes.length * 40,
                  y: 320,
                },
              ],
            }))
          }
        >
          加节点
        </button>
      </div>
      <p style={styles.muted}>
        编辑任意节点 → 只有状态先变 dirty，其余三个按钮的可用性跟着变，所以 Toolbar 会重渲染一次。
      </p>
    </div>
  )
}

export function NodeList() {
  const count = useRenderCount()
  // 关键技巧：selector 返回"基本类型"，引用天然稳定。
  // 若返回 nodes 数组，任何编辑都会让它重渲染；返回 id 字符串则只在增删时变。
  const ids = useEditor((s) => s.definition.nodes.map((n) => n.id).join('|'))
  const selected = useEditor((s) => s.selected)

  return (
    <div style={styles.panel}>
      <div style={styles.row}>
        <strong>NodeList</strong>
        <Counter name="渲染" count={count} />
      </div>
      <ul style={{ ...styles.muted, paddingLeft: 18 }}>
        {ids.split('|').map((id) => (
          <li key={id} style={{ opacity: id === selected ? 1 : 0.6 }}>
            {id}
            {id === selected ? ' ← 选中' : ''}
          </li>
        ))}
      </ul>
      <p style={styles.muted}>
        订阅的是 <code>nodes.map(id).join(&apos;|&apos;)</code>
        ：改节点内容不会触发它，只有加/删节点才会。
      </p>
    </div>
  )
}

export function Canvas() {
  const count = useRenderCount()
  const nodes = useEditor((s) => s.definition.nodes)
  const { setSelected } = useEditorActions()

  return (
    <div style={{ ...styles.panel, gridColumn: '1 / -1' }}>
      <div style={styles.row}>
        <strong>Canvas</strong>
        <Counter name="渲染" count={count} />
        <span style={styles.muted}>
          CANVAS 自己每次编辑都会重渲染（它订阅了节点数组），但下面的 NodeBox 不该跟着渲染。
        </span>
      </div>
      <div style={{ ...styles.row, alignItems: 'flex-start' }}>
        {nodes.map((node) => (
          <NodeBox key={node.id} id={node.id} onSelect={setSelected} />
        ))}
      </div>
    </div>
  )
}

/**
 * memo 只比较 props（这里只有 id），所以 Canvas 重渲染不会带动它。
 * 真正的数据变化由内部的 selector 订阅驱动。
 */
export const NodeBox = memo(function NodeBox({
  id,
  onSelect,
}: {
  id: string
  onSelect: (id: string) => void
}) {
  const count = useRenderCount()
  const node = useEditor((s) => s.definition.nodes.find((n) => n.id === id))
  const isSelected = useEditor((s) => s.selected === id)
  const { edit } = useEditorActions()

  if (!node) return null

  return (
    <div
      onClick={() => onSelect(id)}
      style={{
        border: `1px solid ${isSelected ? 'currentColor' : 'rgb(0 0 0 / 0.2)'}`,
        borderRadius: 8,
        padding: 10,
        minWidth: 150,
        display: 'grid',
        gap: 6,
        cursor: 'pointer',
        background: isSelected ? 'rgb(0 0 0 / 0.04)' : 'transparent',
      }}
    >
      <div style={styles.row}>
        <strong style={{ fontSize: 13 }}>{node.label}</strong>
        <Counter name="渲染" count={count} />
      </div>
      <span style={styles.muted}>{node.kind}</span>
      <input
        style={styles.input}
        value={node.label}
        placeholder="改标签，看谁重渲染"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const label = e.target.value
          edit(
            (d) => ({
              ...d,
              nodes: d.nodes.map((n) => (n.id === id ? { ...n, label } : n)),
            }),
            // 同一个节点同一个字段 600ms 内连续输入只压一步历史
            { mergeKey: `node:${id}:label` },
          )
        }}
      />
    </div>
  )
})

export function Inspector() {
  const count = useRenderCount()
  const selected = useEditor((s) => s.selected)
  // 派生 selector：返回节点对象本身，未变则引用不变 → 不触发重渲染
  const node: WFNode | undefined = useEditor((s) =>
    s.definition.nodes.find((n) => n.id === s.selected),
  )
  const { commitPositions } = useEditorActions()

  return (
    <div style={styles.panel}>
      <div style={styles.row}>
        <strong>Inspector</strong>
        <Counter name="渲染" count={count} />
      </div>
      {node ? (
        <>
          <p style={styles.muted}>
            {node.label}（{node.id}）
          </p>
          <button
            style={styles.btn}
            onClick={() =>
              // 一次拖拽 = 一步历史：整段位移一次性提交
              commitPositions({ [node.id]: { x: node.x + 40, y: node.y } })
            }
          >
            右移 40（等价拖拽松手）
          </button>
        </>
      ) : (
        <p style={styles.muted}>未选中节点（selected = &quot;{selected}&quot;）</p>
      )}
      <p style={styles.muted}>
        订阅的是 <code>nodes.find(n =&gt; n.id === selected)</code>
        ：别的节点被编辑时引用不变，这里不重渲染。
      </p>
    </div>
  )
}

/** 反例：订阅整个 state。任何字段变化都重渲染，等价于没有 selector。 */
export function WholeState() {
  const count = useRenderCount()
  const state = useEditor((s) => s)
  return (
    <div style={styles.panel}>
      <div style={styles.row}>
        <strong>WholeState（反例）</strong>
        <Counter name="渲染" count={count} />
      </div>
      <p style={styles.muted}>
        useEditor(s =&gt; s) · 节点 {state.definition.nodes.length} 个 · status {state.status}
      </p>
      <p style={styles.muted}>点一次节点、输入一个字，它的计数都会涨。</p>
    </div>
  )
}
