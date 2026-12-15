'use client'

/**
 * Provider + 两个钩子。
 *
 * 用 createStore（vanilla）而不是 create（全局单例）的原因：
 *   - store 实例随 Provider 创建/销毁，页面离开即释放，天然不串数据；
 *   - 同一个页面可以挂多份（编辑器 + 只读预览），互不影响；
 *   - 测试里每次都能拿到干净实例。
 */
import { createContext, use, useState } from 'react'
import { useStore } from 'zustand'

import { createEditorStore, type EditorState, type EditorStore } from './editor-store'

const EditorContext = createContext<EditorStore | null>(null)

export function EditorProvider({ children }: { children: React.ReactNode }) {
  // useState 的惰性初始化保证只创建一次，且不会在每次渲染时重建 store
  const [store] = useState(() => createEditorStore())
  return <EditorContext.Provider value={store}>{children}</EditorContext.Provider>
}

/**
 * 唯一的读取入口。规则：
 *   ✅ useEditor((s) => s.status)
 *   ✅ useEditor((s) => s.definition.nodes.find((n) => n.id === id))
 *   ❌ useEditor((s) => s)            —— 全量订阅，任何字段变化都重渲染
 *   ❌ useEditor((s) => ({ a: s.a })) —— 每次新对象，等于全量订阅，需要 useShallow
 */
export function useEditor<T>(selector: (state: EditorState) => T): T {
  const store = use(EditorContext)
  if (!store) throw new Error('Missing <EditorProvider> in the tree')
  return useStore(store, selector)
}

/** 动作引用稳定，单独取，避免和状态订阅混在一起 */
export function useEditorActions() {
  return useEditor((s) => s.actions)
}

/** 需要"事件里读最新值"时用它，不要在组件作用域缓存 state（会过期） */
export function useEditorStoreApi() {
  const store = use(EditorContext)
  if (!store) throw new Error('Missing <EditorProvider> in the tree')
  return store
}
