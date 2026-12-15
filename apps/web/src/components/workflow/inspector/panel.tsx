'use client'
import { useRef } from 'react'
import { useEditor, useEditorActions } from '../store/editor-provider'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { StartFields } from './node-fields/start-fields'
import { LlmFields } from './node-fields/llm-fields'
import { HttpFields } from './node-fields/http-fields'
import { KnowledgeFields } from './node-fields/knowledge-fields'
import { ConditionFields } from './node-fields/condition-fields'
import { EndFields } from './node-fields/end-fields'
import { field, upstreamOptions } from './node-fields/fields'
export default function Panel({
  node,
  change: onChange,
  readonly,
  workspaceId,
}: {
  node: WorkflowNode
  change: (node: WorkflowNode, field?: string, continuous?: boolean) => void
  workspaceId: string
  readonly: boolean
}) {
  // 连接或上游节点的输出声明改变时，变量选项也要跟着更新。
  const definition = useEditor((state) => state.definition!)
  const { finishField } = useEditorActions()
  const inputRef = useRef<EventTarget | null>(null)
  const groupRef = useRef(0)
  const continuousRef = useRef(false)
  const sliderRef = useRef(false)
  function endInput() {
    inputRef.current = null
    continuousRef.current = false
    sliderRef.current = false
    finishField()
  }
  function change(updated: WorkflowNode) {
    onChange(
      updated,
      inputRef.current ? String(groupRef.current) : undefined,
      continuousRef.current,
    )
  }
  const options = upstreamOptions(definition, node.id)
  return (
    <fieldset
      onChangeCapture={(event) => {
        const target = event.target
        if (
          !(
            target instanceof HTMLTextAreaElement ||
            (target instanceof HTMLInputElement &&
              ['text', 'number', 'range', 'url'].includes(target.type))
          )
        ) {
          endInput()
          return
        }
        if (target !== inputRef.current) {
          groupRef.current++
          inputRef.current = target
        }
      }}
      onBlurCapture={endInput}
      onCompositionStartCapture={() => {
        continuousRef.current = true
      }}
      onCompositionEndCapture={() => {
        continuousRef.current = false
      }}
      onPointerDownCapture={(event) => {
        endInput()
        if (event.target instanceof HTMLInputElement && event.target.type === 'range') {
          sliderRef.current = true
          continuousRef.current = true
        }
      }}
      onPointerUpCapture={() => {
        if (sliderRef.current) endInput()
      }}
      onPointerCancelCapture={endInput}
      disabled={readonly}
      className="node-fields"
    >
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
