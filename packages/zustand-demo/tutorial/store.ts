/**
 * 最小可运行的"工作流编辑器" store —— 结构与你项目里的编辑器同构：
 *
 *   状态（进 store，变化触发订阅）
 *     definition / selected / status / write / canUndo / canRedo
 *
 *   副作用实现（放闭包，变化不触发订阅）
 *     History（快照栈）、savedJson（已保存快照）
 *
 * 这个文件是 tutorial 和 app 两部分的共同参考实现。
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

export type EditOptions = {
  /** false 表示这次修改不进历史栈（例如拖拽过程中的中间帧） */
  remember?: boolean
  /** 合并窗口的标识：同 key 且 600ms 内连续修改只记一步历史 */
  mergeKey?: string
}

/**
 * 历史栈：与你项目里 draft/state.ts 的 History 语义一致，
 * 只多了一个 mergeKey 合并窗口（解决"每敲一个字压一步历史"）。
 */
export class History {
  past: Definition[] = []
  future: Definition[] = []
  lastKey: string | undefined
  lastAt = 0
  private now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  get canUndo() {
    return this.past.length > 0
  }

  get canRedo() {
    return this.future.length > 0
  }

  push(value: Definition, mergeKey?: string) {
    const at = this.now()
    // 同一个字段的连续输入：不新增快照，只刷新时间戳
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
  /** 唯一的写入口。注意参数是 updater 函数，不是整份新 state */
  edit: (updater: (definition: Definition) => Definition, options?: EditOptions) => void
  /** 拖拽松手时一次性提交位置：一次拖拽 = 一步历史 */
  commitPositions: (moves: Record<string, { x: number; y: number }>) => void
  setSelected: (id: string) => void
  undo: () => boolean
  redo: () => boolean
  save: () => Promise<void>
  hasUnsavedChanges: () => boolean
  /** 仅教学用：读取历史栈深度 */
  historyDepth: () => { past: number; future: number }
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

export type EditorStore = ReturnType<typeof createEditorStore>

export function seed(): Definition {
  return {
    nodes: [
      { id: 'n-start', kind: 'start', label: '开始', x: 0, y: 120 },
      { id: 'n-knowledge', kind: 'llm', label: '知识检索', x: 240, y: 120 },
      { id: 'n-llm', kind: 'llm', label: 'LLM 节点', x: 480, y: 120 },
      { id: 'n-end', kind: 'end', label: '结束', x: 720, y: 120 },
    ],
  }
}

// 不标注返回类型：subscribeWithSelector 会给 subscribe 追加"selector 版"重载，
// 一旦显式写成 StoreApi<EditorState>，这个重载就丢了。
export function createEditorStore(options: { write?: boolean; now?: () => number } = {}) {
  const initial = seed()
  const history = new History(options.now ?? Date.now)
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
          // 引用没变 = 什么都没改，直接返回，避免无意义渲染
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
          // 整段拖拽只压一步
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
          await new Promise((resolve) => setTimeout(resolve, 10))
          // 注意：await 之后重新 get()，而不是用函数开头解构出的旧值
          savedJson = JSON.stringify(get().definition)
          set({ status: 'saved' })
        },

        hasUnsavedChanges() {
          return JSON.stringify(get().definition) !== savedJson
        },

        historyDepth() {
          return { past: history.past.length, future: history.future.length }
        },
      },
    })),
  )
}
