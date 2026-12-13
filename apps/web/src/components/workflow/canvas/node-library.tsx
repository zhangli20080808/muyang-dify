import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { Plus } from 'lucide-react'
import { NodeIcon } from '../../node-icon'
import { type ReactFlowInstance } from '@xyflow/react'
import { createNode, labels, type Definition, type NodeKind } from '@zhiliu/workflow-schema'

export function NodeLibrary({
  flow,
  definition,
  write,
  edit,
  setSelected,
  setSelectedEdge,
  selectedEdge,
  setTab,
  openInspector,
}: {
  flow: ReactFlowInstance | null
  definition: Definition
  write: boolean
  edit: (next: Definition, remember?: boolean) => void
  setSelected: (value: string) => void
  setTab: (value: string) => void
  setSelectedEdge: (value: string) => void
  selectedEdge: string
  openInspector: () => void
}) {
  return (
    <div className="node-library">
      <h3>添加节点</h3>
      <p>连接节点，定义数据流向。</p>
      {(Object.keys(labels) as NodeKind[]).map((kind) => (
        <Button
          variant="outline"
          className="quiet"
          key={kind}
          disabled={!write || kind === 'start' || kind === 'end'}
          onClick={() => {
            const position = flow?.screenToFlowPosition({
              x: window.innerWidth / 2,
              y: window.innerHeight / 2,
            }) ?? { x: 400, y: 300 }
            const id = crypto.randomUUID()
            toast.success('已添加' + labels[kind] + '节点')
            setSelected(id)
            setTab('config')
            openInspector()
            edit({
              ...definition,
              nodes: [...definition.nodes, createNode(kind, id, position.x, position.y)],
            })
          }}
        >
          <NodeIcon kind={kind} />
          <span>{labels[kind]}</span>
          <Plus size={12} className="ml-auto" />
        </Button>
      ))}
      <hr />
      <h3>流程节点</h3>
      {selectedEdge && write && (
        <Button
          variant="outline"
          className="quiet"
          onClick={() => {
            edit({
              ...definition,
              edges: definition.edges.filter((e) => e.id !== selectedEdge),
            })
            setSelectedEdge('')
            toast.success('已删除连线')
          }}
        >
          删除所选连线
        </Button>
      )}
      {definition.nodes.map((n) => (
        <Button
          variant="outline"
          className="quiet"
          key={n.id}
          onClick={() => {
            setSelected(n.id)
            setTab('config')
            openInspector()
            void flow?.fitView({ nodes: [{ id: n.id }], maxZoom: 1, duration: 250 })
          }}
        >
          <NodeIcon kind={n.kind} />
          <span className="truncate">{n.label}</span>
        </Button>
      ))}
    </div>
  )
}
