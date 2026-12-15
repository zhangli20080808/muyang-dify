import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { Plus } from 'lucide-react'
import { NodeIcon } from '../../node-icon'
import { useEditor, useEditorActions } from '../store/editor-provider'
import { createNode, labels, type NodeKind } from '@zhiliu/workflow-schema'

export function NodeLibrary() {
  const { addNode, removeElements, focusNode, openInspector, centerPosition } = useEditorActions()
  const canEdit = useEditor((state) => state.canEdit)
  const selectedEdge = useEditor((state) => state.selectedEdge)
  const nodes = useEditor((state) => state.definition!.nodes)
  return (
    <div className="node-library">
      <h3>添加节点</h3>
      <p>连接节点，定义数据流向。</p>
      {(Object.keys(labels) as NodeKind[]).map((kind) => (
        <Button
          variant="outline"
          className="quiet"
          key={kind}
          disabled={!canEdit || kind === 'start' || kind === 'end'}
          onClick={() => {
            const position = centerPosition()
            addNode(createNode(kind, crypto.randomUUID(), position.x, position.y))
            openInspector()
            toast.success('已添加' + labels[kind] + '节点')
          }}
        >
          <NodeIcon kind={kind} />
          <span>{labels[kind]}</span>
          <Plus size={12} className="ml-auto" />
        </Button>
      ))}
      <hr />
      <h3>流程节点</h3>
      {selectedEdge && canEdit && (
        <Button
          variant="outline"
          className="quiet"
          onClick={() => {
            removeElements([], [selectedEdge])
            toast.success('已删除连线')
          }}
        >
          删除所选连线
        </Button>
      )}
      {nodes.map((n) => (
        <Button
          variant="outline"
          className="quiet"
          key={n.id}
          onClick={() => {
            focusNode(n.id)
            openInspector()
          }}
        >
          <NodeIcon kind={n.kind} />
          <span className="truncate">{n.label}</span>
        </Button>
      ))}
    </div>
  )
}
