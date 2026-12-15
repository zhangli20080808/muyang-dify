/**
 * React 版本 store —— 拷进 apps/web 时，这就是"editor-store.ts"的骨架。
 *
 * 与 tutorial/store.ts 的差别只有一处：这里不做断言输出，
 * 多了一个 mergeKey 合并窗口，对应改造方案 Phase D。
 *
 * 注意两条铁律：
 *   1. 渲染要用的数据进 state；etag / 快照 / queue 这类放闭包
 *   2. actions 只创建一次，引用必须稳定
 */
import { createStore } from 'zustand/vanilla'
import { subscribeWithSelector } from 'zustand/middleware'

export type Kind = 'start' | 'llm' | 'end'

export type WFNode = {
  id: string
  kind: Kind
  label: string
  x: number
  y: number
}

export type Definition = { nodes: WFNode[] }

export type EditOptions = { remember?: boolean; mergeKey?: string }

class History {
  past: Definition[] = []
  future: Definition[] = []
  lastKey: string | undefined
  lastAt = 0

  get canUndo() {
    return this.past.length > 0
  }

  get canRedo() {
    return this.future.length > 0
  }

  push(value: Definition, mergeKey?: string) {
    const at = Date.now()
    if (mergeKey && this.lastKey === mergeKey && at - this.lastAt < 600) {
      this.lastAt = at
      return
    }
    this.past.push(structuredClone(value))
    if (this.past.length > 50) this.past.shift()
    this.future = []
    this.lastKey = mergeKey
    this.lastAt = at
  }

  undo(current: Definition) {
    const previous = this.past.pop()
    if (previous) this.future.push(structuredClone(current))
    return previous
  }

  redo(current: Definition) {
    const next = this.future.pop()
    if (next) this.past.push(structuredClone(current))
    return next
  }
}

export type EditorActions = {
  edit: (updater: (definition: Definition) => Definition, options?: EditOptions) => void
  commitPositions: (moves: Record<string, { x: number; y: number }>) => void
  setSelected: (id: string) => void
  undo: () => boolean
  redo: () => boolean
  save: () => Promise<void>
  hasUnsavedChanges: () => boolean
}

export type EditorState = {
  definition: Definition
  selected: string
  status: 'saved' | 'dirty' | 'saving'
  write: boolean
  canUndo: boolean
  canRedo: boolean
  actions: EditorActions
}

/** 节点数据里只放节点本身，方便订阅时做引用比较 */
export type EditorStore = ReturnType<typeof createEditorStore>

export function seed(): Definition {
  return {
    nodes: [
      { id: 'n-start', kind: 'start', label: '开始', x: 40, y: 120 },
      { id: 'n-knowledge', kind: 'llm', label: '知识检索', x: 280, y: 120 },
      { id: 'n-llm', kind: 'llm', label: 'LLM 节点', x: 520, y: 120 },
      { id: 'n-end', kind: 'end', label: '结束', x: 760, y: 120 },
    ],
  }
}

// 不标注返回类型：subscribeWithSelector 会给 subscribe 追加"selector 版"重载，
// 一旦显式写成 StoreApi<EditorState>，这个重载就丢了。
export function createEditorStore(options: { write?: boolean } = {}) {
  const initial = seed()
  const history = new History()
  let savedJson = JSON.stringify(initial)

  return createStore<EditorState>()(
    subscribeWithSelector((set, get) => ({
      definition: initial,
      selected: '',
      status: 'saved',
      write: options.write ?? true,
      canUndo: false,
      canRedo: false,

      actions: {
        edit(updater, editOptions = {}) {
          const { definition, write } = get()
          if (!write) return
          const next = updater(definition)
          if (next === definition) return
          if (editOptions.remember !== false) history.push(definition, editOptions.mergeKey)
          set({
            definition: next,
            status: 'dirty',
            canUndo: history.canUndo,
            canRedo: history.canRedo,
          })
        },

        commitPositions(moves) {
          const { definition } = get()
          const next: Definition = {
            ...definition,
            nodes: definition.nodes.map((n) => {
              const moved = moves[n.id]
              return moved ? { ...n, x: moved.x, y: moved.y } : n
            }),
          }
          if (next.nodes.every((n, i) => n === definition.nodes[i])) return
          history.push(definition)
          set({ definition: next, status: 'dirty', canUndo: true, canRedo: false })
        },

        setSelected(id) {
          set({ selected: id })
        },

        undo() {
          const { definition } = get()
          const previous = history.undo(definition)
          if (!previous) return false
          set({
            definition: previous,
            status: 'dirty',
            canUndo: history.canUndo,
            canRedo: history.canRedo,
          })
          return true
        },

        redo() {
          const { definition } = get()
          const next = history.redo(definition)
          if (!next) return false
          set({
            definition: next,
            status: 'dirty',
            canUndo: history.canUndo,
            canRedo: history.canRedo,
          })
          return true
        },

        async save() {
          if (get().status === 'saved') return
          set({ status: 'saving' })
          await new Promise((resolve) => setTimeout(resolve, 400))
          savedJson = JSON.stringify(get().definition)
          set({ status: 'saved' })
        },

        hasUnsavedChanges() {
          return JSON.stringify(get().definition) !== savedJson
        },
      },
    })),
  )
}
