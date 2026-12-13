import { useTheme } from 'next-themes'
import { useRef } from 'react'
import { ReactFlow, Background, Controls, type Node, type ReactFlowInstance } from '@xyflow/react'
import { type Definition } from '@zhiliu/workflow-schema'

import { nodeTypes } from './workflow-node'

export function WorkflowCanvas({
  definition,
  selected,
  selectedEdge,
  write,
  setFlow,
  setSelectedEdge,
  selectNode,
  edit,
  rememberPosition,
}: {
  definition: Definition
  selected: string
  selectedEdge: string
  write: boolean
  setFlow: (instance: ReactFlowInstance) => void
  setSelectedEdge: (id: string) => void
  selectNode: (id: string) => void
  edit: (next: Definition, remember?: boolean) => void
  rememberPosition: (before: Definition) => void
}) {
  const { resolvedTheme } = useTheme()
  const dragBase = useRef<Definition | null>(null)
  const nodes: Node[] = definition.nodes.map((n) => ({
    id: n.id,
    type: 'workflow',
    position: n.position,
    data: { node: n },
    selected: n.id === selected,
    deletable: write && n.kind !== 'start' && n.kind !== 'end',
  }))

  return (
    <div className="flow-canvas">
      <ReactFlow<Node>
        colorMode={resolvedTheme === 'dark' ? 'dark' : 'light'}
        nodes={nodes}
        edges={definition.edges.map((e) => ({
          ...e,
          selected: e.id === selectedEdge,
          label:
            e.sourceHandle === 'true' || e.sourceHandle === 'false' ? e.sourceHandle : undefined,
        }))}
        nodeTypes={nodeTypes}
        onInit={setFlow}
        fitView
        nodesDraggable={write}
        nodesConnectable={write}
        deleteKeyCode={write ? ['Backspace', 'Delete'] : null}
        onEdgeClick={(_, e) => setSelectedEdge(e.id)}
        onNodeClick={(_, n) => {
          selectNode(n.id)
        }}
        onNodeDragStart={() => {
          dragBase.current = definition
        }}
        onNodesChange={(changes) => {
          const removed = new Set(
            changes
              .filter((c) => c.type === 'remove')
              .map((c) => c.id)
              .filter(
                (id) =>
                  !definition.nodes.some(
                    (n) => n.id === id && (n.kind === 'start' || n.kind === 'end'),
                  ),
              ),
          )
          const positions = changes.filter((c) => c.type === 'position')
          if (!removed.size && !positions.length) return
          const next = {
            ...definition,
            nodes: definition.nodes
              .filter((n) => !removed.has(n.id))
              .map((n) => {
                const c = positions.find((c) => c.id === n.id)
                return c?.type === 'position' && c.position ? { ...n, position: c.position } : n
              }),
            edges: definition.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target)),
          }
          edit(next, removed.size > 0)
        }}
        onNodeDragStop={() => {
          if (dragBase.current) {
            rememberPosition(dragBase.current)
            dragBase.current = null
          }
        }}
        onEdgesChange={(changes) => {
          const ids = new Set(changes.filter((c) => c.type === 'remove').map((c) => c.id))
          if (ids.size)
            edit({ ...definition, edges: definition.edges.filter((e) => !ids.has(e.id)) })
        }}
        onConnect={(c) => {
          if (
            c.source === c.target ||
            definition.edges.some(
              (e) =>
                e.source === c.source && e.target === c.target && e.sourceHandle === c.sourceHandle,
            )
          )
            return
          edit({
            ...definition,
            edges: [
              ...definition.edges,
              {
                id: crypto.randomUUID(),
                source: c.source,
                target: c.target,
                sourceHandle: c.sourceHandle ?? 'out',
                targetHandle: 'in',
              },
            ],
          })
        }}
      >
        <Background gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
