'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { createEditorStore, type EditorState } from './editor-store'
import { useEditorShortcuts } from '../draft/use-editor-shortcuts'

const EditorContext = createContext<ReturnType<typeof createEditorStore> | null>(null)
export function EditorProvider({
  workspaceId,
  appId,
  children,
}: {
  workspaceId: string
  appId: string
  children: ReactNode
}) {
  // 初始化只创建对象。网络和浏览器事件在挂载后启动，卸载时成对清理。
  const [editor] = useState(() => createEditorStore(workspaceId, appId))
  useEffect(editor.actions.start, [editor])
  useEditorShortcuts(editor.actions.save, editor.actions.moveHistory)
  return <EditorContext.Provider value={editor}>{children}</EditorContext.Provider>
}
function useEditorContext() {
  const editor = useContext(EditorContext)
  if (!editor) throw Error('缺少 EditorProvider')
  return editor
}
export function useEditor<Value>(selector: (state: EditorState) => Value) {
  return useStore(useEditorContext().store, selector)
}
export function useEditorActions() {
  return useEditorContext().actions
}
