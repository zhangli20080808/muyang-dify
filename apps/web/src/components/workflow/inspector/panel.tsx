'use client'
import { type Definition, type WorkflowNode } from '@zhiliu/workflow-schema'
import { StartFields } from './node-fields/start-fields'
import { LlmFields } from './node-fields/llm-fields'
import { HttpFields } from './node-fields/http-fields'
import { KnowledgeFields } from './node-fields/knowledge-fields'
import { ConditionFields } from './node-fields/condition-fields'
import { EndFields } from './node-fields/end-fields'
import { field, upstreamOptions } from './node-fields/fields'
export default function Panel({
  node,
  definition,
  change,
  readonly,
  workspaceId,
}: {
  node: WorkflowNode
  definition: Definition
  change: (node: WorkflowNode) => void
  workspaceId: string
  readonly: boolean
}) {
  const options = upstreamOptions(definition, node.id)
  return (
    <fieldset disabled={readonly} className="node-fields">
      <legend>节点配置</legend>
      {field('节点名称', node.label, (label) => change({ ...node, label }))}
      <small>ID：{node.id}</small>
      {node.kind === 'start' && <StartFields node={node} change={change} />}
      {node.kind === 'llm' && <LlmFields node={node} change={change} workspaceId={workspaceId} />}
      {node.kind === 'http' && <HttpFields node={node} change={change} />}
      {node.kind === 'knowledge' && (
        <KnowledgeFields node={node} change={change} workspaceId={workspaceId} />
      )}
      {node.kind === 'condition' && (
        <ConditionFields node={node} change={change} options={options} />
      )}
      {node.kind === 'end' && <EndFields node={node} change={change} options={options} />}
      <h3>可用上游变量</h3>
      {options.length ? (
        options.map((o) => (
          <div className="variable" key={JSON.stringify(o.ref)}>
            <code>{`{{${o.ref.nodeId}.${o.ref.field}}}`}</code>
            <small>{o.label}</small>
          </div>
        ))
      ) : (
        <p>连接上游节点后可查看声明的输出。</p>
      )}
    </fieldset>
  )
}
