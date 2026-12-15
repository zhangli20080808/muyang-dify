import { createStore } from 'zustand/vanilla'
import type { Definition, Issue, WorkflowNode } from '@zhiliu/workflow-schema'
import type { ReactFlowInstance, Connection } from '@xyflow/react'
import type { AppInfo } from '../../../lib/app-info'
import { toast } from 'sonner'
import { History } from '../draft/state'
import { createDraftSession } from '../draft/session'

/** 每个打开的编辑器有独立的状态、保存队列和撤销栈。 */
export type EditorState = {
  definition: Definition | null
  app: AppInfo | null
  canEdit: boolean
  status: string
  error: string
  revision: number
  issues: Issue[] | null
  reloading: boolean
  isValidating: boolean
  isSigningIn: boolean
  canUndo: boolean
  canRedo: boolean
  selected: string
  selectedEdge: string
  tab: string
  mobilePanel: 'library' | 'inspector' | null
}
type PositionUpdate = { id: string; position: { x: number; y: number } }
export function createEditorStore(workspaceId: string, appId: string) {
  const store = createStore<EditorState>()(() => ({
    definition: null,
    app: null,
    canEdit: false,
    status: '已保存',
    error: '',
    revision: 0,
    issues: null,
    reloading: false,
    isValidating: false,
    isSigningIn: false,
    canUndo: false,
    canRedo: false,
    selected: '',
    selectedEdge: '',
    tab: 'config',
    mobilePanel: null,
  }))
  const { getState: read, setState: patch } = store
  let history = new History()
  let flow: ReactFlowInstance | null = null
  const session = createDraftSession(workspaceId, appId, store, () => {
    history = new History()
  })
  function finishField() {
    history.endGroup()
  }
  function selectNode(selected: string) {
    finishField()
    patch({ selected, selectedEdge: '', tab: 'config' })
  }
  // 让所有写操作从最新快照开始，事件处理器无需捕获整张旧图。
  function applyEdit(next: Definition) {
    const { selected, selectedEdge } = read()
    patch({
      definition: next,
      issues: null,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      selected: next.nodes.some((node) => node.id === selected) ? selected : '',
      selectedEdge: next.edges.some((edge) => edge.id === selectedEdge) ? selectedEdge : '',
    })
    scheduleSave()
  }
  function editGraph(
    transform: (graph: Definition) => Definition,
    mergeKey?: string,
    continuous = false,
  ) {
    const { definition, canEdit } = read()
    if (!definition || !canEdit) return
    const next = transform(definition)
    if (next === definition) return
    history.push(definition, mergeKey, Date.now(), continuous)
    applyEdit(next)
  }
  function updateNode(updated: WorkflowNode, field?: string, continuous = false) {
    editGraph(
      (graph) => {
        const previous = graph.nodes.find((node) => node.id === updated.id)
        if (!previous || previous.kind !== updated.kind) return graph
        // 不允许属性面板覆盖画布刚提交的位置。只比较当前节点，避免每次按键序列化整张图。
        const replacement = { ...updated, position: previous.position }
        if (previous === updated || JSON.stringify(previous) === JSON.stringify(replacement))
          return graph
        return {
          ...graph,
          nodes: graph.nodes.map((node) => (node === previous ? replacement : node)),
        }
      },
      field ? updated.id + ':' + field : undefined,
      continuous,
    )
  }
  function moveHistory(redo = false) {
    const { definition, canEdit } = read()
    if (!definition || !canEdit) return
    const next = redo ? history.redo(definition) : history.undo(definition)
    if (next) {
      applyEdit(next)
      toast.success(redo ? '已重做' : '已撤销')
    } else toast.info(redo ? '没有可重做的操作' : '没有可撤销的操作')
  }
  function commitPositions(changes: PositionUpdate[]) {
    const positions = new Map(changes.map((change) => [change.id, change.position]))
    editGraph((graph) => {
      let moved = false
      const nodes = graph.nodes.map((node) => {
        const position = positions.get(node.id)
        if (!position || (position.x === node.position.x && position.y === node.position.y))
          return node
        moved = true
        return { ...node, position: { ...position } }
      })
      return moved ? { ...graph, nodes } : graph
    })
  }
  function removeElements(nodeIds: string[], edgeIds: string[]) {
    editGraph((graph) => {
      const removed = new Set(
        graph.nodes
          .filter(
            (node) => nodeIds.includes(node.id) && node.kind !== 'start' && node.kind !== 'end',
          )
          .map((node) => node.id),
      )
      const edges = graph.edges.filter(
        (edge) =>
          !edgeIds.includes(edge.id) && !removed.has(edge.source) && !removed.has(edge.target),
      )
      if (!removed.size && edges.length === graph.edges.length) return graph
      return { ...graph, nodes: graph.nodes.filter((node) => !removed.has(node.id)), edges }
    })
  }
  function connectNodes(connection: Connection) {
    const { source, target } = connection
    const sourceHandle = connection.sourceHandle ?? 'out'
    editGraph((graph) => {
      if (
        source === target ||
        graph.edges.some(
          (edge) =>
            edge.source === source && edge.target === target && edge.sourceHandle === sourceHandle,
        )
      )
        return graph
      return {
        ...graph,
        edges: [
          ...graph.edges,
          { id: crypto.randomUUID(), source, target, sourceHandle, targetHandle: 'in' },
        ],
      }
    })
  }
  const { scheduleSave, ...persistence } = session
  const actions = {
    ...persistence,
    moveHistory,
    updateNode,
    finishField,
    commitPositions,
    removeElements,
    connectNodes,
    selectNode,
    selectEdge: (selectedEdge: string) => {
      finishField()
      patch({ selectedEdge, selected: '' })
    },
    setTab: (tab: string) => {
      finishField()
      patch({ tab })
    },
    setMobilePanel: (mobilePanel: EditorState['mobilePanel']) => patch({ mobilePanel }),
    openInspector: () => patch({ mobilePanel: 'inspector' }),
    setFlow: (instance: ReactFlowInstance) => {
      flow = instance
    },
    focusNode: (id: string) => {
      selectNode(id)
      void flow?.fitView({ nodes: [{ id }], maxZoom: 1, duration: 250 })
    },
    centerPosition: () =>
      flow?.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }) ?? {
        x: 400,
        y: 300,
      },
    addNode: (node: WorkflowNode) => {
      if (!read().canEdit) return
      editGraph((graph) => ({ ...graph, nodes: [...graph.nodes, node] }))
      selectNode(node.id)
    },
  }
  return { store, actions }
}
