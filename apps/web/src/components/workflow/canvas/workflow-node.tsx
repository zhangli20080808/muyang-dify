import { memo } from 'react'
import { NodeIcon } from '../../node-icon'
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react'
import { labels, type WorkflowNode } from '@zhiliu/workflow-schema'

function FlowNode({ data, isConnectable }: NodeProps<Node<{ node: WorkflowNode }>>) {
  const n = data.node
  return (
    <div className={`workflow-node kind-${n.kind}`}>
      {n.kind !== 'start' && (
        <Handle id="in" type="target" position={Position.Left} isConnectable={isConnectable} />
      )}
      <div className="node-heading">
        <NodeIcon kind={n.kind} />
        <small>{labels[n.kind]}</small>
      </div>
      <strong>{n.label}</strong>
      <span>
        {n.kind === 'llm'
          ? n.config.model || '模型待配置'
          : n.kind === 'knowledge'
            ? n.config.knowledgeBaseId || '知识库待配置'
            : n.kind === 'condition'
              ? 'true / false'
              : n.kind === 'http'
                ? n.config.method
                : n.kind === 'start'
                  ? `${n.config.inputs.length} 个输入`
                  : `${n.config.outputs.length} 个输出`}
      </span>
      {n.kind === 'condition' ? (
        <>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            style={{ top: '35%' }}
            isConnectable={isConnectable}
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            style={{ top: '75%' }}
            isConnectable={isConnectable}
          />
          <small>true ↑ / false ↓</small>
        </>
      ) : (
        n.kind !== 'end' && (
          <Handle id="out" type="source" position={Position.Right} isConnectable={isConnectable} />
        )
      )}
    </div>
  )
}
// 节点类型与组件引用保持稳定，未修改的节点可以复用上次的渲染结果。
export const nodeTypes = { workflow: memo(FlowNode) }
