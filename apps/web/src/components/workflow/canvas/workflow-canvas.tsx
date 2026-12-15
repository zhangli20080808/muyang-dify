import { useTheme } from 'next-themes'
import { useEffect, useCallback, useMemo, useRef, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type NodeChange,
  type Edge,
} from '@xyflow/react'
import { useEditor, useEditorActions } from '../store/editor-provider'
import { createNodeMapper, updateMeasurements, type Measurements } from './node-measurements'
import { nodeTypes } from './workflow-node'

type Position = { x: number; y: number }
const deleteKeys = ['Backspace', 'Delete']
export function WorkflowCanvas() {
  const { resolvedTheme } = useTheme()
  const graphNodes = useEditor((state) => state.definition!.nodes)
  const graphEdges = useEditor((state) => state.definition!.edges)
  const selected = useEditor((state) => state.selected)
  const selectedEdge = useEditor((state) => state.selectedEdge)
  const canEdit = useEditor((state) => state.canEdit)
  const {
    selectNode,
    selectEdge,
    setFlow,
    commitPositions,
    connectNodes,
    removeElements,
    openInspector,
  } = useEditorActions()
  const [measurements, setMeasurements] = useState<Measurements>(() => new Map())
  const mappers = useMemo(
    () => ({ normal: createNodeMapper(canEdit, false), active: createNodeMapper(canEdit, true) }),
    [canEdit],
  )
  const nodes = useMemo(
    () =>
      graphNodes.map((node) =>
        node.id === selected
          ? mappers.active(node, measurements)
          : mappers.normal(node, measurements),
      ),
    [graphNodes, selected, mappers, measurements],
  )
  const edges = useMemo(
    () =>
      graphEdges.map((edge) => ({
        ...edge,
        selected: edge.id === selectedEdge,
        label:
          edge.sourceHandle === 'true' || edge.sourceHandle === 'false'
            ? edge.sourceHandle
            : undefined,
      })),
    [graphEdges, selectedEdge],
  )
  // 拖动时只更新画布的显示坐标。松手时以最新业务图为准，批量合并位置。
  const dragRef = useRef<Map<string, Position> | null>(null)
  const [preview, setPreview] = useState<Map<string, Position> | null>(null)
  const displayed = useMemo(
    () =>
      preview
        ? nodes.map((node) => {
            const position = preview.get(node.id)
            return position ? { ...node, position } : node
          })
        : nodes,
    [preview, nodes],
  )
  // 中途取消拖动，忽略本次手势剩余的坐标事件，直到画布通知松手。
  const cancelledRef = useRef(false)
  useEffect(() => {
    function cancelDrag() {
      if (!dragRef.current) return
      cancelledRef.current = true
      dragRef.current = null
      setPreview(null)
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') cancelDrag()
    }
    window.addEventListener('keydown', handleEscape)
    window.addEventListener('pointercancel', cancelDrag)
    return () => {
      window.removeEventListener('keydown', handleEscape)
      window.removeEventListener('pointercancel', cancelDrag)
    }
  }, [])
  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      // 尺寸属于视图状态，只读画布也需要。拖动预览和松手后的节点都要带上 measured。
      if (changes.some((change) => change.type === 'dimensions' || change.type === 'remove')) {
        setMeasurements((previous) => updateMeasurements(previous, changes))
      }
      if (!canEdit) return
      if (cancelledRef.current) {
        if (changes.some((change) => change.type === 'position' && change.dragging === undefined))
          cancelledRef.current = false
        else return
      }
      const positions = changes.flatMap((change) =>
        change.type === 'position' && change.position
          ? [{ id: change.id, position: change.position }]
          : [],
      )
      if (!positions.length) return
      const dragging = dragRef.current
      if (!dragging) {
        commitPositions(positions)
        return
      } // 键盘移动没有拖动起止事件
      for (const { id, position } of positions) dragging.set(id, position)
      setPreview(new Map(dragging))
    },
    [commitPositions, canEdit],
  )
  const handleDragStart = useCallback(() => {
    cancelledRef.current = false
    dragRef.current = new Map()
  }, [])
  const handleDragStop = useCallback(() => {
    cancelledRef.current = false
    const positions = dragRef.current
    dragRef.current = null
    setPreview(null)
    if (positions?.size)
      commitPositions(Array.from(positions, ([id, position]) => ({ id, position })))
  }, [commitPositions])
  const handleDelete = useCallback(
    ({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) => {
      removeElements(
        nodes.map((node) => node.id),
        edges.map((edge) => edge.id),
      )
    },
    [removeElements],
  )
  const handleNodeClick = useCallback(
    (_: unknown, node: Node) => {
      selectNode(node.id)
      if (window.matchMedia('(max-width: 850px)').matches) openInspector()
    },
    [selectNode, openInspector],
  )
  const handleEdgeClick = useCallback((_: unknown, edge: Edge) => selectEdge(edge.id), [selectEdge])
  return (
    <div className="flow-canvas">
      <ReactFlow<Node>
        colorMode={resolvedTheme === 'dark' ? 'dark' : 'light'}
        nodes={displayed}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={setFlow}
        fitView
        nodesDraggable={canEdit}
        nodesConnectable={canEdit}
        deleteKeyCode={canEdit ? deleteKeys : null}
        onEdgeClick={handleEdgeClick}
        onNodeClick={handleNodeClick}
        onNodeDragStart={handleDragStart}
        onNodesChange={handleNodesChange}
        onNodeDragStop={handleDragStop}
        onDelete={handleDelete}
        onConnect={connectNodes}
      >
        <Background gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
